"""Cross-device sync with a real isolated SQLite database and simulated snapshots."""
from copy import deepcopy
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import uuid

with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, LEARNMATE_DB=str(Path(folder) / "init.db")):
    import agent
    import desktop_sync as sync
    import memory
    import study


class SyncTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = patch.object(memory, "DB_PATH", str(Path(temp.name) / "study.db"))
        path.start()
        self.addCleanup(path.stop)
        memory.init_db()
        self.profile = dict(name="Learner", domain="Frontend Development", skill_level="beginner")
        self.plan = study.make_plan(self.profile)
        self.web = dict(id=str(uuid.uuid4()), name="Learner", subject=self.profile["domain"],
                        project=self.plan["final_project"], level="beginner", minutes=30,
                        done={}, notes={}, history=[], tasks={})

    def local(self):
        sid = memory.create_student(**self.profile)
        memory.save_roadmap(sid, self.plan)
        return sid

    def test_personal_roadmap_without_catalog_survives_desktop_and_mobile_edits(self):
        import campus
        item = dict(self.web, subject="BSc Statistics", project="Understanding variance",
                    desktop=dict(title="Exam", resources="University: Delhi", weeks=[
                        dict(week=1, topics=["Mean", "प्रसरण"], theme="Spread", hands_on_task="Solve it")
                    ]), done={"1:1": {"stage": 0, "due": None}})
        sid = campus.save_custom(item)
        with sync.transaction() as db:
            doc = sync.local_plans(db)[sid]
        self.assertEqual(doc["subject"], item["subject"])
        self.assertFalse(doc["done"]["1:1"]["completedAt"])
        self.deliver(doc, pair=True)
        remote = deepcopy(doc)
        remote["notes"]["1:2"] = "मेरा प्रश्न"
        self.deliver(remote, version=2)
        self.assertEqual(memory.study_cards(sid)[1, "प्रसरण"]["note"], "मेरा प्रश्न")
        memory.set_complete(sid, "प्रसरण", 1, True)
        change = sync.packet("owner")["patches"][0]
        self.assertEqual(change["edits"][0][0], ["done", "1:2"])
        with self.assertRaises(ValueError):
            campus.save_custom(dict(item, done={"2:1": {}}))
        self.assertEqual(len(memory.list_students()), 1)

    def deliver(self, doc, version=1, **kwargs):
        return sync.receive("owner", [dict(plan=doc, version=str(version))], **kwargs)

    def clean(self, count=1):
        self.assertEqual(sync.packet("owner"), dict(owner="owner", count=count, patches=[], create=[]))

    def test_pairing_and_isolation(self):
        self.local()
        self.assertFalse(sync.packet()["create"])
        with self.assertRaises(PermissionError):
            self.deliver(self.web)
        sync.receive("owner", [], pair=True)
        self.assertEqual(len(sync.packet("owner")["create"]), 1)
        with self.assertRaises(PermissionError):
            sync.receive("other", [], pair=True)
        self.assertFalse(sync.packet("other")["create"])
        self.assertFalse(sync.packet()["create"])

    def test_desktop_existing_import_and_new_plan(self):
        sid = self.local()
        sync.packet()
        with sync.transaction() as db:
            original = sync.local_plans(db)[sid]
        key, lesson = next(sync.lesson_keys(original))
        memory.save_note(sid, *lesson, "Saved before connecting")
        original["minutes"] = 45
        self.deliver(original, pair=True)
        self.assertEqual(memory.get_roadmap(sid)["minutes"], 45)
        packet = sync.packet("owner")
        self.assertEqual(packet["count"], 1)
        self.assertFalse(packet["create"])
        self.assertEqual(packet["patches"][0]["edits"], [(["notes", key], "Saved before connecting")])
        original["notes"][key] = "Saved before connecting"
        self.deliver(original, 2)
        self.clean()
        other = self.local()
        created, = sync.packet("owner")["create"]
        self.assertEqual(other, created["id"])
        self.deliver(created, 3)
        self.clean(2)

    def test_phone_to_desktop_and_back(self):
        sid = self.web["id"]
        (key, lesson), (other, lesson2) = list(sync.lesson_keys(self.web))[:2]
        self.web["done"][key] = dict(stage=1, due="2026-07-10")
        self.web["notes"][key] = "Mobile note"
        self.web["tasks"]["1"] = "Make a page"
        self.web["history"] = [dict(mode="practice", count=1, date="2026-07-08")]
        self.deliver(self.web, pair=True)
        self.clean()
        self.assertEqual(memory.study_cards(sid)[lesson]["stage"], 1)
        self.assertEqual(memory.get_roadmap(sid)["weeks"][0]["hands_on_task"], "Make a page")
        memory.save_note(sid, *lesson2, "Desktop note")
        memory.set_complete(sid, lesson[1], lesson[0], False)
        # Reopening the desktop starts unsigned. Pending changes stay on disk.
        self.assertFalse(sync.packet()["patches"])
        self.web["notes"][key] = "Phone edit"
        self.deliver(self.web, 3)
        self.assertEqual(memory.study_cards(sid)[lesson]["note"], "Phone edit")
        self.assertFalse(memory.get_completed_topics(sid))
        patch, = sync.packet("owner")["patches"]
        self.assertEqual(patch["edits"], [(["notes", other], "Desktop note"), (["done", key], None)])
        updated = sync.merge(self.web, patch["edits"])
        self.deliver(updated, 4, written=[patch])
        self.assertFalse(self.deliver(self.web, 2))
        self.clean()
        updated["notes"].clear()
        self.deliver(updated, 5)
        self.assertFalse(memory.study_cards(sid)[lesson]["note"])
        self.clean()

    def test_revert_while_saving(self):
        self.deliver(self.web, pair=True)
        memory.change_minutes(self.web["id"], 60)
        written = sync.packet("owner")["patches"]
        memory.change_minutes(self.web["id"], 30)
        self.deliver(dict(self.web, minutes=60), 2, written=written)
        self.assertEqual(sync.packet("owner")["patches"][0]["edits"], [(["minutes"], 30)])
        self.deliver(self.web, 3)
        self.clean()

    def test_open_desktop_schedule_follows_phone(self):
        from streamlit.testing.v1 import AppTest

        self.deliver(self.web, pair=True)
        ui = AppTest.from_file(str(Path(__file__).resolve().parents[1] / "app.py"), default_timeout=15)
        ui.session_state["active"] = self.web["id"]
        ui.session_state["view"] = "Plan"
        for version, minutes in enumerate((30, 45, 30), 1):
            self.deliver(dict(self.web, minutes=minutes), version)
            ui.run()
            self.assertFalse(ui.exception)
            selector = next(w for w in ui.selectbox if w.label == "Minutes per topic")
            self.assertEqual(selector.value, minutes)
            self.assertTrue(next(b for b in ui.button if b.label == "Save study time").disabled)

    def test_coaching_progress_and_rollback_on_invalid_documents(self):
        bad = deepcopy(self.web)
        bad["notes"]["9:nonsense"] = "unknown"
        with self.assertRaises(ValueError):
            self.deliver(bad, pair=True)
        self.assertIsNone(sync.packet()["owner"])
        self.assertEqual(len(memory.list_students()), 0)
        self.deliver(self.web, pair=True)
        sid = self.web["id"]
        key, (week, topic) = next(sync.lesson_keys(self.web))
        memory.set_complete(sid, topic, week)
        agent.revise_roadmap(sid, "simpler steps")
        ops = sync.packet("owner")["patches"][0]["edits"]
        changed = sync.merge(self.web, ops)
        self.assertTrue(changed["tasks"])
        self.assertEqual(changed["history"][0]["mode"], "simpler")
        self.assertIn(key, changed["done"])
        self.deliver(changed, 2)
        self.clean()
