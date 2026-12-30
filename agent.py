"""Offline skill placement, study planning and coaching."""

import re
from datetime import date

import memory
import study


ASSESSMENT_QUESTIONS: dict[str, list[dict]] = {
    "Frontend Development": [
        {
            "question": "Have you built a complete webpage using HTML and CSS before?",
            "beginner_signals": ["no", "never", "just started", "learning"],
            "advanced_signals": ["yes, many", "regularly", "professionally"],
        },
        {
            "question": "Are you comfortable writing JavaScript functions, loops, and working with the DOM?",
            "beginner_signals": ["no", "not really", "a little"],
            "advanced_signals": ["yes", "very comfortable", "daily"],
        },
        {
            "question": "Have you used any JavaScript framework (React, Vue, Angular) in a real project?",
            "beginner_signals": ["no", "never", "heard of it"],
            "advanced_signals": ["yes", "react", "vue", "angular", "next"],
        },
    ],
    "Cybersecurity": [
        {
            "question": "Are you familiar with basic networking concepts like IP addresses, DNS, and TCP/IP?",
            "beginner_signals": ["no", "not really", "vaguely"],
            "advanced_signals": ["yes", "very familiar", "studied networking"],
        },
        {
            "question": "Have you reviewed user permissions or managed security alerts?",
            "beginner_signals": ["no", "never", "don't know them"],
            "advanced_signals": ["yes", "permissions", "alerts"],
        },
        {
            "question": "Have you led an incident review or completed a security certification?",
            "beginner_signals": ["no", "none"],
            "advanced_signals": ["yes", "incident review", "certification", "cissp", "security+"],
        },
    ],
    "UI/UX Design": [
        {
            "question": "Have you designed user interfaces using any design tool (Figma, Sketch, Adobe XD)?",
            "beginner_signals": ["no", "never", "not yet"],
            "advanced_signals": ["yes", "figma", "sketch", "xd", "adobe"],
        },
        {
            "question": "Are you familiar with concepts like user personas, wireframes, or design systems?",
            "beginner_signals": ["no", "not sure", "heard of it"],
            "advanced_signals": ["yes", "regularly use", "design system"],
        },
        {
            "question": "Have you conducted user research or usability testing in a project?",
            "beginner_signals": ["no", "never"],
            "advanced_signals": ["yes", "user testing", "usability", "research"],
        },
    ],
    "Data Science": [
        {
            "question": "Are you comfortable with Python programming and using libraries like NumPy or Pandas?",
            "beginner_signals": ["no", "learning python", "basic python"],
            "advanced_signals": ["yes", "comfortable", "numpy", "pandas", "daily"],
        },
        {
            "question": "Have you built and evaluated a machine learning model before?",
            "beginner_signals": ["no", "never", "not yet"],
            "advanced_signals": ["yes", "sklearn", "classification", "regression"],
        },
        {
            "question": "Have you worked with deep learning frameworks (TensorFlow, PyTorch) or deployed ML models?",
            "beginner_signals": ["no", "never"],
            "advanced_signals": ["yes", "tensorflow", "pytorch", "deployment", "mlops"],
        },
    ],
    "Cloud Computing": [
        {
            "question": "Have you used any cloud platform (AWS, Azure, GCP) to deploy or manage resources?",
            "beginner_signals": ["no", "never", "just exploring"],
            "advanced_signals": ["yes", "aws", "azure", "gcp", "ec2", "s3"],
        },
        {
            "question": "Are you comfortable with Docker containers and writing Dockerfiles?",
            "beginner_signals": ["no", "not yet", "heard of docker"],
            "advanced_signals": ["yes", "docker", "containers", "compose"],
        },
        {
            "question": "Have you worked with Kubernetes, Terraform, or CI/CD pipelines on cloud?",
            "beginner_signals": ["no", "never"],
            "advanced_signals": ["yes", "kubernetes", "k8s", "terraform", "cicd"],
        },
    ],
}


def _score_answers(domain: str, answers: list[str]) -> str:
    """
    Simple heuristic: tally beginner vs advanced signals across answers.
    Returns 'beginner', 'intermediate', or 'advanced'.
    """
    questions = ASSESSMENT_QUESTIONS.get(domain, [])
    if not questions:
        # Fallback: look for level keywords in all answers combined
        combined = " ".join(answers).lower()
        if any(w in combined for w in ["advanced", "expert", "senior", "professional"]):
            return "advanced"
        if any(w in combined for w in ["intermediate", "some experience", "familiar"]):
            return "intermediate"
        return "beginner"

    beginner_score = 0
    advanced_score = 0

    for i, q_data in enumerate(questions):
        if i >= len(answers):
            break
        ans = answers[i].lower()
        if re.search(r"\b(no|not|never|haven\x27t|can\x27t)\b", ans) or any(sig == ans for sig in q_data["beginner_signals"]):
            beginner_score += 1
        elif any(re.search(r"\b" + re.escape(sig) + r"\b", ans) for sig in q_data["advanced_signals"]):
            advanced_score += 1

    if advanced_score >= 2 and not beginner_score:
        return "advanced"
    elif advanced_score == 1 or beginner_score <= 1:
        return "intermediate"
    return "beginner"


def run_assessment_turn(domain, conversation_history, student_answer=None):
    """Ask one course-specific question at a time and score the learner's answers."""
    if student_answer is not None:
        conversation_history.append({"role": "user", "content": student_answer})
    answers = [m["content"] for m in conversation_history if m["role"] == "user"]
    questions = ASSESSMENT_QUESTIONS.get(domain) or [
        {"question": f"How much experience do you have with {domain}?"},
        {"question": "Have you finished a course or project in this area?"},
        {"question": "How comfortable are you studying this subject independently?"},
    ]
    complete = len(answers) >= len(questions)
    if complete:
        level = _score_answers(domain, answers)
        message = f"Suggested level · {level.title()}. Choose a project to start."
    else:
        level = None
        index = len(answers)
        message = f"**Question {index + 1} of {len(questions)}** · {questions[index]['question']}"
    conversation_history.append({"role": "assistant", "content": message})
    return {"message": message, "complete": complete, "skill_level": level}


def generate_roadmap(student_id, project=None, minutes=30):
    profile = memory.get_student(student_id)
    if not profile:
        raise ValueError("Unknown student")
    plan = study.make_plan(profile, project, minutes)
    memory.save_roadmap(student_id, plan)
    return plan


def practice_options(topic, card):
    return {
        "practice": f"Apply this exercise to your project. {card['practice']} Save an example of the result.",
        "simpler": f"Focus on {study.title(topic)}. Write one example, then answer this in your own words. {card['question']}",
        "challenge": f"{card['practice']} Repeat with a difficult edge case and explain which approach worked better.",
    }


def revise_roadmap(student_id, feedback):
    state = memory.get_student_state(student_id)
    if not state or not state["roadmap"]:
        raise ValueError("Create a plan first.")
    plan = state["roadmap"]
    items, done = study.progress(plan, memory.get_completed_topics(student_id))
    remaining = {week for week, topic in items.keys() - done}
    weeks = [w for w in plan["weeks"] if w["week"] in remaining]
    if not weeks:
        raise ValueError("You have finished every week in this plan.")
    fb = feedback.lower()
    if any(word in fb for word in ("practice", "project", "hands-on", "hands on", "build")):
        mode = "practice"
    elif any(word in fb for word in ("too hard", "difficult", "slow down", "slower", "struggle", "confus", "too fast", "simpler")):
        mode = "simpler"
    elif any(word in fb for word in ("easy", "faster", "too slow", "challeng", "harder", "advanced")):
        mode = "challenge"
    else:
        raise ValueError("Choose more practice, simpler steps or a harder challenge.")
    for week in weeks:
        topic = next(t for t in week["topics"] if (week["week"], t) not in done)
        card = study.lesson(topic, week)
        tasks = practice_options(topic, card)
        week["hands_on_task"] = tasks[mode]
    plan["_revision_note"] = f"Updated project tasks for {len(weeks)} unfinished weeks."
    plan["_sync_history"] = [dict(date=date.today().isoformat(), mode=mode, count=len(weeks)),
                             *plan.get("_sync_history", [])][:100]
    memory.save_roadmap(student_id, plan, feedback=feedback)
    return plan


def build_roadmap_reasoning(student_id):
    state = memory.get_student_state(student_id)
    if not state or not state["roadmap"]:
        return []
    plan = state["roadmap"]
    return [
        f"{len(study.entries(plan))} topics at {plan['level']} level in {plan['domain']}.",
        f"Study one topic per {plan.get('minutes', 30)}-minute session. Repeat sessions when needed.",
        "Each week includes practice toward " + plan.get("final_project", "your final project") + ".",
    ]


def answer_question(student_id, question, focus=None):
    """Look up the active lesson and progress on this device."""
    plan = memory.get_roadmap(student_id)
    if not plan:
        return "Create a plan to ask about your lessons."
    items, done = study.progress(plan, memory.get_completed_topics(student_id))
    if not items:
        return "This plan has no lessons."
    if focus not in items:
        focus = next((key for key in items if key not in done), next(iter(items)))
    return study.local_answer(plan, focus, question, done)
