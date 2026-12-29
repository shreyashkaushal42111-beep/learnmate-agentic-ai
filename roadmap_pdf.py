from fpdf import FPDF

import study

_PDF_CHAR_MAP = str.maketrans({
    "\u2014": "-",   # em dash  —  → -
    "\u2013": "-",   # en dash  –  → -
    "\u2018": "'",   # left single quote  '
    "\u2019": "'",   # right single quote / apostrophe  '
    "\u201c": '"',   # left double quote  "
    "\u201d": '"',   # right double quote  "
    "\u2022": "*",   # bullet  •  → *
    "\u2713": "[x]", # check mark  ✓  → [x]
    "\u2714": "[x]", # heavy check mark  ✔
    "\u2026": "...", # ellipsis  …
    "\u00e9": "e",   # é  (appears in e.g. "résumé")
    "\u00e0": "a",   # à
    "\u00fc": "u",   # ü
    "\u00f6": "o",   # ö
    "\u00e4": "a",   # ä
    "\u00e8": "e",   # è
    "\u00ea": "e",   # ê
    "\u00e2": "a",   # â
    "\u00ee": "i",   # î
    "\u00f4": "o",   # ô
    "\u00fb": "u",   # û
    "\u2665": "<3",  # heart ♥
    "\u00b7": ".",   # middle dot ·
    "\u00b0": " deg",# degree sign °
    "\u00d7": "x",   # multiplication sign ×
    "\u00f7": "/",   # division sign ÷
})


def _pdf_safe(text: str) -> str:
    """
    Convert a Unicode string to a Helvetica/latin-1 safe string by:
      1. Substituting known special characters with ASCII equivalents.
      2. Dropping any remaining non-latin-1 codepoints (emoji, CJK, etc.)
         rather than letting fpdf2 raise FPDFUnicodeEncodingException.
    """
    translated = str(text).translate(_PDF_CHAR_MAP)
    return translated.encode("latin-1", errors="ignore").decode("latin-1")


def generate_pdf(roadmap: dict, completed_topics: set) -> bytes:
    """
    Render the roadmap as a clean PDF and return the raw bytes.
    Uses fpdf2 (pure-Python, no system dependencies).
    All text is passed through _pdf_safe() before being added so that
    Helvetica's latin-1 encoding never encounters an out-of-range character.
    """
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # ── Title block ──────────────────────────────────────────────────────────
    pdf.set_font("Helvetica", "B", 18)
    title = _pdf_safe(roadmap.get("roadmap_title", "Learning Roadmap"))
    pdf.multi_cell(0, 10, title, new_x="LMARGIN", new_y="NEXT", align="C")
    pdf.ln(2)

    pdf.set_font("Helvetica", "", 11)
    name   = _pdf_safe(roadmap.get("student_name", ""))
    domain = _pdf_safe(roadmap.get("domain", ""))
    level  = _pdf_safe(roadmap.get("level", "").capitalize())
    if name:
        pdf.multi_cell(0, 7, f"Student: {name}   |   Domain: {domain}   |   Level: {level}",
                 new_x="LMARGIN", new_y="NEXT", align="C")
    pdf.ln(4)

    # ── Progress summary ─────────────────────────────────────────────────────
    all_topics = list(study.entries(roadmap))
    n_done  = sum(1 for t in all_topics if t in completed_topics)
    n_total = len(all_topics)
    pct     = int(100 * n_done / n_total) if n_total else 0
    pdf.set_font("Helvetica", "I", 10)
    pdf.multi_cell(0, 6, f"Progress: {n_done}/{n_total} topics completed ({pct}%)",
             new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # ── Week cards ───────────────────────────────────────────────────────────
    pdf.multi_cell(0, 6, f"Study sessions: {roadmap.get('minutes', 30)} minutes per topic", new_x="LMARGIN", new_y="NEXT")
    for week_data in roadmap.get("weeks", []):
        week_num = week_data.get("week", "?")
        theme    = _pdf_safe(week_data.get("theme", f"Week {week_num}"))
        topics   = week_data.get("topics", [])
        task     = _pdf_safe(week_data.get("hands_on_task", ""))
        pdf.set_x(pdf.l_margin)

        week_done = all((week_num, t) in completed_topics for t in topics) and len(topics) > 0
        done_tag  = " [done]" if week_done else ""

        # Week header
        if pdf.will_page_break(38):
            pdf.add_page()
        pdf.set_fill_color(219, 234, 254)   # blue-100
        if week_done:
            pdf.set_fill_color(220, 252, 231)  # green-100
        pdf.set_font("Helvetica", "B", 11)
        pdf.multi_cell(0, 8, f"Week {week_num} - {theme}{done_tag}",
                 new_x="LMARGIN", new_y="NEXT", fill=True)

        # Topics
        pdf.set_font("Helvetica", "", 9)
        for t in topics:
            tick    = "[x] " if (week_num, t) in completed_topics else " -  "
            safe_t  = _pdf_safe(t)
            pdf.cell(6)
            pdf.multi_cell(0, 5, f"{tick}{safe_t}", new_x="LMARGIN", new_y="NEXT")

        # Task
        if task:
            pdf.set_font("Helvetica", "I", 9)
            pdf.cell(6)
            pdf.multi_cell(0, 5, f"Project: {task}",
                     new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2)

    # ── Final project ─────────────────────────────────────────────────────────
    final = _pdf_safe(roadmap.get("final_project", ""))
    if final:
        pdf.ln(2)
        pdf.set_font("Helvetica", "B", 12)
        pdf.multi_cell(0, 8, "Final Project", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(0, 6, final, new_x="LMARGIN", new_y="NEXT")

    # ── Resources note ────────────────────────────────────────────────────────
    note = _pdf_safe(roadmap.get("resources_note", ""))
    if note:
        pdf.ln(2)
        pdf.set_font("Helvetica", "I", 9)
        pdf.multi_cell(0, 5, f"Resources: {note}")

    return bytes(pdf.output())
