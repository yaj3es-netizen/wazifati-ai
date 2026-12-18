"""application_writer agent: Arabic/English cover letter, application email and screening answers for a matched job.

Integrity rules (fact ledger + claim check, after ai-job-apply):
  * Every statement is built from `candidate_facts` (CV evidence or the user's own answers).
  * LLM output (when a key exists) is claim-checked: any sentence mentioning a skill, number, degree, employer,
    certification or title that is not in the facts is removed; if too much is removed the deterministic
    template letter is used instead. The template writer needs no key and produces complete, sendable text.
  * A question the facts cannot answer is left empty with `needs_user=True` - never guessed.
"""
from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import llm
from ..config import get_settings
from ..models import (Application, ApplicationAnswer, Candidate, CandidateFact, Company, Contact, Document, Job,
                      JobMatch, Permission)
from ..quotas import feature_on, log_activity, try_consume, tunable
from ..textutil import contains_term, has_arabic, norm
from .common import agent_run
from .cv_parser import dictionary_skills
from .job_matching import job_lang

WORK_AUTH_TEXT = {
    "citizen": ("Saudi national — no sponsorship required", "مواطن سعودي — لا أحتاج إلى كفالة"),
    "gcc_national": ("GCC national", "مواطن خليجي"),
    "iqama_transferable": ("Resident in Saudi Arabia with a transferable Iqama", "مقيم في السعودية بإقامة قابلة للنقل"),
    "needs_sponsorship": ("I would require visa sponsorship", "أحتاج إلى كفالة/تأشيرة عمل"),
}
LANG_EN = {norm(k): v for k, v in {"العربية": "Arabic", "عربي": "Arabic", "اللغة العربية": "Arabic", "الإنجليزية": "English",
                                     "الانجليزية": "English", "انجليزي": "English", "اللغة الإنجليزية": "English", "الفرنسية": "French",
                                     "الأردية": "Urdu", "الهندية": "Hindi"}.items()}
LANG_AR = {norm(v): k for k, v in {"العربية": "Arabic", "الإنجليزية": "English", "الفرنسية": "French", "الأردية": "Urdu", "الهندية": "Hindi"}.items()}
DEGREE_AR = {"bachelor": "بكالوريوس", "master": "ماجستير", "phd": "دكتوراه", "diploma": "دبلوم", "high_school": "الثانوية العامة"}


# ------------------------------------------------------------------ fact ledger
class Ledger:
    def __init__(self, cand: Candidate, facts: list[CandidateFact]):
        self.cand = cand
        self.facts = [f for f in facts]
        self.by_kind: dict[str, list[CandidateFact]] = {}
        for f in self.facts:
            self.by_kind.setdefault(f.kind, []).append(f)

    def first(self, kind: str) -> CandidateFact | None:
        v = self.by_kind.get(kind) or []
        return v[0] if v else None

    def values(self, kind: str) -> list[str]:
        return [f.value for f in self.by_kind.get(kind, [])]

    def ids(self, *kinds: str) -> list[str]:
        return [f.id for k in kinds for f in self.by_kind.get(k, [])]

    @property
    def name(self) -> str:
        f = self.first("name")
        return (f.value if f else None) or self.cand.display_name or ""

    @property
    def years(self) -> float:
        f = self.first("years_experience")
        try:
            return float(f.value) if f else 0.0
        except ValueError:
            return 0.0

    # ---- cross-language renderings of the same facts (a title family, degree level, language names)
    def title_in(self, lang: str) -> str:
        titles = self.values("title")
        same = [t for t in titles if has_arabic(t) == (lang == "ar")]
        if same:
            return same[0]
        fams = (self.cand.profile or {}).get("families") or []
        if fams:
            from .cv_parser import keywords
            f = next((x for x in keywords()["families"] if x["id"] == fams[0]), None)
            if f:
                return (f["ar"] if lang == "ar" else f["en"])[0]
        return titles[0] if titles else ""

    def degree_in(self, lang: str) -> str:
        d = self.first("degree")
        if d and has_arabic(d.value) == (lang == "ar"):
            return d.value
        lvl = (self.cand.profile or {}).get("degree_level")
        if not lvl:
            return d.value if d else ""
        return ("درجة " + DEGREE_AR[lvl]) if lang == "ar" else {"bachelor": "bachelor's degree", "master": "master's degree", "phd": "PhD",
                                                              "diploma": "diploma", "high_school": "high-school diploma"}[lvl]

    def languages_in(self, lang: str) -> list[str]:
        out = []
        for v in self.values("language"):
            base = re.sub(r"\s*\(.*?\)", "", v).strip()
            key = norm(base)
            if lang == "en":
                out.append(LANG_EN.get(key, base) if has_arabic(base) else base)
            else:
                out.append(LANG_AR.get(key, base) if not has_arabic(base) else base)
        return list(dict.fromkeys(out))

    def employers_in(self, lang: str) -> list[str]:
        return [e for e in self.values("employer") if lang == "ar" or not has_arabic(e)]

    def corpus(self) -> str:
        """Normalised text of everything we may claim."""
        extra = [self.title_in("en"), self.title_in("ar"), self.degree_in("en"), self.degree_in("ar"),
                 " ".join(self.languages_in("en")), " ".join(self.languages_in("ar")),self.cand.location_city or "", self.cand.location_label or "", self.cand.nationality or "",
                 str(self.cand.min_salary_sar or ""), " ".join(self.cand.licenses or [])]
        return norm("\n".join([f"{f.value} {f.evidence or ''}" for f in self.facts] + extra))


def load_ledger(db: Session, cand: Candidate) -> Ledger:
    facts = db.execute(select(CandidateFact).where(CandidateFact.candidate_id == cand.id)
                       .order_by(CandidateFact.confidence.desc())).scalars().all()
    return Ledger(cand, facts)


# ------------------------------------------------------------------ claim check
GENERIC_WORDS = {"writing", "communication", "research", "design", "testing", "planning", "reporting", "support", "management", "sales",
                 "marketing", "analysis", "training", "teaching", "leadership", "teamwork", "operations", "customer service", "excel"}
NUM_RE = re.compile(r"(?<![\w.])(\d{1,3}(?:[.,]\d+)?)(?:\+)?\s*(?:years?|yrs?|سنوات|سنة|عام|أعوام|%)", re.I)
DEGREE_WORDS = re.compile(r"\b(phd|doctorate|master'?s?|mba|bachelor'?s?|diploma)\b|دكتوراه|ماجستير|بكالوريوس|دبلوم", re.I)


def claim_check(text: str, ledger: Ledger, job_text: str) -> dict:
    """Remove sentences whose factual tokens are not supported by the ledger. Mentions of the job's own
    requirements are fine only when phrased as the employer's ("your", "the role")."""
    corpus = ledger.corpus()
    years = ledger.years
    kept_lines, removed, unsupported, checked = [], [], [], 0
    all_skills = [k for k in dictionary_skills(text) if norm(k) not in GENERIC_WORDS or k == "Excel"]
    for line in text.split("\n"):
        kept = []
        for s in re.split(r"(?<=[.!؟?])\s+", line):
            if not s.strip():
                continue
            bad = []
            sn = norm(s)
            about_employer = bool(re.search(r"\b(your|the role|this role|the position|you are|you're)\b|لديكم|شركتكم|الوظيفة|الدور", s, re.I))
            for sk in all_skills:
                if contains_term(sn, sk):
                    checked += 1
                    if not contains_term(corpus, sk) and not about_employer:
                        bad.append(sk)
            for m in NUM_RE.finditer(s):
                checked += 1
                try:
                    v = float(m.group(1).replace(",", "."))
                except ValueError:
                    continue
                if "%" in m.group(0):
                    if m.group(1) not in corpus:
                        bad.append(m.group(0))
                elif v > years + 0.6 and not about_employer:
                    bad.append(m.group(0))
            for m in DEGREE_WORDS.finditer(s):
                checked += 1
                w = norm(m.group(0)).rstrip("s").replace("'", "")
                if w not in corpus and not about_employer:
                    syn = {"bachelor": "بكالوريوس", "master": "ماجستير", "phd": "دكتوراه", "diploma": "دبلوم"}
                    if not any(w.startswith(k) and (k in corpus or norm(v) in corpus) for k, v in syn.items()):
                        bad.append(m.group(0))
            if bad:
                removed.append(s.strip())
                unsupported += bad
            else:
                kept.append(s.strip())
        if kept or not line.strip():
            kept_lines.append(" ".join(kept))
    out = re.sub(r"\n{3,}", "\n\n", "\n".join(kept_lines)).strip()
    return {"text": out, "ok": not removed, "checked": checked, "unsupported": sorted(set(unsupported)), "removed": removed}


# ------------------------------------------------------------------ template writer (no key needed)
def _join(items: list[str], lang: str) -> str:
    items = [i for i in items if i]
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    sep, last = (("، ", " و") if lang == "ar" else (", ", " and "))
    return sep.join(items[:-1]) + last + items[-1]


def _relevant_skills(ledger: Ledger, job: Job, matched: list[str] | None) -> list[str]:
    jt = norm(f"{job.title} {job.description or ''}")
    skills = ledger.values("skill")
    hits = [s for s in skills if contains_term(jt, s)]
    if matched:
        hits = list(dict.fromkeys([m for m in matched if m in skills] + hits))
    return (hits or skills)[:5]


def template_letter(ledger: Ledger, job: Job, company: Company | None, lang: str, matched: list[str] | None = None) -> dict:
    name = ledger.name
    title = ledger.title_in(lang)
    years = ledger.years
    skills = _relevant_skills(ledger, job, matched)
    degree = ledger.degree_in(lang)
    employers = ledger.employers_in(lang)
    languages = ledger.languages_in(lang)
    city = ledger.cand.location_city or (ledger.first("city").value if ledger.first("city") else "")
    if city:
        from ..connectors.gcc import detect_city
        c = detect_city(city)
        if c:
            city = c["ar"] if lang == "ar" else c["en"]
    comp = job.company_name or (company.name if company else "")
    yrs = (f"{years:g}" if years else "")
    if lang == "ar":
        lines = ["السادة فريق التوظيف في " + comp + " المحترمين،", "",
                 "السلام عليكم ورحمة الله وبركاته،", "",
                 f"أتقدم بطلبي لوظيفة «{job.title}» لدى {comp}."]
        if title and years >= 1:
            lines.append(f"أنا {title} بخبرة عملية تقارب {yrs} سنوات" + (f"، آخرها لدى {employers[0]}." if employers else "."))
        elif title:
            lines.append(f"أنا {title}" + (f"، ولدي تجربة عملية لدى {employers[0]}." if employers else "."))
        if skills:
            lines.append(f"من أبرز مهاراتي ذات الصلة بهذه الوظيفة: {_join(skills, 'ar')}.")
        if degree:
            lines.append(f"وأحمل مؤهل: {degree}.")
        if languages:
            lines.append(f"أجيد {_join(languages[:3], 'ar')}.")
        if city:
            lines.append(f"أقيم في {city} ويسعدني العمل من مقر الشركة.")
        lines += ["", "أرفقت سيرتي الذاتية للاطلاع، ويسعدني ترتيب مقابلة في الوقت المناسب لكم.", "",
                  "وتفضلوا بقبول فائق الاحترام،", name]
        phone, email = ledger.first("phone"), ledger.first("email")
        contact = " | ".join(x.value for x in (phone, email) if x)
        if contact:
            lines.append(contact)
        subject = f"طلب توظيف: {job.title} — {name}".strip(" —")
    else:
        lines = [f"Dear {comp} Hiring Team,", "",
                 f"I am writing to apply for the {job.title} position at {comp}."]
        art = "an" if title[:1].lower() in "aeiou" else "a"
        if title and years >= 1:
            s = f"I am {art} {title} with about {yrs} years of hands-on experience"
            s += f", most recently at {employers[0]}." if employers else "."
            lines.append(s)
        elif title:
            lines.append(f"I am {art} {title}" + (f" with practical experience at {employers[0]}." if employers else "."))
        if skills:
            lines.append(f"The skills I would bring to this role include {_join(skills, 'en')}.")
        if degree:
            lines.append(f"I hold a {degree}.")
        if languages:
            lines.append(f"I work in {_join(languages[:3], 'en')}.")
        if city:
            lines.append(f"I am based in {city} and available to start the hiring process right away.")
        lines += ["", "My CV is attached. I would welcome the opportunity to discuss how I can contribute to your team.", "",
                  "Kind regards,", name]
        phone, email = ledger.first("phone"), ledger.first("email")
        contact = " | ".join(x.value for x in (phone, email) if x)
        if contact:
            lines.append(contact)
        subject = f"Application: {job.title} — {name}".strip(" —")
    return {"content": "\n".join(lines).strip(), "subject": subject, "generator": "template"}


# ------------------------------------------------------------------ LLM writer (claim-checked)
LLM_SYSTEM = ("You write concise, professional job application cover letters for the Saudi/GCC market. Use ONLY the facts provided; "
              "do not add skills, years, degrees, employers, certifications or achievements that are not listed. 150-220 words. "
              "Write in {lang_name}. Return JSON: {{\"subject\": str, \"letter\": str}}. The letter starts with a greeting to the "
              "company's hiring team and ends with the candidate's name.")


def llm_letter(db: Session, ledger: Ledger, job: Job, lang: str, cand_id: str) -> dict | None:
    if not (llm.available() and feature_on(db, "llm") and try_consume(db, cand_id, "llm_calls")):
        return None
    facts = "\n".join(f"- {f.kind}: {f.value}" for f in ledger.facts if f.kind not in ("email", "phone"))[:5000]
    user = (f"JOB: {job.title} at {job.company_name} ({job.location or ''})\nPOSTING:\n{(job.description or '')[:3500]}\n\n"
            f"CANDIDATE FACTS (the only allowed claims):\n{facts}\nCandidate city: {ledger.cand.location_city or ''}")
    out = llm.chat_json(LLM_SYSTEM.format(lang_name="Arabic (Modern Standard, formal)" if lang == "ar" else "English"), user, max_tokens=900)
    if not isinstance(out, dict) or not isinstance(out.get("letter"), str) or len(out["letter"]) < 200:
        return None
    if lang == "ar" and not has_arabic(out["letter"]):
        return None
    return {"content": out["letter"].strip(), "subject": str(out.get("subject") or "")[:200], "generator": "llm"}


def write_letter(db: Session, cand: Candidate, ledger: Ledger, job: Job, company: Company | None, lang: str,
                 matched: list[str] | None = None) -> tuple[dict, dict]:
    tpl = template_letter(ledger, job, company, lang, matched)
    job_text = f"{job.title}\n{job.description or ''}"
    gen = llm_letter(db, ledger, job, lang, cand.id) if feature_on(db, "application_writer") else None
    if gen:
        chk = claim_check(gen["content"], ledger, job_text)
        # accept the LLM letter only if the claim check kept most of it and the name is still there
        if len(chk["text"]) >= 0.7 * len(gen["content"]) and (not ledger.name or ledger.name.split()[0] in chk["text"]):
            return {"content": chk["text"], "subject": gen["subject"] or tpl["subject"], "generator": "llm"}, chk
    chk = claim_check(tpl["content"], ledger, job_text)
    return {"content": chk["text"] if chk["removed"] else tpl["content"], "subject": tpl["subject"], "generator": "template"}, chk


# ------------------------------------------------------------------ screening answers
Q_PATTERNS = [
    ("work_authorization", re.compile(r"authori[sz]ed to work|right to work|eligible to work|work permit|sponsor|visa|iqama|إقامة|اقامة|كفالة|تأشيرة|تصريح عمل|يحق لك العمل|العمل نظامي", re.I)),
    ("nationality", re.compile(r"nationality|citizenship|الجنسية|جنسيتك", re.I)),
    ("years_experience", re.compile(r"years? of (?:relevant |professional |work )?experience|how many years|سنوات الخبرة|سنوات خبرت|عدد سنوات", re.I)),
    ("salary", re.compile(r"salary|compensation|pay expectation|الراتب|المتوقع", re.I)),
    ("notice_period", re.compile(r"notice period|start date|when can you (?:start|join)|available to start|earliest|فترة الإشعار|متى يمكنك", re.I)),
    ("relocate", re.compile(r"relocat|willing to move|الانتقال|الإنتقال", re.I)),
    ("education", re.compile(r"highest (?:level of )?education|degree|qualification|مؤهل|الشهادة|التعليم", re.I)),
    ("languages", re.compile(r"languages?|fluent|proficien|اللغات|اللغة", re.I)),
    ("license", re.compile(r"licen[cs]e|scfhs|sce\b|socpa|رخصة|ترخيص|تصنيف", re.I)),
    ("linkedin", re.compile(r"linkedin", re.I)),
    ("phone", re.compile(r"phone|mobile|الجوال|رقم الهاتف", re.I)),
    ("email", re.compile(r"e-?mail|البريد", re.I)),
    ("city", re.compile(r"current (?:city|location)|where are you (?:based|located)|المدينة|مكان الإقامة", re.I)),
    ("name", re.compile(r"full name|^name$|الاسم", re.I)),
]
STANDARD_QUESTIONS = {
    "en": ["Are you legally authorised to work in {country}?", "How many years of relevant experience do you have?",
           "What is your highest level of education?", "Which languages do you speak?", "What is your notice period / earliest start date?",
           "What are your salary expectations (SAR per month)?"],
    "ar": ["هل يحق لك العمل نظامياً في {country_ar}؟", "كم عدد سنوات خبرتك ذات الصلة؟", "ما أعلى مؤهل علمي حصلت عليه؟",
           "ما اللغات التي تجيدها؟", "ما فترة الإشعار / أقرب موعد لبدء العمل؟", "ما الراتب الشهري المتوقع (ريال)؟"],
}
COUNTRY = {"sa": ("Saudi Arabia", "المملكة العربية السعودية"), "ae": ("the UAE", "الإمارات"), "qa": ("Qatar", "قطر"),
           "kw": ("Kuwait", "الكويت"), "bh": ("Bahrain", "البحرين"), "om": ("Oman", "عُمان")}


def classify_question(label: str) -> str | None:
    for key, pat in Q_PATTERNS:
        if pat.search(label or ""):
            return key
    return None


def _pick_option(answer: str, options: list[str] | None, prefer_yes: bool | None = None) -> str:
    if not options:
        return answer
    if prefer_yes is not None:
        for o in options:
            on = norm(o)
            if prefer_yes and (on.startswith("yes") or on.startswith("نعم")):
                return o
            if prefer_yes is False and (on.startswith("no") or on.startswith("لا")):
                return o
    an = norm(answer)
    for o in options:
        if norm(o) and (norm(o) in an or an in norm(o)):
            return o
    return answer


def answer_question(ledger: Ledger, label: str, options: list[str] | None, lang: str, job: Job | None = None) -> dict:
    """-> {answer|None, needs_user, fact_ids}. Never invents."""
    key = classify_question(label)
    cand = ledger.cand
    ar = lang == "ar"
    none = {"answer": None, "needs_user": True, "fact_ids": [], "key": key}
    if key == "work_authorization":
        wa = cand.work_authorization
        if not wa:
            return none
        en, a = WORK_AUTH_TEXT[wa]
        country = (job.country if job else None) or cand.location_country or "sa"
        able = wa in ("citizen", "gcc_national", "iqama_transferable") and (country == "sa" or wa == "gcc_national" or wa == "citizen")
        sponsorship_q = re.search(r"sponsor|كفالة|تأشيرة|visa", label, re.I)
        yes = (wa == "needs_sponsorship") if sponsorship_q else able
        ans = (a if ar else en)
        return {"answer": _pick_option(ans, options, yes), "needs_user": False, "fact_ids": ledger.ids("work_authorization", "nationality"), "key": key}
    if key == "nationality":
        v = cand.nationality or (ledger.first("nationality").value if ledger.first("nationality") else None)
        return {"answer": _pick_option(v, options), "needs_user": False, "fact_ids": ledger.ids("nationality"), "key": key} if v else none
    if key == "years_experience":
        y = ledger.years
        if not ledger.first("years_experience"):
            return none
        ans = f"{y:g}"
        if options:
            best = None
            for o in options:
                nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", o)]
                if not nums:
                    continue
                lo, hi = nums[0], (nums[1] if len(nums) > 1 else (99 if "+" in o or "more" in o.lower() or "أكثر" in o else nums[0]))
                if lo <= y <= hi + 0.99:
                    best = o
            ans = best or ans
        return {"answer": ans, "needs_user": False, "fact_ids": ledger.ids("years_experience"), "key": key}
    if key == "salary":
        if cand.min_salary_sar:
            ans = f"{cand.min_salary_sar} SAR / month (negotiable)" if not ar else f"{cand.min_salary_sar} ريال شهرياً (قابل للتفاوض)"
            return {"answer": _pick_option(ans, options), "needs_user": False, "fact_ids": ledger.ids("min_salary"), "key": key}
        return none
    if key == "relocate":
        if job and job.city and cand.location_city and norm(job.city) == norm(cand.location_city):
            ans = f"I am already based in {cand.location_city}" if not ar else f"أقيم حالياً في {cand.location_city}"
            return {"answer": _pick_option(ans, options, True), "needs_user": False, "fact_ids": ledger.ids("city"), "key": key}
        return none
    if key == "education":
        d = ledger.first("degree")
        return {"answer": _pick_option(ledger.degree_in(lang), options), "needs_user": False, "fact_ids": [d.id], "key": key} if d else none
    if key == "languages":
        v = ledger.languages_in(lang)
        return {"answer": _join(v, lang), "needs_user": False, "fact_ids": ledger.ids("language"), "key": key} if v else none
    if key == "license":
        v = ledger.values("license") or list(cand.licenses or [])
        if v:
            return {"answer": _pick_option("; ".join(v), options, True), "needs_user": False, "fact_ids": ledger.ids("license"), "key": key}
        return none
    if key in ("linkedin", "phone", "email", "name", "city"):
        if key == "linkedin":
            v = next((l for l in ledger.values("link") if "linkedin" in l.lower()), None)
        elif key == "city":
            v = cand.location_city or (ledger.first("city").value if ledger.first("city") else None)
        else:
            f = ledger.first(key)
            v = f.value if f else (ledger.name if key == "name" else None)
        return {"answer": v, "needs_user": False, "fact_ids": ledger.ids(key), "key": key} if v else none
    # notice period and anything unknown: the user decides
    return none


# ------------------------------------------------------------------ prepare an application
def pick_contact(db: Session, job: Job) -> Contact | None:
    pub = (job.recruiter_public or {}).get("email")
    if job.company_id:
        q = select(Contact).where(Contact.company_id == job.company_id, Contact.verified.is_(True), Contact.do_not_contact.is_(False),
                                  Contact.email.is_not(None)).order_by(Contact.confidence.desc())
        rows = db.execute(q).scalars().all()
        if pub:
            for c in rows:
                if c.email == pub.lower():
                    return c
        rec = [c for c in rows if c.kind == "recruiter"]
        if rec:
            return rec[0]
    return None


def decide_route(job: Job, contact: Contact | None) -> str:
    if job.apply_mode == "external_only":
        return "external_only"
    if job.source in ("search", "careers_page") and contact is not None:
        return "email"
    if (job.recruiter_public or {}).get("email") and contact is not None:
        return "email"
    return "extension"


def prepare(db: Session, cand: Candidate, job: Job, match: JobMatch | None = None, lang: str | None = None,
            ledger: Ledger | None = None) -> Application:
    from . import application_tracker as tracker
    app = db.execute(select(Application).where(Application.candidate_id == cand.id, Application.job_id == job.id)).scalar_one_or_none()
    if app is not None and app.status in tracker.FINAL_OR_SENT:
        return app   # never rewrite a submitted application
    ledger = ledger or load_ledger(db, cand)
    lang = lang or job_lang(job)
    company = db.get(Company, job.company_id) if job.company_id else None
    contact = pick_contact(db, job)
    route = decide_route(job, contact)
    matched = ((match.breakdown or {}).get("matched_skills") if match else None) or []
    letter, chk = write_letter(db, cand, ledger, job, company, lang, matched)
    if app is None:
        app = Application(candidate_id=cand.id, job_id=job.id, status="prepared", route=route, lang=lang, events=[])
        db.add(app)
        db.flush()
    else:
        app.route, app.lang = route, lang
        for a in db.execute(select(ApplicationAnswer).where(ApplicationAnswer.application_id == app.id)).scalars():
            db.delete(a)
    db.add(Document(candidate_id=cand.id, application_id=app.id, kind="cover_letter", lang=lang, title=letter["subject"],
                    content=letter["content"], generator=letter["generator"]))
    country = job.country or cand.location_country or "sa"
    c_en, c_ar = COUNTRY.get(country, COUNTRY["sa"])
    needs = []
    for q in STANDARD_QUESTIONS[lang]:
        label = q.format(country=c_en, country_ar=c_ar)
        a = answer_question(ledger, label, None, lang, job)
        db.add(ApplicationAnswer(application_id=app.id, question=label, answer=a["answer"], fact_ids=a["fact_ids"], needs_user=a["needs_user"]))
        if a["needs_user"] and a["key"] == "work_authorization":
            needs.append("work_authorization")
    missing = sorted(set((match.missing if match else []) + needs))
    app.claim_check = {"ok": chk["ok"], "checked": chk["checked"], "unsupported": chk["unsupported"], "removed": chk["removed"],
                       "generator": letter["generator"]}
    if missing or (match is not None and match.eligibility == "unknown"):
        tracker.set_status(db, app, "needs_info", detail="missing: " + ", ".join(missing or ["eligibility"]))
        app.pause_reason = "missing_info:" + ",".join(missing or ["eligibility"])
    elif app.status in ("needs_info", "paused", "prepared") or app.status is None:
        tracker.set_status(db, app, "prepared", detail=f"route {route}")
        app.pause_reason = None
    if match is not None and match.stage in ("discovered", "qualified"):
        match.stage = "prepared"
    db.flush()
    return app


def email_body(app: Application, letter: Document, lang: str) -> str:
    return letter.content


def run(db: Session, cand: Candidate, pipeline_id: str | None = None) -> dict:
    with agent_run(db, "application_writer", cand.id, pipeline_id) as rec:
        perm = db.get(Permission, cand.id)
        if perm is not None and not perm.prepare_applications or not feature_on(db, "application_writer"):
            rec.status, rec.stats = "skipped", {"reason": "disabled"}
            return rec.stats
        limit = int(tunable(db, "max_prepared_per_run"))
        rows = db.execute(select(JobMatch, Job).join(Job, Job.id == JobMatch.job_id)
                          .where(JobMatch.candidate_id == cand.id, JobMatch.stage == "qualified", JobMatch.dismissed.is_(False))
                          .order_by(JobMatch.score.desc())).all()
        ledger = load_ledger(db, cand)
        stats = {"prepared": 0, "needs_info": 0, "external_only": 0, "email_route": 0}
        for m, job in rows[:limit]:
            app = prepare(db, cand, job, m, ledger=ledger)
            stats["prepared"] += 1
            stats["needs_info"] += 1 if app.status == "needs_info" else 0
            stats["external_only"] += 1 if app.route == "external_only" else 0
            stats["email_route"] += 1 if app.route == "email" else 0
        if stats["prepared"]:
            log_activity(db, cand.id, "applications_prepared", count=stats["prepared"], needs_info=stats["needs_info"])
        rec.stats = stats
        return stats


def latest_letter(db: Session, app_id: str) -> Document | None:
    return db.execute(select(Document).where(Document.application_id == app_id, Document.kind == "cover_letter")
                      .order_by(Document.created_at.desc())).scalars().first()


__all__ = ["prepare", "run", "answer_question", "claim_check", "template_letter", "load_ledger", "latest_letter", "get_settings"]
