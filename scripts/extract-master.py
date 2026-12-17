#!/usr/bin/env python3
"""Extract PICU_Old_MCQ_Master_2017-2026.pptx into data/exams.json as the
standalone "Master 2017–2026" exam (823 unique questions, repeats merged).
Same conventions as the other exams: original recall page images are shown
after reveal (visuals.explanation); no answers invented."""
import hashlib, io, json, re, sys
from pathlib import Path
from PIL import Image
from pptx import Presentation

ROOT = Path(__file__).resolve().parent.parent
PPTX = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "uploads/994B8F29-DB07-4F1C-86AE-350681C3C135/PICU_Old_MCQ_Master_2017-2026.pptx"
IMG_DIR = ROOT / "public/images/exams"
CATEGORY = "Master 2017–2026"
NO_ANSWER = "No answer marked in the recall"

def texts(slide):
    return [sh.text_frame.text.strip() for sh in slide.shapes
            if sh.has_text_frame and sh.text_frame.text.strip()]

def save_image(blob, qnum):
    """Save (dedup by content hash), recompressing JPEGs. Returns relative src."""
    h = hashlib.sha256(blob).hexdigest()[:12]
    name = f"master-2017-2026-q{qnum}-{h}.jpg"
    # reuse an identical image already saved for another master question
    existing = list(IMG_DIR.glob(f"master-2017-2026-q*-{h}.jpg"))
    if existing:
        return f"images/exams/{existing[0].name}"
    path = IMG_DIR / name
    try:
        im = Image.open(io.BytesIO(blob)).convert("RGB")
        if im.width > 1400:
            im = im.resize((1400, round(im.height * 1400 / im.width)))
        im.save(path, "JPEG", quality=82, optimize=True)
    except Exception:
        path.write_bytes(blob)
    return f"images/exams/{name}"

def parse_stem_options(body):
    """Return (stem, choices). Choices only when >=3 sequential options A.."""
    lines = [l.rstrip() for l in body.strip().split("\n")]
    stem_lines, choices, cur = [], {}, None
    for line in lines:
        m = re.match(r"^([A-E])[\.\)]\s+(.*)$", line.strip())
        if m and (cur is not None or m.group(1) == "A"):
            cur = m.group(1); choices[cur] = m.group(2).strip()
        elif cur:
            if line.strip():
                choices[cur] = (choices[cur] + " " + line.strip()).strip()
        else:
            stem_lines.append(line)
    stem = "\n".join(stem_lines).strip()
    letters = list(choices)
    if len(choices) >= 3 and letters == [chr(65 + i) for i in range(len(letters))] \
            and stem and all(choices.values()):
        return stem, choices
    return body.strip(), {}

def main():
    slides = list(Presentation(str(PPTX)).slides)
    by_q = {}
    for s in slides:
        t = texts(s)
        if len(t) > 1 and re.fullmatch(r"Q\d+", t[0]):
            by_q.setdefault(int(t[0][1:]), []).append(s)
    assert sorted(by_q) == list(range(1, 824)), f"unexpected Q range: {len(by_q)}"

    questions, report = [], {"exam": CATEGORY, "questions": 0, "withOptions": 0,
                             "noOptions": 0, "noAnswer": 0, "missingStem": 0, "images": 0}
    for n in range(1, 824):
        qslides = [s for s in by_q[n] if "EXAM ANSWER" not in texts(s)[1]]
        aslide = [s for s in by_q[n] if "EXAM ANSWER" in texts(s)[1]][0]
        first = texts(qslides[0])
        asked = first[3] if len(first) > 3 else ""
        shown = next((x for x in first if x.startswith("Shown:")), "")
        topic = first[4] if len(first) > 4 and "ALL VERSIONS" in first[1] else ""

        notes = qslides[0].notes_slide.notes_text_frame.text.strip()
        body = notes.split("\n\n", 1)[1].strip() if "\n\n" in notes else ""
        body = re.sub(r"^Representative stem:\s*", "", body)
        missing_stem = not body
        if missing_stem:
            stem, choices = f"Question text missing in the recall ({shown.replace('Shown: ', '')}).", {}
        else:
            stem, choices = parse_stem_options(body)
            if topic and topic.lower() not in stem.lower():
                stem = f"{topic}\n\n{stem}"

        # ---- answer slide ----
        at = texts(aslide)
        def after(label):
            for i, x in enumerate(at):
                if x == label or x.startswith(label):
                    return at[i + 1] if i + 1 < len(at) else ""
            return ""
        ai = at.index("ANSWER IN THE EXAM")
        answer_full = at[ai + 1]
        provenance = at[ai + 2] if ai + 2 < len(at) and not at[ai + 2].startswith("WHAT EACH") else ""
        # version rows: triples between WHAT EACH... and SUGGESTION
        wi = next(i for i, x in enumerate(at) if x.startswith("WHAT EACH"))
        si = next(i for i, x in enumerate(at) if x.startswith("SUGGESTION"))
        rows = at[wi + 1:si]
        source_notes = []
        if asked:
            source_notes.append(asked)
        if shown:
            source_notes.append(shown)
        for i in range(0, len(rows) - 2, 3):
            source_notes.append(f"{rows[i]} ({rows[i+1]}): {rows[i+2]}")
        if provenance:
            source_notes.append(f"Answer recorded: {provenance}")

        sugg_label, sugg_text = at[si], at[si + 1] if si + 1 < len(at) else ""
        key_point, calc, evidence = after("KEY POINT"), after("CALCULATION"), after("EVIDENCE")

        has_answer = answer_full != NO_ANSWER
        m = re.match(r"^([A-E])[\.\)]\s*(.*)$", answer_full, re.S)
        correct_letter, correct_text = None, None
        if has_answer:
            if m and m.group(1) in choices:
                correct_letter, correct_text = m.group(1), m.group(2).strip() or choices[m.group(1)]
            elif m:
                correct_text = m.group(2).strip() or answer_full
            else:
                correct_text = answer_full

        parts = []
        if has_answer:
            parts.append(f"Exam answer: {answer_full}")
        if sugg_text and "NO CHANGE" not in sugg_label:
            parts.append(sugg_text)
        if key_point:
            parts.append(f"Key point: {key_point}")
        if calc:
            parts.append(f"Calculation:\n{calc}")
        explanation = "\n\n".join(parts) or None

        # ---- images: original recall pages (question slides) + reference image ----
        figures, seen_src = [], set()
        for s in qslides:
            last_text = ""
            for sh in s.shapes:
                if sh.has_text_frame and sh.text_frame.text.strip():
                    last_text = sh.text_frame.text.strip()
                elif sh.shape_type == 13:
                    src = save_image(sh.image.blob, n)
                    if src in seen_src:
                        continue
                    seen_src.add(src)
                    label = last_text.title() if last_text and len(last_text) < 60 else "Original recall page"
                    figures.append({"src": src, "label": "Original recall page",
                                    "caption": f"{CATEGORY} Q{n} — {label}"})
        # reference image on answer slide, caption is the text after the picture
        shapes = list(aslide.shapes)
        for i, sh in enumerate(shapes):
            if sh.shape_type == 13:
                src = save_image(sh.image.blob, n)
                if src in seen_src:
                    continue
                seen_src.add(src)
                caption = ""
                for nxt in shapes[i + 1:]:
                    if nxt.has_text_frame and nxt.text_frame.text.strip():
                        caption = nxt.text_frame.text.strip(); break
                figures.append({"src": src, "label": "Reference image",
                                "caption": caption or f"{CATEGORY} Q{n} — reference image"})

        questions.append({
            "id": 0, "title": f"{CATEGORY} Q{n}", "scenario": stem, "choices": choices,
            "correctAnswer": correct_letter, "correctAnswerText": correct_text,
            "explanation": explanation,
            "references": [evidence] if evidence else [],
            "sourceNotes": source_notes, "answerOnly": not choices,
            "source": CATEGORY, "category": CATEGORY,
            **({"visuals": {"explanation": figures}} if figures else {}),
        })
        report["questions"] += 1
        report["withOptions" if choices else "noOptions"] += 1
        report["noAnswer"] += 0 if has_answer else 1
        report["missingStem"] += 1 if missing_stem else 0
        report["images"] += len(figures)

    data_path = ROOT / "data/exams.json"
    existing = [q for q in json.loads(data_path.read_text()) if q["category"] != CATEGORY]
    next_id = max(q["id"] for q in existing) + 1
    for q in questions:
        q["id"] = next_id; next_id += 1
    data_path.write_text(json.dumps(existing + questions, ensure_ascii=False))

    rep_path = ROOT / "data/extract-report.json"
    reps = [r for r in json.loads(rep_path.read_text()) if r["exam"] != CATEGORY]
    reps.append(report)
    rep_path.write_text(json.dumps(reps, indent=1, ensure_ascii=False))
    print(json.dumps(report, indent=1))
    print("total questions now:", len(existing) + len(questions))

if __name__ == "__main__":
    main()
