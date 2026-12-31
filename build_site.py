"""Export only the public LearnMate curriculum and web client to a clean directory."""
import itertools
import json
import os
from pathlib import Path
import shutil
import tempfile

ROOT = Path(__file__).resolve().parent


def catalog():
    # Import the planner with an isolated database, even on a machine with saved plans.
    with tempfile.TemporaryDirectory() as folder:
        os.environ["LEARNMATE_DB"] = str(Path(folder) / "build.sqlite")
        import agent
        import memory
        import study

        subjects = {}
        for domain, course in study.courses().items():
            paths = {}
            for level, projects in course["projects"].items():
                profile = dict(name="", domain=domain, skill_level=level)
                paths[level] = {p: study.make_plan(profile, p)["weeks"] for p in projects}
            answers = ("No", "With some help", "Yes")
            scores = {"".join(map(str, ids)): agent._score_answers(domain, [answers[i] for i in ids])
                      for ids in itertools.product(range(3), repeat=3)}
            subjects[domain] = {
                "paths": paths, "guides": study.GUIDES[domain],
                "questions": [q["question"] for q in agent.ASSESSMENT_QUESTIONS[domain]],
                "scores": scores,
            }
        return {
            "subjects": subjects, "lessons": study.lessons(),
            "times": {n: study.session_times(n) for n in study.TIMES},
            "intervals": memory.REVIEW_INTERVALS,
            "changes": {name: agent.practice_options(name, card) for name, card in study.lessons().items()},
        }


def build(target):
    target.mkdir(parents=True, exist_ok=True)
    client = ("index.html", "app.css", "app.js", "study.js", "pdf.js", "sync.js", "cloud.js", "account.js",
              "google.svg", "focus.js", "focus.css", "dashboard.css", "tutor.js", "tutor.css",
              "online.js", "campus.js", "campus.css", "papers.json", "semester.js", "library.js",
              "universities.json", "semesters.json", "academic-links.json",
              "pdf.min.mjs", "pdf.worker.min.mjs", "pdfjs-LICENSE.txt")
    artwork = ("book.svg", "logo.svg", "horizon.svg")
    safe = {*client, *artwork, "catalog.json", "india"}
    if any(f.name not in safe or f.is_symlink() for f in target.iterdir()):
        raise ValueError("Use an empty directory for the site build")
    for name in client:
        shutil.copyfile(ROOT / "web" / name, target / name)
    for name in artwork:
        shutil.copyfile(ROOT / name, target / name)
    library = target / "india"
    library.mkdir(exist_ok=True)
    shards = {f"{i:02}.json" for i in range(100)}
    if any(f.name not in shards or f.is_symlink() or not f.is_file() for f in library.iterdir()):
        raise ValueError("Unexpected file in the university directory")
    for name in shards:
        shutil.copyfile(ROOT / "web" / "india" / name, library / name)
    data = catalog()
    (target / "catalog.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Exported {len(data['subjects'])} subjects and {len(data['lessons'])} lessons.")


if __name__ == "__main__":
    build(ROOT / "_site")
