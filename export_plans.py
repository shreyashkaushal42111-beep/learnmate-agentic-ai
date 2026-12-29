"""Export a private, portable snapshot without opening the desktop database for writing."""
import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import uuid


def export_plans(path):
    with closing(sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN")
        tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        plans = []
        for saved in db.execute(
            """SELECT r.*, s.name, s.skill_level FROM roadmaps r
            LEFT JOIN students s ON s.student_id=r.student_id ORDER BY r.rowid"""
        ):
            source = json.loads(saved["roadmap_json"])
            student = saved["student_id"]
            weeks = source["weeks"]
            keys = {}
            for week in weeks:
                for index, topic in enumerate(week["topics"], 1):
                    pair = (week["week"], topic)
                    if pair in keys:
                        raise ValueError("A week contains a duplicate topic. Check the saved plan.")
                    keys[pair] = f"{week['week']}:{index}"

            def topic_key(row):
                key = keys.get((row["week"], row["topic"]))
                if not key:
                    raise ValueError("A progress or note entry has no matching lesson in its week.")
                return key

            done, notes = {}, {}
            for row in db.execute("SELECT * FROM completed_topics WHERE student_id=? ORDER BY id", (student,)):
                # Early versions did not schedule reviews. Preserve those completions as-is.
                done[topic_key(row)] = dict(stage=0, due=None, completedAt=row["completed_at"])
            if "study_cards" in tables:
                for row in db.execute("SELECT * FROM study_cards WHERE student_id=?", (student,)):
                    if not row["note"] and not row["due"]:
                        continue
                    key = topic_key(row)
                    if row["note"]:
                        notes[key] = row["note"]
                    if key in done:
                        done[key].update(stage=row["stage"], due=row["due"])
                    elif row["due"]:
                        raise ValueError("A scheduled review has no matching completed topic.")

            feedback = []
            if "feedback_history" in tables:
                feedback = [dict(text=row["feedback"], date=row["timestamp"]) for row in db.execute(
                    "SELECT feedback,timestamp FROM feedback_history WHERE student_id=? AND feedback<>'' ORDER BY id",
                    (student,)
                )]
            # Allowlist study data. Never export credentials, embeddings or unrelated SQLite tables.
            desktop = dict(
                title=source["roadmap_title"], resources=source.get("resources_note") or "",
                revision=source.get("_revision_note") or "", feedback=feedback,
                profileLevel=saved["skill_level"] or source["level"], savedAt=saved["updated_at"],
                weeks=[dict(week=w["week"], theme=w.get("theme") or "", topics=w["topics"],
                            hands_on_task=w.get("hands_on_task") or "",
                            estimated_hours=w.get("estimated_hours")) for w in weeks],
            )
            plans.append(dict(
                id=str(uuid.UUID(student)), name=source.get("student_name") or saved["name"] or "Learner",
                subject=source["domain"], level=source["level"], project=source["final_project"],
                minutes=source.get("minutes", 30), desktop=desktop, done=done, notes=notes, tasks={}, history=[],
            ))
        return {"format": "learnmate.desktop.v1", "plans": plans}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=os.environ.get("LEARNMATE_DB", "learnmate.db"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(Path(__file__).resolve().parent):
        parser.error("Choose a private destination outside the project folder.")
    data = export_plans(args.database)
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
    plans = data["plans"]
    print(f"Exported {len(plans)} plans, {sum(len(p['done']) for p in plans)} completions "
          f"and {sum(len(p['notes']) for p in plans)} lesson notes.")


if __name__ == "__main__":
    main()
