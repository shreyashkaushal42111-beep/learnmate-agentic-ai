"""LearnMate • the next lesson, practice, recall and a saved project plan."""
from base64 import b64encode
from datetime import date
from html import escape
from pathlib import Path

import streamlit as st

import agent  # Loads the optional local environment before the SQLite store opens.
import memory
import study
from roadmap_pdf import generate_pdf

ROOT = Path(__file__).parent
st.set_page_config(page_title="LearnMate | Study workspace", page_icon="📖", layout="wide")


def stylesheet():
    css = (ROOT / "style.css").read_text(encoding="utf-8")
    for name in ("logo", "book"):
        svg = b64encode((ROOT / f"{name}.svg").read_bytes()).decode("ascii")
        css = css.replace(f"{name}.svg", "data:image/svg+xml;base64," + svg)
    return css


st.html("<style>" + stylesheet() + "</style>")
ss = st.session_state
ss.setdefault("active", None)
ss.setdefault("chat", [])
ss.setdefault("view", "Today")
ss.setdefault("focus", None)
ss.setdefault("revealed", None)


def box(label, content, css="", tag="p"):
    heading = f"<small>{escape(label)}</small>" if label else ""
    st.html(f'<div class="lm {css}">{heading}<{tag}>{escape(content)}</{tag}></div>')


def activate(sid):
    ss.update(active=sid, view="Today", focus=None, chat=[], revealed=None)
    for key in ("placement", "notice", "suggestion", "show_history", "pending_feedback"):
        ss.pop(key, None)


def go(view, key=None):
    ss.view = view
    ss.revealed = None
    if key is not None:
        ss.focus = key


def switcher():
    students = memory.list_students()
    with st.container(key="top"):
        brand, menu = st.columns([4, 1], vertical_alignment="center")
        brand.html("""<div class="brand"><span class="logo"></span>LearnMate</div>""")
        if not students:
            return
        with menu.popover("My plans", key=f"switch:{ss.active}", icon=":material/bookmarks:", width="stretch"):
            labels = {s["student_id"]: f'{s["name"]} · {s["domain"]} · {s["skill_level"].title()} · {s["student_id"][:8]}'
                      for s in students}
            choices = list(labels)
            sid = st.selectbox("Saved on this installation", choices, format_func=labels.get,
                               index=choices.index(ss.active) if ss.active in labels else 0)
            st.button("Open plan", type="primary", width="stretch", on_click=activate, args=(sid,))
            if ss.active:
                st.button("Create another plan", width="stretch", on_click=activate, args=(None,))


def assess(domain):
    if ss.get("placement", {}).get("domain") != domain:
        turns = []
        first = agent.run_assessment_turn(domain, turns)
        ss.placement = dict(domain=domain, turns=turns, result=first)
    p = ss.placement
    if p["result"]["complete"]:
        level = p["result"]["skill_level"]
        st.success("Suggested level · " + level.title())
        st.button("Try again", on_click=lambda: ss.pop("placement", None))
        return level
    st.markdown(p["result"]["message"])
    with st.form("assessment", clear_on_submit=True):
        reply = st.text_input("Your answer", placeholder="Describe what you have tried so far.", max_chars=600)
        if st.form_submit_button("Next question"):
            if not reply.strip():
                st.error("Enter an answer, even if you are just starting.")
            else:
                turns = list(p["turns"])
                try:
                    result = agent.run_assessment_turn(domain, turns, reply.strip())
                except Exception:
                    st.warning("The coach is unavailable. Choose a level above or try again.")
                else:
                    p.update(turns=turns, result=result)
                    st.rerun()
    return None


def setup():
    st.html("""<div class="lm welcome"><h1>What do you want to learn?</h1>
            <p>Pick a project and a session length. Start your first lesson today.</p></div>""")
    form, summary = st.columns([1.22, 1])
    with form, st.container(key="setup"):
        domain = st.selectbox("Subject", list(study.courses()))
        course = study.courses()[domain]
        level = st.selectbox("Starting level", ["Beginner", "Intermediate", "Advanced", "Help me choose"]).lower()
        if level == "help me choose":
            level = assess(domain)
        if level:
            target = st.selectbox("Project goal", course["projects"][level], key=f"project:{domain}:{level}")
            minutes = st.segmented_control("Time per session", study.TIMES, format_func=lambda x: f"{x} min",
                                           default=30, selection_mode="single", required=True, width="stretch")
            name = st.text_input("Name or nickname (optional)", placeholder="For your saved plan", max_chars=50)
            if st.button("Create my plan", icon=":material/arrow_forward:", type="primary", width="stretch"):
                with st.spinner("Preparing your lessons…"):
                    sid = memory.create_student(name.strip() or "Learner", domain, level)
                    agent.generate_roadmap(sid, target, minutes)
                    activate(sid)
                st.rerun()
    with summary:
        art = '<div class="art" aria-hidden="true"></div>'
        topics = course["levels"][level or "beginner"]
        card = study.lessons().get(study.title(topics[0]), {})
        if level:
            preview = f"""<small>Your first session</small>
                <h2>{escape(study.title(topics[0]))}</h2>
                <p>{escape(card.get("practice", topics[0]))}</p>
                <span class="pill">{minutes} min</span><span class="pill">{len(topics)} topics</span>
                <div class="goal"><small>8-week project</small><h3>{escape(target)}</h3></div>"""
        else:
            preview = f"""<small>Find your starting point</small><h2>{escape(domain)}</h2>
                <p>Answer up to three questions about your experience. You can always choose a different level.</p>"""
        st.html(f'<div class="lm preview">{art}{preview}</div>')


def toggle(sid, key, done):
    week, topic = key
    memory.set_complete(sid, topic, week, done)
    ss.revealed = None
    if ss.focus == key:
        ss.focus = None
    ss.notice = (key, done)


def save_note(sid, key, widget):
    memory.save_note(sid, *key, ss[widget])


def notes(sid, key, cards):
    widget = f"notes:{sid}:{key}"
    with st.expander("My notes", icon=":material/edit_note:"):
        st.text_area("Write an example or a question", value=cards.get(key, {}).get("note", ""),
                     key=widget, on_change=save_note, args=(sid, key, widget), max_chars=4000,
                     help="Notes stay in this plan on this installation.")
        st.caption("Saved when you leave the text box.")


def recall(sid, key, lesson, review=False):
    token = (sid, key, review)
    box("Recall", lesson["question"], "question")
    if ss.revealed == token:
        box("Compare your answer", lesson["answer"], "answer")
        if review:
            again, got = st.columns(2)
            for col, label, knew in [(again, "Again tomorrow", False), (got, "I remembered", True)]:
                col.button(label, type="primary" if knew else "secondary", width="stretch",
                           on_click=memory.rate_review, args=(sid, *key, knew))
    else:
        st.button("Show answer", on_click=ss.update, kwargs={"revealed": token},
                  icon=":material/visibility:", key=f"show:{token}")


def today(sid, plan, items, done, cards, focus, due):
    left, right = st.columns([1.75, 1])
    with left:
        if "notice" in ss:
            last, checked = ss.pop("notice")
            if checked:
                st.button("Undo completion · " + study.title(last[1]), icon=":material/undo:",
                          on_click=toggle, args=(sid, last, False))
        if len(items) == len(done) and not ss.focus:
            with st.container(key="complete"):
                box("All topics complete", "Bring your project together", tag="h2")
                box("Your project", plan.get("final_project", "Final project"), "action")
                st.write("Show the result, explain one choice you made and share what you would change next.")
                st.button("Review my work", on_click=go, args=("Review",), type="primary")
        else:
            week, topic = focus
            current = study.lesson(topic, items[focus])
            learn, build, check = study.session_times(plan.get("minutes", 30))
            with st.container(key="learn"):
                box(f"Week {week} · {learn} min to learn", study.title(topic), tag="h2")
                box("", current["intro"])
                box(f"Try it · {build} min", current["practice"], "action")
                recall(sid, focus, current)
                st.caption(f"Take {check} min to explain the answer in your own words.")
                if focus not in done:
                    st.button("Finish topic", type="primary", width="stretch", icon=":material/check_circle:",
                              on_click=toggle, args=(sid, focus, True))
                else:
                    st.button("Back to my next topic", on_click=go_next, width="stretch")
            notes(sid, focus, cards)
    with right:
        with st.container(key="aside"):
            box("Project milestone", plan.get("final_project") or "Final project", tag="h3")
            box(f"Week {focus[0]}", items[focus].get("hands_on_task") or "Apply this topic to your project.")
            st.button("Ask the coach", icon=":material/forum:", on_click=go, args=("Coach", focus), width="stretch")
            if due:
                st.button(f"Review due · {len(due)}", icon=":material/replay:", on_click=go, args=("Review",), width="stretch")
            guides = study.GUIDES.get(plan["domain"], [])
            if guides:
                box("Further reading", "", "rule")
                st.markdown(" &nbsp; · &nbsp; ".join(f"[{name} ↗]({url})" for name, url in guides))


def go_next():
    ss.focus = None
    go("Today")

def plan_view(sid, plan, items, done, current):
    box("Project", plan.get("final_project", "Your study plan"), tag="h2")
    query = st.text_input("Find a topic", placeholder="Search lessons and activities", icon=":material/search:").strip().casefold()
    visible = 0
    for week in plan["weeks"]:
        number = week["week"]
        topics = [k for k in items if k[0] == number]
        title = week.get("theme", "") or f"Week {number}"
        if query and query not in " ".join([title, week.get("hands_on_task", ""), *week["topics"]]).casefold():
            continue
        visible += 1
        count = sum(k in done for k in topics)
        with st.expander(f"Week {number} · {title}  ({count}/{len(topics)})", expanded=bool(query) or number == current[0]):
            box("Project step", week.get("hands_on_task", ""))
            for key in topics:
                label, action = st.columns([4, 1], vertical_alignment="center")
                label.checkbox(key[1], key=f"completed:{sid}:{key}:{key in done}", value=key in done,
                               on_change=toggle, args=(sid, key, key not in done))
                action.button("Study", key=f"learn:{key}", on_click=go, args=("Today", key), width="stretch")
    if not visible:
        st.info("No matching weeks. Try a shorter topic name.")
    with st.expander("Session length"):
        minutes = plan.get("minutes", 30)
        target = st.selectbox("Minutes per topic", study.TIMES, index=study.TIMES.index(minutes), key=f"pace:{sid}")
        if st.button("Save study time", disabled=target == minutes):
            memory.change_minutes(sid, target)
            st.rerun()
    with st.expander("Why these lessons?"):
        for line in agent.build_roadmap_reasoning(sid):
            st.write(line)
        if plan.get("resources_note"):
            st.caption(plan["resources_note"])
    try:
        pdf = generate_pdf(plan, done)
    except (ValueError, RuntimeError):
        st.warning("The PDF could not be created. You can still study and update your plan.")
    else:
        st.download_button("Download plan as PDF", pdf, "LearnMate-study-plan.pdf",
                           "application/pdf", icon=":material/download:", on_click="ignore")


def review_view(sid, items, cards, due, pending):
    with st.container(key="recall"):
        if due:
            key = due[0]
            box(f"{len(due)} due · Week {key[0]}", study.title(key[1]), tag="h2")
            recall(sid, key, study.lesson(key[1], items[key]), review=True)
            st.caption("Remembered cards return after 3 days, then 7 days. A missed card returns tomorrow.")
            st.button("Revisit lesson", on_click=go, args=("Today", key))
        else:
            box("Review", "No reviews due today", tag="h2")
            if pending:
                key = pending[0]
                when = date.fromisoformat(cards[key]["due"]).strftime("%d %b")
                box("Up next", f"{study.title(key[1])} · {when}", "action")
            else:
                st.write("Finish a topic to schedule its first review for tomorrow.")
            st.button("Back to study", on_click=go_next, type="primary")
    box("", "Your notebook", tag="h3")
    saved = [k for k in items if cards.get(k, {}).get("note")]
    if not saved:
        st.caption("Save notes under a lesson and find them here.")
    for k in saved:
        with st.expander(f"Week {k[0]} · {study.title(k[1])}"):
            st.text(cards[k]["note"])
            st.button("Open lesson", key=f"noted:{k}", on_click=go, args=("Today", k))


def revise(sid, text):
    try:
        change = agent.revise_roadmap(sid, text)
    except ValueError as exc:
        st.error(str(exc))
    else:
        ss.chat.append({"role": "assistant", "content": change["_revision_note"]})
        ss.pop("pending_feedback", None)
        st.rerun()


def coach_view(sid, focus, plan):
    with st.container(key="dialog"):
        box(f"Week {focus[0]} · {study.title(focus[1])}", "Study coach", tag="h2")
        if agent.USE_MOCK:
            st.caption("Library mode · Find course explanations, practice tasks and your next step.")
        else:
            st.caption("IBM Granite · Your question and study context are sent to watsonx.ai.")
        with st.container(height=245, autoscroll=True):
            if not ss.chat:
                st.write("Ask about this lesson or choose a prompt below.")
            for message in ss.chat:
                with st.chat_message(message["role"]):
                    st.markdown(message["content"])
        options = ["Explain this topic", "Give me practice", "What should I study next?"]
        with st.container(horizontal=True):
            selected = [option for option in options if st.button(option)]
        q = st.chat_input("Ask about a topic or your study plan", max_chars=1800)
        if q or selected:
            question = (q or selected[0]).strip()
            if question:
                if any(x in question.lower() for x in (
                    "too easy", "too hard", "too fast", "too slow", "more practice", "more projects",
                    "more hands-on", "more hands on", "revise my", "change my plan", "more challenging",
                )):
                    ss.chat.append({"role": "user", "content": question})
                    ss.pending_feedback = question
                else:
                    with st.spinner("Finding an answer…"):
                        try:
                            reply = agent.answer_question(sid, question, focus, ss.chat)
                        except Exception:
                            reply = "The AI coach is unavailable. Here is the course library response.\n\n"
                            done = study.progress(plan, memory.get_completed_topics(sid))[1]
                            reply += study.local_answer(plan, focus, question, done)
                    ss.chat.extend([{"role": "user", "content": question}, {"role": "assistant", "content": reply}])
                st.rerun()
        if ss.get("pending_feedback"):
            st.write("Apply this request to unfinished project tasks?")
            st.text(ss.pending_feedback)
            confirm, cancel = st.columns(2)
            if confirm.button("Update tasks", type="primary"):
                revise(sid, ss.pending_feedback)
            cancel.button("Keep current plan", on_click=lambda: ss.pop("pending_feedback", None))
    with st.expander("Adjust my plan"):
        st.caption("Only unfinished weeks change. Completed topics and notes stay saved.")
        if agent.USE_MOCK:
            request = st.selectbox("Change the practice level", [
                "More hands-on projects", "Simpler steps", "A harder challenge",
            ])
        else:
            request = st.text_area("How should your practice change?", max_chars=1000)
        if st.button("Apply to upcoming weeks"):
            if request.strip():
                revise(sid, request.strip())
            else:
                st.error("Describe the change you want.")
        for row in memory.get_feedback_history(sid):
            st.text(f'{row["timestamp"][:10]} · {row["feedback"]}')


def workspace(sid):
    plan = memory.get_roadmap(sid)
    if not plan or not plan.get("weeks"):
        st.warning("This profile has no lessons yet.")
        if st.button("Create lessons for this profile"):
            agent.generate_roadmap(sid)
            st.rerun()
        return
    profile = memory.get_student(sid)
    plan.setdefault("domain", profile["domain"])
    plan.setdefault("level", profile["skill_level"])
    items, done = study.progress(plan, memory.get_completed_topics(sid))
    if not items:
        st.error("This plan has no topics. Open a different plan in My plans.")
        return
    cards = memory.study_cards(sid)
    due, pending = study.reviews(items, done, cards)
    first = next((key for key in items if key not in done), next(reversed(items)))
    focus = ss.focus if ss.focus in items else first
    pct = int(len(done) * 100 / len(items))
    st.html(f"""<div class="lm course">
       <small>{escape(plan.get('student_name') or 'Learner')} · {escape(plan['level'].title())} · {plan.get('minutes', 30)} min per topic</small>
       <div class="meta"><h2>{escape(plan['domain'])}</h2><span>{len(done)} of {len(items)} topics · {pct}%</span></div>
       <div class="track" role="progressbar" aria-label="Topics completed" aria-valuenow="{pct}"><span style="width:{pct}%"></span></div>
       </div>""")
    if plan.get("source") == "Course library (AI unavailable)":
        st.caption("The AI coach was unavailable during setup. Your tasks use the course library.")
    st.segmented_control("Workspace", ["Today", "Plan", "Review", "Coach"], required=True,
                         label_visibility="collapsed", key="view", width="stretch")
    if ss.view == "Plan":
        plan_view(sid, plan, items, done, first)
    elif ss.view == "Review":
        review_view(sid, items, cards, due, pending)
    elif ss.view == "Coach":
        coach_view(sid, focus, plan)
    else:
        today(sid, plan, items, done, cards, focus, due)


switcher()
if ss.active:
    workspace(ss.active)
else:
    setup()
