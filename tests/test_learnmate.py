import os
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

# Never initialize a developer's actual profile store during test discovery.
_tmp = tempfile.TemporaryDirectory()
with patch.dict(os.environ, LEARNMATE_DB=str(Path(_tmp.name) / "init.db")):
    import agent
    import memory
    import study
    from roadmap_pdf import generate_pdf


class StudyTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        db = patch.object(memory, "DB_PATH", str(Path(folder.name) / "case.db"))
        db.start()
        self.addCleanup(db.stop)
        memory.init_db()
        self.sid = memory.create_student("Alex", "Data Science", "intermediate")
        self.plan = agent.generate_roadmap(self.sid)
        self.key = next(iter(study.entries(self.plan)))

    def test_all_paths_cover_every_lesson_in_order(self):
        for domain, course in study.courses().items():
            for level, topics in course["levels"].items():
                goal = course["projects"][level][-1]
                plan = study.make_plan(dict(name="A", domain=domain, skill_level=level), goal, 15)
                self.assertEqual(plan["final_project"], goal)
                self.assertEqual(len(plan["weeks"]), 8)
                self.assertEqual([topic for _, topic in study.entries(plan)], topics)
                for topic in topics:
                    card = study.lessons()[study.title(topic)]
                    self.assertTrue(all(card[field] for field in ("intro", "practice", "question", "answer")))
                self.assertTrue(generate_pdf(plan, set()).startswith(b"%PDF"))
        for minutes in study.TIMES:
            self.assertEqual(sum(study.session_times(minutes)), minutes)

    def test_undo_preserves_notes_and_same_name_profiles_are_separate(self):
        week, topic = self.key
        other = memory.create_student("Alex", "Data Science", "intermediate")
        memory.save_note(self.sid, week, topic, "My example")
        for n in (week, week, 8):
            memory.mark_topic_complete(self.sid, topic, n)
        self.assertEqual(len(memory.get_completed_topics(self.sid)), 2)
        self.assertEqual(memory.study_cards(other), {})
        memory.set_complete(self.sid, topic, week, False)
        self.assertEqual(memory.study_cards(self.sid)[self.key]["note"], "My example")
        self.assertIsNone(memory.study_cards(self.sid)[self.key]["due"])
        self.assertEqual(memory.get_completed_topics(self.sid)[0]["week"], 8)
        self.assertEqual(len(memory.list_students()), 2)

    def test_time_and_project_changes_are_meaningful(self):
        profile = memory.get_student(self.sid)
        goals = study.courses()[profile["domain"]]["projects"][profile["skill_level"]]
        alternative = study.make_plan(profile, goals[1])
        self.assertNotEqual(self.plan["weeks"][0], alternative["weeks"][0])
        memory.change_minutes(self.sid, 45)
        adjusted = memory.get_roadmap(self.sid)
        self.assertEqual(adjusted["minutes"], 45)
        self.assertEqual(adjusted["weeks"], self.plan["weeks"])

    def test_review_intervals_misses_and_double_submission(self):
        day = date(2026, 1, 10)
        week, topic = self.key
        memory.set_complete(self.sid, topic, week, today=day)
        def card():
            return memory.study_cards(self.sid)[self.key]
        def rate(offset, known):
            memory.rate_review(self.sid, week, topic, known, today=day + timedelta(days=offset))
        rate(0, True)
        self.assertEqual(card()["due"], "2026-01-11")
        rate(1, True)
        rate(1, True)
        self.assertEqual(card()["due"], "2026-01-14")
        rate(4, False)
        self.assertEqual(card()["due"], "2026-01-15")
        rate(5, True)
        rate(8, True)
        self.assertEqual(card()["due"], "2026-01-25")
        rate(15, True)
        self.assertIsNone(card()["due"])

    def test_revisions_preserve_finished_week_and_record_feedback_once(self):
        w, t = self.key
        memory.mark_topic_complete(self.sid, t, w)
        changed = agent.revise_roadmap(self.sid, "I want more hands-on projects")
        self.assertEqual(self.plan["weeks"][0], changed["weeks"][0])
        self.assertNotEqual(self.plan["weeks"][1], changed["weeks"][1])
        self.assertEqual(len(memory.get_feedback_history(self.sid)), 1)
        self.assertEqual(study.entries(changed).keys(), study.entries(self.plan).keys())

    def test_assessment_and_local_coach(self):
        history = []
        for answer in (None, "No", "Never", "Not yet"):
            result = agent.run_assessment_turn("Frontend Development", history, answer)
        self.assertEqual(result["skill_level"], "beginner")
        self.assertIn("Model Evaluation", agent.answer_question(self.sid, "Explain model evaluation"))
        self.assertIn("Supervised Learning", agent.answer_question(self.sid, "What's next?"))
        self.assertIn("0 of 10", agent.answer_question(self.sid, "My progress"))

    def test_planning_and_coaching_need_no_network(self):
        with patch("socket.socket.connect", side_effect=AssertionError("Unexpected network access")):
            plan = agent.generate_roadmap(self.sid, minutes=15)
            self.assertEqual(plan["minutes"], 15)
            self.assertIn("Supervised Learning", agent.answer_question(self.sid, "Explain this topic"))
            revised = agent.revise_roadmap(self.sid, "More challenging")
            self.assertEqual(study.entries(revised).keys(), study.entries(plan).keys())
            self.assertNotEqual(revised["weeks"][0], plan["weeks"][0])

    def test_invalid_feedback_preserves_plan(self):
        with self.assertRaises(ValueError):
            agent.revise_roadmap(self.sid, "unrelated request")
        self.assertEqual(memory.get_roadmap(self.sid), self.plan)
        self.assertEqual(memory.get_feedback_history(self.sid), [])

    def test_streamlit_create_advance_undo_and_resume(self):
        from streamlit.testing.v1 import AppTest
        app = AppTest.from_file(str(Path(__file__).resolve().parents[1] / "app.py"), default_timeout=15).run()
        def click(label):
            next(b for b in app.button if b.label.startswith(label)).click().run()
            self.assertFalse(app.exception)
        self.assertEqual(app.session_state["active"], self.sid)
        click("Create another plan")
        # Streamlit AppTest does not run the browser component. Submit its
        # reviewed outline through the same persistence path and reopen it.
        import campus
        self.assertIsNone(app.session_state["active"])
        sid = campus.save_custom({
            "subject": "Economics", "project": "Review the first unit",
            "level": "beginner", "minutes": 30, "done": {},
            "desktop": {"title": "Economics", "resources": "", "weeks": [{
                "theme": "Demand", "topics": ["Elasticity", "Market equilibrium"],
                "hands_on_task": "Plot a demand curve."
            }]}
        })
        app.run()
        app.selectbox[0].select(sid).run()
        click("Open plan")
        self.assertEqual(app.session_state["active"], sid)
        click("Show answer")
        app.text_area[0].input("Favourite example").run()
        click("Finish topic")
        self.assertEqual(len(memory.get_completed_topics(sid)), 1)
        click("Undo completion")
        self.assertFalse(memory.get_completed_topics(sid))
        self.assertEqual(app.text_area[0].value, "Favourite example")
        click("Ask AI tutor")
        self.assertEqual(app.session_state["view"], "AI Tutor")
        self.assertIn("Adjust my plan", [x.label for x in app.expander])
        self.assertEqual(memory.study_cards(sid)[next(iter(study.entries(memory.get_roadmap(sid))))]["note"],
                         "Favourite example")
        click("Create another plan")
        self.assertIsNone(app.session_state["active"])
        self.assertEqual(app.session_state["view"], "Today")
        app.selectbox[0].select(sid).run()
        click("Open plan")
        self.assertEqual(app.session_state["active"], sid)
