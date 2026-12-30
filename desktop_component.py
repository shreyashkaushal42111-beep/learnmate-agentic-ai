"""Mount the trusted desktop sync component only on the local Streamlit origin."""
import json
import sqlite3
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

import streamlit as st

import desktop_sync
import memory
import study

ROOT = Path(__file__).resolve().parent
KEY = "desktop_link"


@lru_cache(maxsize=1)
def catalog():
    subjects = {}
    for domain, course in study.courses().items():
        levels = {}
        for level, projects in course["projects"].items():
            profile = dict(name="", domain=domain, skill_level=level)
            levels[level] = {p: study.make_plan(profile, p)["weeks"] for p in projects}
        subjects[domain] = {"paths": levels}
    return dict(subjects=subjects, lessons={}, times={str(t): True for t in study.TIMES},
                intervals=list(memory.REVIEW_INTERVALS))


def component_source():
    # Streamlit serves inline component modules from a blob URL, so bundle
    # the local files here. The only remaining imports are pinned Firebase SDKs.
    web = ROOT / "web"
    cloud = (web / "cloud.js").read_text("utf-8")
    cloud = cloud.replace("browserSessionPersistence", "browserLocalPersistence")
    sync = (web / "sync.js").read_text("utf-8").replace('import {lessons} from "./study.js";', "")
    return "\n".join([cloud, (web / "study.js").read_text("utf-8"), sync,
                       (ROOT / "desktop_client.js").read_text("utf-8")])


def _apply():
    state = st.session_state
    try:
        event = json.loads(state[KEY]["feed"])
        changed = desktop_sync.receive(event["uid"], event["items"], pair=event.get("pair") is True,
                                       written=event.get("written", []))
        state["sync_uid"] = event["uid"]
        state["sync_received"] = event["request"]
        state["sync_error"] = False
        # Refresh affected widgets, leaving unrelated inputs and drafts alone.
        if state.get("active") in changed:
            sid = state.active
            cards = memory.study_cards(sid)
            for key, values in cards.items():
                widget = f"notes:{sid}:{key}"
                if widget in state and state[widget] != values["note"]:
                    state[widget] = values["note"]
            state.pop("notice", None)
            state["revealed"] = None
    except (ValueError, KeyError, TypeError, OSError, sqlite3.Error):
        state["sync_error"] = True


def mount():
    address = urlsplit(st.context.url or "")
    if address.hostname == "127.0.0.1":
        st.link_button("Open desktop with automatic sync", f"http://localhost:{address.port or 8501}/")
        return
    if address.hostname != "localhost":
        return
    try:
        data = desktop_sync.packet(st.session_state.get("sync_uid"))
    except (ValueError, KeyError, TypeError, OSError, sqlite3.Error):
        st.warning("Sync paused. Check your local plans. Your saved copies are unchanged.")
        return
    data.update(catalog=catalog(), received=st.session_state.get("sync_received"),
                error=st.session_state.get("sync_error", False))
    component = st.components.v2.component(
        "learnmate_desktop_sync",
        html="""<div class="sync"><span role="status" class="line">Local workspace</span>
        <button type="button" class="action" hidden></button>
        <button type="button" class="cancel" hidden>Cancel</button></div>""",
        css=""".sync{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap;
        font:500 14px/1.5 system-ui;color:#315751}.line{overflow-wrap:anywhere}
        .line[title]::before{content:"";display:inline-block;width:7px;height:7px;background:#278166;
        border-radius:50%;margin-right:7px;vertical-align:middle}
        button{background:white;border:1px solid #b8d1c8;color:#105749;padding:6px 14px;
        font:600 14px/1.5 system-ui;border-radius:12px;cursor:pointer}
        button:hover{background:#eaf6ef}button:focus-visible{outline:3px solid #52bca2}""",
        js=component_source(),
    )
    component(data=data, key=KEY, on_feed_change=_apply)
