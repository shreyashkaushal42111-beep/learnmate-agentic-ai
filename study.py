"""Course-backed sessions. A topic belongs to a specific week of a specific plan."""

import json
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).with_name("data")
TIMES = (15, 30, 45, 60)
GUIDES = {
    "Frontend Development": [
        ("MDN Learn", "https://developer.mozilla.org/en-US/docs/Learn_web_development"),
        ("React", "https://react.dev/learn"),
    ],
    "Data Science": [
        ("pandas", "https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html"),
        ("scikit-learn", "https://scikit-learn.org/stable/user_guide.html"),
    ],
    "UI/UX Design": [
        ("User research", "https://www.gov.uk/service-manual/user-research"),
        ("Accessible design", "https://www.w3.org/WAI/tips/designing/"),
    ],
    "Cloud Computing": [
        ("AWS tutorials", "https://aws.amazon.com/getting-started/"),
        ("Architecture guide", "https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html"),
    ],
    "Cybersecurity": [
        ("NIST resources", "https://www.nist.gov/itl/smallbusinesscyber"),
        ("Cybersecurity Framework", "https://www.nist.gov/cyberframework"),
    ],
}

PROJECT_OUTCOMES = {
    "Personal portfolio website": "A recruiter can find your best project, understand your contribution and contact you.",
    "Responsive product landing page": "A mobile visitor can compare benefits and reach one clear call to action.",
    "Weather app with React + OpenWeather API": "A commuter can search for a city, see the forecast and recover from a failed request.",
    "E-commerce product listing with cart": "A shopper can filter products, add an item and see the correct total.",
    "Full-stack Next.js blog with CMS": "An editor can preview a draft and publish it without exposing unpublished work.",
    "Real-time collaborative whiteboard app": "Two people can edit the same board and reconnect without losing a stroke.",
    "Personal account safety checklist": "A family member can check recovery options without writing down any passwords.",
    "Phishing awareness guide": "A reader can spot a suspicious message and verify the request independently.",
    "Incident response playbook": "A new responder can assign an owner, communicate impact and track recovery.",
    "Access review for a small team": "A manager can identify obsolete permissions and record a decision for each one.",
    "Security operations dashboard": "An analyst can find overdue cases and see who owns the next action.",
    "Risk register for a product launch": "A release lead can compare outstanding risks, mitigations and accountable owners.",
    "Redesign a confusing app screen": "A new user can complete one previously confusing task without prompting.",
    "Create a personal design portfolio in Figma": "A reviewer can follow your decisions from first sketch to tested design.",
    "Mobile app UX for a food delivery service": "A customer can change an address and check the final total before placing an order.",
    "Design system for a SaaS dashboard": "Two designers can build consistent tables with empty, loading and error states.",
    "End-to-end product design with research, testing, and iteration": "A participant can finish the main task faster or with fewer errors after a revision.",
    "Design sprint facilitation and case study": "A stakeholder can trace one decision from a hypothesis to a tested prototype.",
    "Exploratory analysis of the Iris dataset": "A reader can identify which Iris measurements best separate the species and see where they overlap.",
    "Sales trend visualization dashboard": "A shop owner can spot a change in sales and identify the category driving it.",
    "Customer churn prediction model": "A retention team can compare a model with a baseline and justify a contact threshold.",
    "Movie recommendation system": "A viewer gets useful suggestions even with a short watch history.",
    "End-to-end MLOps pipeline with model monitoring": "An operator can trace a prediction to a model version and identify when it needs review.",
    "Fine-tuned LLM for domain-specific Q&A": "A reviewer can compare answers with a baseline on held-out questions and flag unsupported claims.",
    "Deploy a static website on S3 with CloudFront": "A visitor can open a cached page and still see updates after a new release.",
    "Launch a Linux EC2 instance with Nginx": "An operator can serve a page and verify its health after a restart.",
    "Containerized microservice deployed on EKS": "A service can be updated and recovered while its health is observable.",
    "Serverless REST API with Lambda + DynamoDB": "A client can create a record and retry safely without creating duplicates.",
    "Multi-region HA architecture with DR strategy": "An operator can restore service within a defined time and data-loss budget.",
    "Full GitOps pipeline with ArgoCD on Kubernetes": "A maintainer can trace a deployment to a reviewed change and roll back a bad release."
}

MILESTONES = (
    "Sketch the shortest path to this outcome. {outcome}",
    "Make the smallest useful part of your project and describe the result.",
    "Connect two parts of the project. Record what passes between them.",
    "Show a first draft to someone. Record one point of confusion.",
    "Improve the draft using that feedback. Save a before and after example.",
    "Try an unusual input or scenario and document how the project handles it.",
    "Test this outcome and write down any gaps. {outcome}",
    "Finish the project. Present the problem, your approach and one result you can demonstrate.",
)


@lru_cache
def courses():
    return json.loads((DATA / "courses.json").read_text(encoding="utf-8"))["domains"]


@lru_cache
def lessons():
    return json.loads((DATA / "lessons.json").read_text(encoding="utf-8"))


def title(topic):
    return topic.split(":", 1)[0].strip()


def split_topics(topics: list[str], count: int = 8) -> list[list[str]]:
    """Balanced groups keep the original sequence and include every topic."""
    if count <= 0:
        raise ValueError("Choose a positive number of weeks.")
    n = len(topics)
    count = min(count, n)
    return [topics[i*n//count:(i+1)*n//count] for i in range(count)]


def make_plan(profile, project=None, minutes=30):
    domain, level = profile["domain"], profile["skill_level"]
    course = courses()[domain]
    project = project or course["projects"][level][0]
    groups = split_topics(course["levels"][level])
    weeks = []
    for number, group in enumerate(groups, start=1):
        weeks.append({
            "week": number, "theme": title(group[0]), "topics": group,
            "hands_on_task": MILESTONES[number - 1].format(outcome=PROJECT_OUTCOMES.get(project, project)),
        })
    return {
        "roadmap_title": domain + " study plan", "domain": domain, "level": level,
        "student_name": profile["name"], "total_weeks": len(weeks), "weeks": weeks,
        "minutes": minutes, "final_project": project, "source": "Course library",
    }


def entries(plan):
    # Some older generated plans repeat a topic. Collapse exact duplicates within
    # a week, keeping independent checklists when it occurs in different weeks.
    return {(w["week"], topic): w for w in plan["weeks"]
            for topic in w["topics"] if isinstance(topic, str) and topic.strip()}


def progress(plan, records):
    items = entries(plan)
    completed = {(rec["week"], rec["topic"]) for rec in records}
    return items, completed.intersection(items.keys())


def reviews(items, done, cards, today=None):
    now = (today or date.today()).isoformat()
    pending = [key for key in items if key in done and cards.get(key, {}).get("due")]
    pending.sort(key=lambda key: cards[key]["due"])
    return [key for key in pending if cards[key]["due"] <= now], pending


def lesson(topic, week):
    """Retain study tools for custom AI topics and previously saved roadmaps."""
    match = lessons().get(title(topic))
    if match:
        return match
    return {
        "intro": topic.partition(":")[2].strip() or "Explain " + topic + " in your own words. Ask the tutor for a worked example.",
        "practice": week.get("hands_on_task") or "Create one small example and check the outcome.",
        "question": f"How would you explain {title(topic)} to a classmate?",
        "answer": "Check your explanation for three things. Name the problem, show one example "
                  "and explain how you would check the result.",
    }


def session_times(minutes):
    learn = minutes // 3
    check = max(3, minutes // 6)
    return learn, minutes - learn - check, check


def find_topic(plan, question):
    """Choose the most relevant title or syllabus entry for a local study question."""
    def words(s):
        return set(re.findall(r"[a-z0-9+#]+", s.casefold())) - {
            "the", "a", "to", "and", "on", "my", "what", "for", "is", "how", "with",
            "of", "in", "an", "i", "can", "you", "do", "me", "introduction", "basics",
        }
    terms = words(question)

    def score(key):
        topic = key[1]
        return 3 * len(terms & words(title(topic))) + len(terms & words(topic))
    items = entries(plan)
    best = max(items, key=score, default=None)
    return best if best and score(best) else None


def local_answer(plan, focus, question, done):
    items = entries(plan)
    q = question.casefold()
    if "progress" in q or "how many" in q:
        return f"You have finished {len(done)} of {len(items)} topics. {len(items) - len(done)} remain."
    if re.search(r"\bnext\b(?!\.js)", q) or "what should i study" in q:
        upcoming = next((key for key in items if key not in done), None)
        if not upcoming:
            return "All topics are complete. Present your final project and check your scheduled reviews."
        return f"Week {upcoming[0]} · {title(upcoming[1])}\n\n" + lesson(upcoming[1], items[upcoming])["practice"]
    if "project" in q:
        return plan.get("final_project", "Final project") + "\n\n" + items[focus].get("hands_on_task", "")
    match = find_topic(plan, question)
    if not match and not any(term in q for term in (
        "explain", "stuck", "example", "lesson", "practice", "exercise", "quiz", "topic", "review"
    )):
        return ("I couldn't match that to a lesson in this plan. Try the topic name, "
                "ask for an exercise or ask what to study next.")
    key = match or focus
    card = lesson(key[1], items[key])
    prefix = f"Week {key[0]} · {title(key[1])}\n\n"
    if "quiz" in q or "review" in q:
        return prefix + card["question"] + "\n\nUse the study card to compare your answer."
    return prefix + card["intro"] + "\n\nTry this next. " + card["practice"]
