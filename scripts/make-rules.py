"""Copies the ad-reading rules out of SweJobs, so the demo on this site and the job board can't drift apart.

    python scripts/make-rules.py ../swejobs

Writes the patterns to src/data/rules.json. It also runs the job board's own code on the example ads and saves what it
answered in tests/answers.json. The tests hold the browser version to those answers.
"""
import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from pipeline import ad_facts, classify as c  # noqa: E402

here = Path(__file__).resolve().parent.parent
save = lambda path, data: path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")

save(here / "src/data/rules.json", {
    "swedish": c.SWEDISH_REQUIRED_PATTERNS,
    "citizenship": c.CITIZENSHIP_REQUIRED_PATTERNS,
    "clearance": c.SECURITY_CLEARANCE_REQUIRED_PATTERNS,
    "clearanceNotice": c.CONDITIONAL_CLEARANCE_BOILERPLATE.pattern,
    "noExperience": c.NO_EXPERIENCE_PATTERNS,
    "years": [p.pattern for p in c.YEARS_PATTERNS],
    "numberWords": c._NUMBER_WORDS,
    "numberBeforeYears": c._NUMBER_WORD_BEFORE_YEARS.pattern,
    "seniorTitle": c.SENIOR_PATTERNS,
    "seniorText": c.SENIOR_TEXT_PATTERNS,
    "junior": c.JUNIOR_PATTERNS,
    "mid": c.MID_PATTERNS,
    "graduate": c.GRAD_PROGRAM_PATTERNS,
    "trainee": c.TRAINEE_PROGRAM_PATTERNS,
    "visaNo": c.VISA_NO_PATTERNS,
    "visaYes": c.VISA_SPONSOR_PATTERNS,
    "relocation": c.VISA_RELOCATION_PATTERNS,
    "languageWords": {k: sorted(v) for k, v in c._LANGUAGE_WORDS.items()},
    "swedishTitle": c._SWEDISH_TITLE.pattern,
    "finnishTitle": c._FINNISH_TITLE.pattern,
    "months": ad_facts._MONTHS,
    "deadlines": [ad_facts._ISO.pattern, ad_facts._DAY_MONTH.pattern, ad_facts._MONTH_DAY.pattern],
})


def answer(title: str, body: str) -> dict:
    text = ad_facts.normalize_ad_text(f"{title} {body}").lower()
    years = c._extract_years_required(text)
    stage, _ = c._detect_career_stage(
        headline=title.lower(), text=text, years_required_min=years,
        grad_hits=c._matches(c.GRAD_PROGRAM_PATTERNS, text), trainee_hits=c._matches(c.TRAINEE_PROGRAM_PATTERNS, text),
    )
    citizenship = c._matches(c.CITIZENSHIP_REQUIRED_PATTERNS, text) > 0
    clearance = c._matches(c.SECURITY_CLEARANCE_REQUIRED_PATTERNS, c.CONDITIONAL_CLEARANCE_BOILERPLATE.sub(" ", text)) > 0
    closes = ad_facts.ad_deadline(f"{title} {body}", date(2026, 12, 22))
    return {
        "swedish": c._matches(c.SWEDISH_REQUIRED_PATTERNS, text) > 0,
        "citizenship": citizenship,
        "clearance": clearance,
        "years": years,
        "stage": stage,
        "visa": "no" if citizenship or clearance or c._matches(c.VISA_NO_PATTERNS, text) else "yes" if c._matches(c.VISA_SPONSOR_PATTERNS, text) else "relocation" if c._matches(c.VISA_RELOCATION_PATTERNS, text) else None,
        "deadline": closes and closes.isoformat(),
        "language": c.ad_language(title, body),
    }


demo = [ad["text"] for ad in json.loads((here / "src/data/ads.json").read_text(encoding="utf-8"))]
more = json.loads((here / "tests/more-ads.json").read_text(encoding="utf-8"))
save(here / "tests/answers.json", [{"text": text, "answer": answer(*text.split("\n", 1))} for text in demo + more])
print(f"rules saved, {len(demo + more)} ads answered")
