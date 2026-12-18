"""cv_parser agent: CV file -> text -> structured profile + candidate_facts (with evidence).

Rule-based parser (ported from the Fursa extension, EN + AR) always runs; when an LLM key exists the
LLM returns structured JSON which is merged ONLY where each value can be found in the CV text
(evidence check), so the LLM cannot add facts that are not in the CV."""
from __future__ import annotations

import hashlib
import io
import json
import re
import zipfile
from functools import lru_cache
from pathlib import Path

from .. import llm
from ..textutil import (EMAIL_RE, has_arabic, normalize_arabic, normalize_phone, normalize_text, norm,
                        parse_date, years_of_experience)

DATA = Path(__file__).resolve().parent.parent / "data"


@lru_cache
def keywords() -> dict:
    return json.loads((DATA / "keywords.json").read_text(encoding="utf-8"))


# ------------------------------------------------------------------ extraction
COMMON_AR = ["الخبرة", "الخبرات", "المهارات", "التعليم", "المؤهلات", "الاسم", "البريد", "جامعة", "بكالوريوس", "اللغات", "الشهادات"]


def _fix_visual_arabic(text: str) -> str:
    """Some PDF generators store Arabic in visual order; pick the reading direction with more real words."""
    if not has_arabic(text):
        return text
    def score(t: str) -> int:
        return sum(t.count(w) for w in COMMON_AR)
    rev = "\n".join(" ".join(w[::-1] if has_arabic(w) else w for w in line.split()[::-1]) for line in text.split("\n"))
    text = rev if score(rev) > score(text) else text

    def fix_digits(line: str) -> str:
        arabic_line = has_arabic(line)
        def flip(m):
            d = m.group(0)
            r = d[::-1]
            if len(d) == 4 and not re.fullmatch(r"(19|20)\d\d|1[34]\d\d", d) and re.fullmatch(r"(19|20)\d\d|1[34]\d\d", r):
                return r
            if arabic_line and len(d) >= 9 and not re.match(r"(05|9665|00|5)", d) and re.match(r"(05|9665|5)", r):
                return r
            return d
        return re.sub(r"(?<![\d.])\d{4,15}(?![\d.])", flip, line)
    text = "\n".join(fix_digits(l) for l in text.split("\n"))
    return re.sub(r"([\u0600-\u06FF])([A-Za-z])", r"\1 \2", text)


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf") or data[:4] == b"%PDF":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join((p.extract_text() or "") for p in reader.pages[:12])
        return _fix_visual_arabic(normalize_text(text))
    if name.endswith(".docx") or data[:2] == b"PK":
        try:
            import docx
            d = docx.Document(io.BytesIO(data))
            parts = [p.text for p in d.paragraphs]
            for t in d.tables:
                for row in t.rows:
                    parts.append(" | ".join(c.text for c in row.cells))
            return normalize_text("\n".join(parts))
        except Exception:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                xml = z.read("word/document.xml").decode("utf-8", "ignore")
            xml = re.sub(r"</w:p>", "\n", xml)
            return normalize_text(re.sub(r"<[^>]+>", "", xml))
    return normalize_text(data.decode("utf-8", "ignore"))


# ------------------------------------------------------------------ rule parser (port of fursa/js/parser.js)
SECTION_PATTERNS = {
    "summary": r"^(summary|professional summary|profile|objective|career objective|about me|الملخص|ملخص|نبذة( عني| مختصرة)?|الهدف( الوظيفي)?|الملف الشخصي)$",
    "education": r"^(education|academic background|academic qualifications?|qualifications|education and qualifications|التعليم|المؤهلات( العلمية| الأكاديمية)?|المؤهل( العلمي)?|التحصيل العلمي|الدراسة)$",
    "experience": r"^(experience|work experience|professional experience|employment history|work history|internships?|training|experience & internships|الخبرات?( العملية| المهنية)?|الخبرة( العملية)?|الخبرات العملية|التدريب( التعاوني| الميداني)?|السجل المهني)$",
    "skills": r"^(skills|technical skills|core skills|key skills|competencies|core competencies|skills & tools|tools|المهارات( التقنية| الشخصية)?|المهارات والأدوات|الكفاءات|المهارات الفنية)$",
    "projects": r"^(projects|academic projects|graduation project|المشاريع|المشاريع الأكاديمية|مشروع التخرج)$",
    "certifications": r"^(certifications?|certificates|licenses|courses|courses & certifications|الشهادات( المهنية)?|الدورات( التدريبية)?|الرخص)$",
    "languages": r"^(languages|اللغات)$",
    "personal": r"^(personal (information|details|info)|contact|contact information|البيانات الشخصية|المعلومات الشخصية|معلومات التواصل|بيانات التواصل)$",
    "references": r"^(references|المعرفون|المراجع)$",
    "activities": r"^(activities|volunteering|volunteer experience|extracurricular activities|achievements|awards|الأنشطة|العمل التطوعي|الإنجازات|الجوائز)$",
}


def _heading(line: str) -> str | None:
    clean = re.sub(r"[:：\-–—|•*#]+$", "", line)
    clean = re.sub(r"^[•*#\-–—\s]+", "", clean).strip()
    if not clean or len(clean) > 45:
        return None
    for k, pat in SECTION_PATTERNS.items():
        if re.match(pat, clean, re.I):
            return k
    return None


def split_sections(text: str) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {"header": []}
    cur = "header"
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        h = _heading(line)
        if h:
            cur = h
            out.setdefault(cur, [])
            continue
        m = re.match(r"^([^:：]{3,30})[:：]\s*(.+)$", line)
        if m:
            h2 = _heading(m.group(1))
            if h2 and h2 != "personal":
                out.setdefault(h2, []).append(m.group(2).strip())
                continue
        out.setdefault(cur, []).append(line)
    return out


CITIES = [
    ("Riyadh", ["riyadh", "الرياض"]), ("Jeddah", ["jeddah", "jiddah", "jedda", "جدة", "جده"]), ("Dammam", ["dammam", "الدمام"]),
    ("Khobar", ["khobar", "al khobar", "al-khobar", "الخبر"]), ("Dhahran", ["dhahran", "الظهران"]), ("Makkah", ["makkah", "mecca", "مكة", "مكه"]),
    ("Madinah", ["madinah", "medina", "المدينة المنورة", "المدينه"]), ("Taif", ["taif", "الطائف"]), ("Abha", ["abha", "أبها", "ابها"]),
    ("Tabuk", ["tabuk", "تبوك"]), ("Buraidah", ["buraidah", "buraydah", "بريدة"]), ("Hail", ["hail", "حائل"]), ("Jubail", ["jubail", "الجبيل"]),
    ("Yanbu", ["yanbu", "ينبع"]), ("Najran", ["najran", "نجران"]), ("Jazan", ["jazan", "jizan", "جازان", "جيزان"]),
    ("Al Ahsa", ["al ahsa", "al-ahsa", "hofuf", "الأحساء", "الاحساء"]), ("Dubai", ["dubai", "دبي"]),
    ("Abu Dhabi", ["abu dhabi", "أبوظبي", "أبو ظبي", "ابوظبي"]), ("Sharjah", ["sharjah", "الشارقة"]), ("Doha", ["doha", "الدوحة"]),
    ("Kuwait", ["kuwait city", "الكويت"]), ("Manama", ["manama", "المنامة"]), ("Muscat", ["muscat", "مسقط"]),
]

NAME_STOP = re.compile(r"(curriculum|vitae|resume|résumé|cv\b|السيرة|سيرة ذاتية|الذاتية|page|engineer|developer|analyst|accountant|"
                       r"specialist|student|graduate|مهندس|محاسب|طالب|خريج|محلل|@|https?:|www\.|\d)", re.I)
DEGREE_RE = re.compile(r"(bachelor|b\.?\s?sc|b\.?\s?eng|b\.?a\.?\b|\bbs\b|master|m\.?\s?sc|mba|phd|doctorate|diploma|associate degree|"
                       r"high school|بكالوريوس|ماجستير|دكتوراه|دبلوم|ثانوية|الثانوية العامة)", re.I)


def extract_name(text: str, sections: dict) -> str:
    m = re.search(r"(?:^|\n)\s*(?:full name|name|الاسم(?: الكامل)?)\s*[:：]\s*([^\n]{3,60})", text, re.I)
    if m:
        return m.group(1).strip()
    for l in (sections.get("header") or text.split("\n"))[:8]:
        line = re.sub(r"[|•·,]+.*$", "", l).strip()
        if not line or NAME_STOP.search(line):
            continue
        words = line.split()
        if 2 <= len(words) <= 5 and (re.fullmatch(r"[A-Za-z\u00C0-\u024F'.-]+(\s+[A-Za-z\u00C0-\u024F'.-]+){1,4}", line)
                                     or re.fullmatch(r"[\u0600-\u06FF]+(\s+[\u0600-\u06FF]+){1,4}", line)):
            return line if (re.search(r"[a-z]", line) or has_arabic(line)) else line.title()
    return ""


def extract_phone(text: str) -> str:
    cands = re.findall(r"(?:\+|00)?\d[\d\s().-]{7,18}\d", text)
    best, best_score = "", -1
    for c in cands:
        if re.fullmatch(r"\s*(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}\s*", c):
            continue
        p = normalize_phone(c)
        if not p:
            continue
        sc = 3 if re.fullmatch(r"\+9665\d{8}", p) else 2 if re.match(r"\+(971|974|965|973|968)", p) else 1
        if sc > best_score:
            best, best_score = p, sc
    return best


def extract_city(text: str) -> str:
    head = "\n".join(text.split("\n")[:20])
    for zone in (head, text):
        low = zone.lower()
        best = None
        for name, alts in CITIES:
            for a in alts:
                m = re.search(re.escape(a), zone) if has_arabic(a) else re.search(rf"\b{re.escape(a)}\b", low)
                if m and (best is None or m.start() < best[1]):
                    best = (name, m.start())
        if best:
            return best[0]
    return ""


def extract_gpa(text: str) -> str:
    t = text.replace("،", ",")
    m = re.search(r"(?:gpa|cgpa|grade point average|المعدل(?: التراكمي)?|معدل تراكمي)\s*[:：]?\s*(\d(?:\.\d{1,2})?)\s*(?:/|out of|من)\s*(\d(?:\.\d{1,2})?)", t, re.I)
    if m:
        return f"{m.group(1)}/{m.group(2)}"
    m = re.search(r"(\d(?:\.\d{1,2})?)\s*من\s*(\d(?:\.\d{1,2})?)\s*[:：]?\s*المعدل", t)   # visual-order Arabic PDF
    if m:
        return f"{m.group(2)}/{m.group(1)}"
    m = re.search(r"(?:gpa|cgpa|المعدل(?: التراكمي)?)\s*[:：]?\s*(\d(?:\.\d{1,2})?)", t, re.I)
    if m:
        return m.group(1)
    m = re.search(r"\b([0-4]\.\d{1,2})\s*/\s*(4(?:\.0{1,2})?|5(?:\.0{1,2})?)\b", t)
    return f"{m.group(1)}/{m.group(2)}" if m else ""


def extract_graduation_year(edu: list[str], text: str) -> str:
    src = " ".join(edu) if edu else text
    m = re.search(r"(?:expected|متوقع|graduation|التخرج|تخرج)[^\d]{0,20}((?:19|20)\d{2}|1[34]\d{2})", src, re.I)
    if m:
        y = parse_date(m.group(1))
        return str(y.year) if y else m.group(1)
    years = []
    for y in re.findall(r"\b(19[89]\d|20[0-3]\d|14[0-6]\d)\b", src):
        d = parse_date(y)
        if d and d.year <= 2035:
            years.append(d.year)
    return str(max(years)) if years else ""


def _split_list(lines: list[str]) -> list[str]:
    items = []
    for l in lines:
        for part in re.split(r"[,،;|•·▪●◦✓]|\s-\s|\s{2,}", l):
            p = re.sub(r"^[\-–*\s]+|[\s.]+$", "", part).strip()
            if p and len(p) <= 40 and len(p.split()) <= 5:
                items.append(p)
    return items


def _uniq(xs: list[str]) -> list[str]:
    seen, out = set(), []
    for x in xs:
        k = normalize_arabic(str(x).lower()).strip()
        if k and k not in seen:
            seen.add(k)
            out.append(x)
    return out


@lru_cache
def _skill_patterns() -> list[tuple[str, "re.Pattern"]]:
    allsk = sorted({s for f in keywords()["families"] for s in f["skills"]})
    out = []
    for s in allsk:
        k = normalize_arabic(s.lower())
        out.append((s, re.compile(re.escape(k) if has_arabic(k) else rf"(^|[^a-z0-9+#]){re.escape(k)}($|[^a-z0-9+#])", re.I)))
    return out


@lru_cache
def _title_patterns() -> list[tuple[str, str, "re.Pattern"]]:
    out = []
    for f in keywords()["families"]:
        for title in f["en"] + f["ar"]:
            k = normalize_arabic(title.lower())
            if len(k) < 4:
                continue
            pat = (rf"(^|[^\u0600-\u06FF]){re.escape(k)}($|[^\u0600-\u06FF])" if has_arabic(k) else rf"\b{re.escape(k)}\b")
            out.append((title, f["id"], re.compile(pat, re.I)))
    return out


def dictionary_skills(text: str) -> list[str]:
    hay = normalize_arabic(text.lower())
    return sorted(s for s, pat in _skill_patterns() if pat.search(hay))


def dictionary_titles(text: str) -> list[tuple[str, str]]:
    hay = normalize_arabic(text.lower())
    return [(t, fid) for t, fid, pat in _title_patterns() if pat.search(hay)]


def _employers(exp_lines: list[str]) -> list[str]:
    out = []
    for l in exp_lines:
        if re.search(r"\b(19|20)\d{2}\b", l) and len(re.sub(r"[\d\W]|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|present", "", l.lower())) < 6:
            continue
        m = re.search(r"(?:\bat\b|@|\s[-–|]\s|لدى|في شركة|شركة)\s*([A-Z\u0600-\u06FF][\w\u0600-\u06FF&.\- ]{2,50})", l)
        if m:
            name = re.split(r"\s[-–|(]\s?|\d", m.group(1))[0].strip(" ,.")
            if 2 < len(name) < 50:
                out.append(name)
    return _uniq(out)[:10]


LINK_RE = re.compile(r"(?:https?://)?(?:www\.|[a-z]{2,3}\.)?(?:linkedin\.com/in/|github\.com/)[A-Za-z0-9_%-]+/?|https?://[A-Za-z0-9.-]+\.[a-z]{2,}(?:/[^\s|,]*)?", re.I)


def extract_links(text: str) -> list[str]:
    out = []
    for m in LINK_RE.finditer(text):
        u = m.group(0).rstrip("/.,")
        if "@" in u:
            continue
        out.append(u if u.lower().startswith("http") else "https://" + u)
    return _uniq(out)[:6]


def parse_rules(raw: str) -> dict:
    text = normalize_text(raw)
    sec = split_sections(text)
    edu, exp = sec.get("education", []), sec.get("experience", [])
    titles = dictionary_titles("\n".join(sec.get("header", [])[:6] + exp + sec.get("summary", [])))
    skills = _uniq(_split_list(sec.get("skills", [])) + dictionary_skills(text))[:60]
    nat = re.search(r"(?:nationality|الجنسية)\s*[:：]\s*([^\n,|]{2,30})", text, re.I)
    deg_line = next((l.strip()[:160] for l in (edu or text.split("\n")) if DEGREE_RE.search(l)), "")
    level = ""
    if deg_line:
        dl = deg_line.lower()
        level = ("phd" if re.search(r"phd|doctor|دكتوراه", dl) else "master" if re.search(r"master|m\.?sc|mba|ماجستير", dl)
                 else "bachelor" if re.search(r"bachelor|b\.?sc|b\.?eng|بكالوريوس|\bbs\b|b\.a", dl)
                 else "diploma" if re.search(r"diploma|دبلوم|associate", dl) else "high_school")
    licenses = [l for l in sec.get("certifications", []) if re.search(r"licen|رخصة|ترخيص|scfhs|هيئة التخصصات|socpa|cpa|pmp|sce|هيئة المهندسين", l, re.I)]
    name = extract_name(text, sec)
    ar = len(re.findall(r"[\u0600-\u06FF]", text)); en = len(re.findall(r"[A-Za-z]", text))
    return {
        "name": name,
        "email": (EMAIL_RE.search(text).group(0).lower() if EMAIL_RE.search(text) else ""),
        "phone": extract_phone(text),
        "city": extract_city(text),
        "nationality": nat.group(1).strip() if nat else "",
        "degree": deg_line, "degree_level": level,
        "education": edu[:8],
        "graduation_year": extract_graduation_year(edu, text),
        "gpa": extract_gpa(text),
        "skills": skills,
        "experience": exp[:20],
        "years_experience": years_of_experience(exp or text.split("\n")),
        "employers": _employers(exp),
        "titles": _uniq([t for t, _ in titles])[:12],
        "families": _uniq([f for _, f in titles])[:6],
        "summary": " ".join(sec.get("summary", []))[:600],
        "certifications": sec.get("certifications", [])[:12],
        "licenses": licenses[:6],
        "languages": _split_list(sec.get("languages", []))[:8],
        "links": extract_links(text),
        "lang": "ar" if ar > en else "en",
    }


# ------------------------------------------------------------------ LLM structured parse (evidence-checked)
LLM_SYSTEM = ("You extract facts from a CV. Output JSON only with keys: name, email, phone, city, nationality, degree, "
              "degree_level (high_school|diploma|bachelor|master|phd), graduation_year, skills (list), titles (list of job titles held "
              "or targeted, in the CV language plus English equivalent), employers (list), languages (list), certifications (list), "
              "licenses (list), years_experience (number), summary (2 sentences, no new facts). Copy values exactly as written. "
              "Never guess: use empty string or [] when absent. Dates may be Hijri (هـ).")


def _in_text(value: str, text_norm: str) -> bool:
    v = norm(value)
    return bool(v) and (v in text_norm or all(w in text_norm for w in v.split() if len(w) > 2))


def parse_llm(text: str, rules: dict) -> dict | None:
    out = llm.chat_json(LLM_SYSTEM, text[:12000])
    if not isinstance(out, dict):
        return None
    tn = norm(text)
    merged = dict(rules)
    for k in ("name", "email", "city", "nationality", "degree", "graduation_year"):
        v = str(out.get(k) or "").strip()
        if v and _in_text(v, tn) and not merged.get(k):
            merged[k] = v
    for k in ("skills", "titles", "employers", "languages", "certifications", "licenses"):
        vals = [str(x).strip() for x in (out.get(k) or []) if isinstance(x, (str, int, float))]
        scope = tn
        if k == "employers" and rules.get("experience"):
            scope = norm("\n".join(rules["experience"]))   # an employer must appear in the experience section
        keep = [v for v in vals if _in_text(v, scope)]
        if k == "titles":   # translated equivalents are allowed but flagged as derived
            merged["titles_derived"] = _uniq([v for v in vals if v not in keep])[:8]
        merged[k] = _uniq(list(merged.get(k) or []) + keep)[:60]
    if out.get("degree_level") in ("high_school", "diploma", "bachelor", "master", "phd") and not merged.get("degree_level"):
        merged["degree_level"] = out["degree_level"]
    if not merged.get("summary") and isinstance(out.get("summary"), str):
        merged["summary_generated"] = out["summary"][:600]
    return merged


# ------------------------------------------------------------------ facts
def _evidence(text: str, value: str) -> str | None:
    v = str(value)
    for line in text.split("\n"):
        if v and (v.lower() in line.lower() or norm(v) in norm(line)):
            return line.strip()[:300]
    return None


def build_facts(profile: dict, text: str) -> list[dict]:
    facts = []
    def add(kind, value, conf=0.9):
        if value in (None, "", []):
            return
        facts.append({"kind": kind, "value": str(value), "evidence": _evidence(text, value), "confidence": conf})
    for k in ("name", "email", "phone", "city", "nationality", "degree", "graduation_year", "gpa"):
        add(k, profile.get(k))
    if profile.get("phone") and not _evidence(text, profile["phone"]):
        facts[-1 if facts and facts[-1]["kind"] == "phone" else 0]["evidence"] = "normalised from CV phone number"
    for s in profile.get("skills", []):
        add("skill", s, 0.8)
    for t in profile.get("titles", []):
        add("title", t, 0.85)
    for e in profile.get("employers", []):
        add("employer", e, 0.7)
    for l in profile.get("languages", []):
        add("language", l, 0.8)
    for c in profile.get("certifications", []):
        add("certification", c, 0.8)
    for l in profile.get("licenses", []):
        add("license", l, 0.8)
    for u in profile.get("links", []):
        facts.append({"kind": "link", "value": u, "evidence": _evidence(text, u.replace("https://", "")) or u, "confidence": 0.9})
    if profile.get("years_experience"):
        facts.append({"kind": "years_experience", "value": str(profile["years_experience"]),
                      "evidence": "computed from date ranges in the experience section", "confidence": 0.7})
    return facts


def missing_essentials(profile: dict, candidate_nationality: str | None, work_auth: str | None) -> list[str]:
    """Only facts that change eligibility; never invented, always asked."""
    miss = []
    if not (candidate_nationality or profile.get("nationality")):
        miss.append("nationality")
    if not work_auth:
        miss.append("work_authorization")
    regulated = {"nurse", "pharmacist", "doctor", "lab_specialist", "allied_health", "civil_engineer", "electrical_engineer", "mechanical_engineer", "architect"}
    if set(profile.get("families", [])) & regulated and not profile.get("licenses"):
        miss.append("professional_license")
    return miss


def run(filename: str, data: bytes) -> dict:
    text = extract_text(filename, data)
    if len(text) < 40:
        raise ValueError("cv_text_too_short")
    rules = parse_rules(text)
    parsed, parser = rules, "rules"
    if llm.available():
        merged = parse_llm(text, rules)
        if merged:
            parsed, parser = merged, "llm"
    return {"text": text, "profile": parsed, "parser": parser, "facts": build_facts(parsed, text),
            "sha256": hashlib.sha256(data).hexdigest(), "lang": parsed.get("lang", "en")}
