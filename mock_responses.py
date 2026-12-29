"""Local, credential-free placement conversation shared with the coach."""

from typing import Optional

_GENERIC_QUESTIONS = [
    "How would you describe your current experience with {domain}? (none / a little / quite a bit)",
    "Have you completed any formal course or hands-on project in {domain} before?",
    "Are you comfortable reading technical documentation and learning independently in this area?",
]


def mock_assessment_turn(
    domain: str,
    conversation_history: list[dict],
    student_answer: Optional[str],
    assessment_questions_bank: dict,
    score_answers_fn,
) -> dict:
    """
    Simulate one turn of the skill-assessment conversation.

    Parameters match agent.run_assessment_turn so the call-site is unchanged.
    """
    if student_answer is not None:
        conversation_history.append({"role": "user", "content": student_answer})

    user_turn_count = sum(1 for m in conversation_history if m["role"] == "user")

    # Pull domain-specific questions or fall back to generic ones
    qs = assessment_questions_bank.get(domain, [])
    q_texts = [q["question"] for q in qs] if qs else [
        q.format(domain=domain) for q in _GENERIC_QUESTIONS
    ]
    # Ensure we always have 3 questions
    while len(q_texts) < 3:
        q_texts.append(f"How confident are you with advanced {domain} concepts?")

    if user_turn_count == 0:
        msg = (
            f"Great choice! Let me ask you a few quick questions to tailor your "
            f"**{domain}** learning path.\n\n"
            f"**Question 1:** {q_texts[0]}"
        )
        conversation_history.append({"role": "assistant", "content": msg})
        return {"message": msg, "complete": False, "skill_level": None}

    if user_turn_count == 1:
        msg = f"Thanks for sharing! **Question 2:** {q_texts[1]}"
        conversation_history.append({"role": "assistant", "content": msg})
        return {"message": msg, "complete": False, "skill_level": None}

    if user_turn_count == 2:
        msg = f"Almost there! **Question 3:** {q_texts[2]}"
        conversation_history.append({"role": "assistant", "content": msg})
        return {"message": msg, "complete": False, "skill_level": None}

    # user_turn_count >= 3 → assessment complete
    answers = [m["content"] for m in conversation_history if m["role"] == "user"]
    skill_level = score_answers_fn(domain, answers)

    level_descriptions = {
        "beginner": "you're at the **beginner** level — a great place to start building solid fundamentals",
        "intermediate": "you're at the **intermediate** level — you have a useful base to build on",
        "advanced": "you're at the **advanced** level — we'll focus on depth and cutting-edge topics",
    }
    description = level_descriptions.get(skill_level, f"you're at the **{skill_level}** level")

    msg = (
        f"Thanks for your answers! Based on our conversation, {description}.\n\n"
        f"Choose a project to start."
    )
    conversation_history.append({"role": "assistant", "content": msg})
    return {"message": msg, "complete": True, "skill_level": skill_level}
