"""Shared planner, assignment and progress views for the local study workspace."""
import json
import uuid
from pathlib import Path

import streamlit as st

import desktop_sync
import study

WEB = Path(__file__).parent / "web"


def asset(name):
    return (WEB / name).read_text(encoding="utf-8")


def module(name):
    files = ["online.js", "library.js", "semester.js", "campus.js"]
    if name == "tutor":
        files.append("tutor.js")
    return "\n".join(line for filename in files for line in asset(filename).splitlines()
                     if not line.startswith("import "))


def save_custom(item):
    """Validate a newly submitted, user-reviewed outline before one SQLite transaction."""
    def valid(s, size):
        return isinstance(s, str) and 0 < len(s) <= size and bool(s.strip())

    d = item["desktop"]
    weeks = d["weeks"]
    if (not valid(item["subject"], 80) or not valid(item["project"], 512)
            or item["level"] not in ("beginner", "intermediate", "advanced")
            or item["minutes"] not in study.TIMES or not valid(d["title"], 256)
            or not isinstance(d["resources"], str) or len(d["resources"]) > 8000
            or not isinstance(weeks, list) or not 1 <= len(weeks) <= 8):
        raise ValueError("Invalid goal")
    ids = set()
    clean = []
    for i, w in enumerate(weeks, 1):
        topics = w["topics"]
        if (not isinstance(topics, list) or not topics or len(topics) > 140
                or not all(valid(t, 1000) for t in topics) or len(topics) != len(set(topics))
                or not valid(w["theme"], 512) or not valid(w["hands_on_task"], 4000)):
            raise ValueError("Invalid topic")
        ids.update(f"{i}:{n+1}" for n in range(len(topics)))
        clean.append(dict(week=i, topics=topics, theme=w["theme"], hands_on_task=w["hands_on_task"],
                          estimated_hours=None))
    if len(ids) > 140 or not isinstance(item["done"], dict) or not set(item["done"]) <= ids:
        raise ValueError("Invalid completion")
    sid = str(uuid.uuid4())
    data = dict(id=sid, subject=item["subject"], name="Learner", level=item["level"],
                project=item["project"], minutes=item["minutes"], notes={}, tasks={}, history=[],
                done={key: dict(stage=0, due=None) for key in item["done"]},
                desktop=dict(title=d["title"], resources=d["resources"], weeks=clean))
    with desktop_sync.transaction() as db:
        desktop_sync.save_incoming(db, data, None)
        # A topic known before the plan began is not a new study session.
        db.execute("UPDATE completed_topics SET completed_at='' WHERE student_id=?", (sid,))
    return sid


def semester_data(include_documents=False):
    names = ["universities", "semesters"]
    if include_documents:
        names.append("academic-links")
    return {name: json.loads(asset(name + ".json")) for name in names}


def intake(activate):
    key = "campus_planner"

    def handle():
        try:
            item = json.loads(st.session_state[key]["outline"])
            activate(save_custom(item))
            st.session_state.pop("planner_error", None)
        except (ValueError, KeyError, TypeError):
            st.session_state.planner_error = "Check each week, practice task and topic, then save again."

    planner = st.components.v2.component(
        "learnmate_intake", html='<div class="intake-mount"></div>', css=asset("campus.css"),
        js=module("campus") + """
export default function({parentElement,setTriggerValue,data}){
  const root=parentElement.querySelector(".intake-mount");
  if(!root || root.started)return;
  root.started=true;
  root.dispose=mountPlanner(root,item=>setTriggerValue("outline",JSON.stringify(item)),data.directory);
}""")
    planner(key=key, data={"directory": semester_data(True)}, on_outline_change=handle)
    if st.session_state.get("planner_error"):
        st.warning(st.session_state.planner_error)


def tools(key, mode, data):
    if mode == "quiz" and any(marker in data.get("resources", "")
                              for marker in ("Semester source: ", "University library: ")):
        data = {**data, "directory": semester_data()}
    component = st.components.v2.component(
        "learnmate_tools", html='<div class="tools-mount"></div>', css=asset("campus.css"),
        js=module("campus") + """
export default function({parentElement,data}){
  const root=parentElement.querySelector(".tools-mount");
  if(!root)return;
  const stamp=JSON.stringify(data);
  if(root.stamp===stamp)return;
  root.stamp=stamp;
  if(data.mode==="activity")root.innerHTML=metricMarkup(data.times,data.total,data.count,data.resources);
  else mountPractice(root,data);
}""")
    component(key=key, data={**data, "mode": mode})
