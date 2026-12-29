import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import uuid

from export_plans import export_plans


class DesktopTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "study.db"
        self.db = sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE students (student_id, name, skill_level);
            CREATE TABLE roadmaps (student_id, roadmap_json, updated_at);
            CREATE TABLE completed_topics (id, student_id, topic, week, completed_at);
            CREATE TABLE feedback_history (id, student_id, feedback, timestamp);
        """)
        self.uid = str(uuid.uuid4())
        self.db.execute("INSERT INTO students VALUES (?, 'Test', 'beginner')", (self.uid,))
        plan = dict(roadmap_title="My plan", domain="Data Science", level="intermediate",
                    final_project="Custom project", resources_note="See chapter 1",
                    weeks=[dict(week=1, theme="Data", topics=["Example A", "Example B"])])
        self.db.execute("INSERT INTO roadmaps VALUES (?, ?, NULL)", (self.uid, json.dumps(plan)))
        self.db.execute("INSERT INTO completed_topics VALUES (1, ?, 'Example B', 1, '2026-01-02')", (self.uid,))
        self.db.execute("INSERT INTO feedback_history VALUES (1, ?, 'More practice', NULL)", (self.uid,))
        self.db.commit()

    def test_legacy_database_unchanged(self):
        original = self.path.read_bytes()
        item, = export_plans(self.path)["plans"]
        self.assertEqual(item["id"], self.uid)
        self.assertEqual(item["level"], "intermediate")
        self.assertEqual(item["desktop"]["profileLevel"], "beginner")
        self.assertEqual(item["desktop"]["feedback"][0]["text"], "More practice")
        self.assertEqual(item["done"]["1:2"]["completedAt"], "2026-01-02")
        self.assertEqual(item["notes"], {})
        self.assertEqual(original, self.path.read_bytes())

    def test_notes_and_due_dates(self):
        self.db.execute("CREATE TABLE study_cards (student_id, week, topic, note, due, stage)")
        self.db.execute("INSERT INTO study_cards VALUES (?,1,'Example B','Note','2026-01-05',1)", (self.uid,))
        self.db.commit()
        item, = export_plans(self.path)["plans"]
        self.assertEqual(item["notes"], {"1:2": "Note"})
        self.assertEqual(item["done"]["1:2"]["due"], "2026-01-05")

    def test_no_silent_progress_loss(self):
        self.db.execute("UPDATE completed_topics SET week=2")
        self.db.commit()
        with self.assertRaises(ValueError):
            export_plans(self.path)
