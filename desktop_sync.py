"""Two-way SQLite mirror for the personal LearnMate desktop workspace.

A confirmed server copy is the common ancestor. Compare individual notes,
review cards and weekly tasks, never replace a cloud plan with an old copy.
"""
from contextlib import closing, contextmanager
from copy import deepcopy
import json
import sqlite3
import uuid

import memory
from export_plans import snapshot
import study


@contextmanager
def transaction():
    with closing(memory._connect()) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS sync_owner (singleton INTEGER PRIMARY KEY CHECK(singleton=1), uid TEXT NOT NULL)")
        db.execute("""CREATE TABLE IF NOT EXISTS sync_base (
            sid TEXT PRIMARY KEY, version TEXT NOT NULL, document TEXT NOT NULL)""")
        yield db


def owner(db):
    record = db.execute("SELECT uid FROM sync_owner").fetchone()
    return record[0] if record else None


def local_plans(db):
    data = {p["id"]: p for p in snapshot(db)["plans"]}
    for row in db.execute("SELECT student_id, roadmap_json FROM roadmaps"):
        data[row[0]]["history"] = json.loads(row[1]).get("_sync_history", [])
    return data


def remember(db, item, version):
    db.execute("INSERT OR REPLACE INTO sync_base VALUES(?,?,?)",
               (item["id"], version, json.dumps(item, ensure_ascii=False)))


def outline(p):
    if "desktop" in p:
        return p["desktop"]["weeks"]
    course = study.courses()[p["subject"]]
    if p["project"] not in course["projects"][p["level"]]:
        raise ValueError("Unknown project")
    return study.make_plan(dict(name=p["name"], domain=p["subject"], skill_level=p["level"]),
                           p["project"], p["minutes"])["weeks"]


def lesson_keys(item):
    for w in outline(item):
        for n, topic in enumerate(w["topics"], 1):
            key = n if "desktop" in item else study.title(topic)
            yield f"{w['week']}:{key}", (w["week"], topic)


def local_view(local, base):
    """Translate SQLite positions to the immutable lesson keys of this document."""
    original = list(lesson_keys(base))
    current = list(lesson_keys(local))
    if [v for _, v in original] != [v for _, v in current] or any(
        local[k] != base[k] for k in ("name", "subject", "project", "level")
    ):
        raise ValueError("Different outlines for the same plan")
    keys = {a: b for (a, _), (b, _) in zip(current, original)}
    view = dict(minutes=local["minutes"], history=local["history"], tasks={}, notes={}, done={})
    for k, value in local["notes"].items():
        view["notes"][keys[k]] = value
    for k, card in local["done"].items():
        key = keys[k]
        # Web completions created before timestamps were introduced have no timestamp.
        if key in base["done"] and "completedAt" not in base["done"][key]:
            card = {field: card[field] for field in ("stage", "due")}
        view["done"][key] = card
    for w, default in zip(local["desktop"]["weeks"], outline(base)):
        number = str(w["week"])
        if w["hands_on_task"] != default["hands_on_task"] or number in base["tasks"]:
            view["tasks"][number] = w["hands_on_task"]
    return view


def normalized(p):
    return dict(minutes=p["minutes"], history=p["history"], tasks=p["tasks"], done=p["done"],
                notes={key: value for key, value in p["notes"].items() if value})


def differences(base, local):
    """A missing value deletes only that key, e.g. undoing one completed topic."""
    before = normalized(base)
    after = local_view(local, base)
    edits = []
    for field in ("minutes", "history"):
        if before[field] != after[field]:
            edits.append(([field], after[field]))
    for field in ("notes", "tasks", "done"):
        for key in sorted(before[field].keys() | after[field].keys()):
            if before[field].get(key) != after[field].get(key):
                edits.append(([field, key], after[field].get(key)))
    return edits


def merge(remote, edits):
    result = deepcopy(remote)
    for path, value in edits:
        field = path[0]
        if len(path) == 1:
            result[field] = value
        elif value is None:
            result[field].pop(path[1], None)
        else:
            result[field][path[1]] = value
    return result


def save_incoming(db, doc, local):
    """Apply cloud state transactionally. Leave unrelated profiles and metadata alone."""
    sid, now = doc["id"], memory._now()
    if str(uuid.UUID(sid)) != sid or doc["minutes"] not in study.TIMES:
        raise ValueError("Invalid study plan")
    old = db.execute("SELECT roadmap_json FROM roadmaps WHERE student_id=?", (sid,)).fetchone()
    if old:
        plan = json.loads(old[0])
    else:
        d = doc.get("desktop", {})
        db.execute("INSERT INTO students(student_id,name,domain,skill_level,created_at) VALUES(?,?,?,?,?)",
                   (sid, doc["name"], doc["subject"], d.get("profileLevel", doc["level"]), now))
        plan = dict(student_name=doc["name"], domain=doc["subject"], level=doc["level"],
                    roadmap_title=d.get("title", doc["subject"]+" study plan"),
                    final_project=doc["project"], weeks=deepcopy(outline(doc)),
                    total_weeks=len(outline(doc)), resources_note=d.get("resources", ""),
                    _revision_note=d.get("revision", ""))
        for entry in d.get("feedback", []):
            db.execute("INSERT INTO feedback_history(student_id,feedback,timestamp) VALUES(?,?,?)",
                       (sid, entry["text"], entry["date"] or now))
    plan["minutes"] = doc["minutes"]
    plan["_sync_history"] = doc["history"]
    for w, source in zip(plan["weeks"], outline(doc)):
        w["hands_on_task"] = doc["tasks"].get(str(w["week"]), source["hands_on_task"])
    db.execute("""INSERT INTO roadmaps(student_id,roadmap_json,updated_at) VALUES(?,?,?)
                  ON CONFLICT(student_id) DO UPDATE SET roadmap_json=excluded.roadmap_json, updated_at=excluded.updated_at""",
               (sid, json.dumps(plan, ensure_ascii=False), now))

    current = local_view(local, doc) if local else {"done": {}, "notes": {}}
    lessons = dict(lesson_keys(doc))
    if (doc["notes"].keys() | doc["done"].keys()) - lessons.keys():
        raise ValueError("Unmatched lesson")
    for key, (week, topic) in lessons.items():
        card = doc["done"].get(key)
        previous = current["done"].get(key)
        note = doc["notes"].get(key, "")
        if card == previous and note == current["notes"].get(key, ""):
            continue
        identity = (sid, week, topic)
        if previous and not card:
            db.execute("DELETE FROM completed_topics WHERE student_id=? AND week=? AND topic=?", identity)
        elif card and not previous:
            db.execute("INSERT INTO completed_topics(student_id,week,topic,completed_at) VALUES(?,?,?,?)",
                       (*identity, card.get("completedAt") or now))
        elif card and card.get("completedAt") and card["completedAt"] != previous.get("completedAt"):
            db.execute("UPDATE completed_topics SET completed_at=? WHERE student_id=? AND week=? AND topic=?",
                       (card["completedAt"], *identity))
        db.execute("""INSERT INTO study_cards(student_id,week,topic,note,due,stage) VALUES(?,?,?,?,?,?)
                      ON CONFLICT(student_id,week,topic) DO UPDATE SET
                      note=excluded.note,due=excluded.due,stage=excluded.stage""",
                   (*identity, note, card["due"] if card else None, card["stage"] if card else 0))


def receive(uid, documents, *, pair=False, written=()):
    """Accept only server-confirmed, account-scoped revisions. Ignore late snapshots."""
    if not isinstance(uid, str) or not uid:
        raise ValueError("Missing account")
    changed = set()
    acknowledged = {patch["id"]: patch for patch in written}
    with transaction() as db:
        if owner(db) is None and pair:
            db.execute("INSERT INTO sync_owner VALUES(1,?)", (uid,))
        if owner(db) != uid:
            raise PermissionError("This desktop belongs to another account")
        local = local_plans(db)
        for entry in documents:
            remote = entry["plan"]
            sid, version = remote["id"], str(int(entry["version"]))
            row = db.execute("SELECT version,document FROM sync_base WHERE sid=?", (sid,)).fetchone()
            if row and int(row[0]) >= int(version):
                continue
            base = json.loads(row[1]) if row else None
            # The user may have undone an edit while the write was in flight.
            # Compare against what was sent when the server confirms that write.
            sent = acknowledged.get(sid)
            if sent and row and row[0] == sent["version"]:
                base = merge(base, sent["edits"])
            edits = differences(base, local[sid]) if base and sid in local else []
            effective = merge(remote, edits)
            if sid not in local or differences(effective, local[sid]):
                save_incoming(db, effective, local.get(sid))
                changed.add(sid)
            remember(db, remote, version)
    return changed


def packet(uid=None):
    """SQLite retains pending changes after closing, losing connectivity or restarting."""
    with transaction() as db:
        account = owner(db)
        local = local_plans(db)
        snapshots = {r["sid"]: r for r in db.execute("SELECT * FROM sync_base")}
        payload = dict(owner=account, count=len(local), create=[], patches=[])
        for sid, item in local.items():
            row = snapshots.get(sid)
            if row is None:
                # Capture the state before the first connection. Never assume that
                # stored plans have been uploaded just because they exist locally.
                remember(db, item, "0")
            if not account or account != uid:
                continue
            if not row or row["version"] == "0":
                payload["create"].append(item)
                continue
            base = json.loads(row["document"])
            ops = differences(base, item)
            if ops:
                payload["patches"].append(dict(id=sid, version=row["version"], edits=ops))
        return payload
