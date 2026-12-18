"""job_matching agent: weighted, explainable score for every GCC job against the candidate's CV.

Weights (configurable starting points, not validated hiring predictors):
  skills 30 · experience 20 · title 15 · location 10 · salary 10 · education 10 · eligibility 5

Text similarity uses pgvector cosine distance over Gemini embeddings when the operator has a key, otherwise
TF-IDF cosine computed in-process. Eligibility distinguishes `unknown` (partial points + the missing fact is asked
from the user) from a confirmed `fail` (never qualifies)."""
from __future__ import annotations

import datetime as dt
import math
import re
from collections import Counter
from functools import lru_cache

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import llm
from ..config import get_settings
from ..connectors.gcc import location_score
from ..models import Candidate, Job, JobMatch, Resume
from ..quotas import feature_on, tunable
from ..textutil import contains_term, has_arabic, norm, tokens
from .common import agent_run
from .cv_parser import dictionary_skills, dictionary_titles

WEIGHTS = {"skills": 30, "experience": 20, "title": 15, "location": 10, "salary": 10, "education": 10, "eligibility": 5}
LEVEL_RANK = {"high_school": 1, "diploma": 2, "bachelor": 3, "master": 4, "phd": 5}
# approximate SAR conversion, monthly salaries are what Saudi candidates state
TO_SAR = {"SAR": 1.0, "USD": 3.75, "AED": 1.02, "QAR": 1.03, "KWD": 12.2, "BHD": 9.95, "OMR": 9.74, "EUR": 4.05, "GBP": 4.75}
STOP = set("the and for with you our your are this that will from have has who all can job role team work able about into their "
           "they them more what when where which while would also other such than then there these those been being were "
           "في من على الى إلى عن مع او أو ان أن هذه هذا التي الذي لدى كما ذلك".split())


# ------------------------------------------------------------------ text similarity
def _doc_tokens(text: str) -> list[str]:
    return [t for t in tokens(text) if t not in STOP and not t.isdigit()]


def tfidf_similarities(cv_text: str, job_texts: list[str]) -> list[float]:
    docs = [_doc_tokens(cv_text)] + [_doc_tokens(t) for t in job_texts]
    n = len(docs)
    df = Counter()
    for d in docs:
        df.update(set(d))
    idf = {t: math.log((1 + n) / (1 + c)) + 1.0 for t, c in df.items()}

    def vec(d):
        tf = Counter(d)
        v = {t: (1 + math.log(c)) * idf[t] for t, c in tf.items()}
        norm_ = math.sqrt(sum(x * x for x in v.values())) or 1.0
        return {t: x / norm_ for t, x in v.items()}
    cv = vec(docs[0])
    out = []
    for d in docs[1:]:
        jv = vec(d)
        out.append(sum(w * jv.get(t, 0.0) for t, w in cv.items()))
    return out


def _cos(a: list[float], b: list[float]) -> float:
    num = sum(x * y for x, y in zip(a, b))
    den = math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
    return num / den if den else 0.0


def embedding_similarities(db: Session, resume: Resume, jobs: list[Job], candidate_id: str) -> list[float] | None:
    """Gemini embeddings stored in pgvector columns; cosine via pgvector on PostgreSQL. None when unavailable."""
    if not (get_settings().gemini_api_key and feature_on(db, "embeddings")):
        return None
    from ..quotas import try_consume
    if resume.embedding is None:
        if not try_consume(db, candidate_id, "llm_calls"):
            return None
        e = llm.embed([resume.text])
        if not e:
            return None
        resume.embedding = e[0]
    missing = [j for j in jobs if j.embedding is None]
    for i in range(0, len(missing), 50):
        chunk = missing[i:i + 50]
        if not try_consume(db, candidate_id, "llm_calls"):
            return None
        e = llm.embed([f"{j.title}\n{j.company_name}\n{j.location or ''}\n{(j.description or '')[:4000]}" for j in chunk])
        if not e:
            return None
        for j, v in zip(chunk, e):
            j.embedding = v
    db.flush()
    if db.bind.dialect.name == "postgresql":
        from pgvector.sqlalchemy import Vector
        from sqlalchemy import Float, bindparam
        ids = [j.id for j in jobs]
        qv = bindparam("qv", list(resume.embedding), type_=Vector(len(resume.embedding)))
        dist = Job.embedding.op("<=>", return_type=Float)(qv)          # pgvector cosine distance
        rows = dict(db.execute(select(Job.id, 1 - dist).where(Job.id.in_(ids))).all())
        return [float(rows.get(j.id) or 0.0) for j in jobs]
    return [_cos(resume.embedding, j.embedding) for j in jobs]


# ------------------------------------------------------------------ factor scorers
YEARS_RE = re.compile(r"(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years?|yrs?)\b|(?:خبرة|خبره)[^\d\n]{0,25}(\d{1,2})\s*(?:سنوات|سنة|سنه|عام|أعوام)|(\d{1,2})\s*(?:سنوات|سنة|أعوام)\s*(?:من\s*)?(?:الخبرة|خبرة)", re.I)
SENIOR = re.compile(r"\b(senior|sr\.?|lead|principal|staff)\b|أول|خبير", re.I)
MANAGER = re.compile(r"\b(manager|head of|director|vp|chief)\b|مدير|رئيس", re.I)
JUNIOR = re.compile(r"\b(junior|jr\.?|entry[- ]level|graduate|intern(ship)?|trainee|fresh)\b|متدرب|حديث التخرج|حديثي التخرج|مبتدئ|تدريب", re.I)


def required_years(title: str, desc: str) -> tuple[int | None, str]:
    vals = []
    for m in YEARS_RE.finditer(desc or ""):
        v = next((int(g) for g in m.groups() if g), None)
        if v is not None and v <= 25:
            vals.append(v)
    if vals:
        return min(vals), "stated"
    if JUNIOR.search(title):
        return 0, "junior title"
    if MANAGER.search(title):
        return 7, "manager title"
    if SENIOR.search(title):
        return 5, "senior title"
    return None, "not stated"


def score_experience(cand_years: float, title: str, desc: str) -> tuple[int, str]:
    req, how = required_years(title, desc)
    w = WEIGHTS["experience"]
    if req is None:
        return 14, f"no requirement stated; you have {cand_years:g} years"
    if cand_years >= req:
        if req == 0 and cand_years > 6:
            return 12, f"entry-level role; you have {cand_years:g} years"
        return w, f"needs {req}+ years ({how}); you have {cand_years:g}"
    gap = req - cand_years
    return max(0, round(w * (1 - gap / max(req, 1)))), f"needs {req}+ years ({how}); you have {cand_years:g}"


@lru_cache
def generic_families() -> frozenset:
    """Seniority-only families (trainee / graduate programmes) say nothing about the field of work."""
    from .cv_parser import keywords
    return frozenset(f["id"] for f in keywords()["families"] if f.get("category") == "graduate")


def field_titles(profile: dict) -> list[str]:
    out = []
    for t in (profile.get("titles") or []) + (profile.get("titles_derived") or []):
        fams = {f for _, f in dictionary_titles(t)}
        if t and not (fams and fams <= generic_families()):
            out.append(t)
    return out


def score_title(profile: dict, job_title: str) -> tuple[int, str]:
    w = WEIGHTS["title"]
    jt = norm(job_title)
    cand_titles = field_titles(profile)
    for t in cand_titles:
        if contains_term(jt, t):
            return w, f"same title: {t}"
    job_fams = {f for _, f in dictionary_titles(job_title)} - generic_families()
    cand_fams = set(profile.get("families") or []) - generic_families()
    if job_fams & cand_fams:
        return 12, "same job family"
    best = 0.0
    jt_tok = set(tokens(job_title)) - STOP
    for t in cand_titles:
        tt = set(tokens(t)) - STOP
        if tt and jt_tok:
            best = max(best, len(tt & jt_tok) / len(tt | jt_tok))
    if best:
        return round(w * min(1.0, best * 1.3)), "related title"
    return 0, "different role"


def score_skills(profile: dict, job_text: str, sim: float, method: str) -> tuple[int, str, list[str]]:
    w = WEIGHTS["skills"]
    hay = norm(job_text)
    cand = [s for s in (profile.get("skills") or []) if len(norm(s)) >= 2]
    matched = [s for s in cand if contains_term(hay, s)]
    job_sk = {norm(s) for s in dictionary_skills(job_text)}
    denom = max(1, min(len(job_sk | {norm(s) for s in matched}), 10))
    coverage = min(1.0, len(matched) / denom)
    sim_n = min(1.0, sim / 0.35) if method == "tfidf" else min(1.0, max(0.0, (sim - 0.5) / 0.35))
    sc = round(w * (0.6 * coverage + 0.4 * sim_n))
    return sc, f"{len(matched)} of your skills appear in the posting" + (f": {', '.join(matched[:6])}" if matched else ""), matched


def _monthly_sar(amount, currency: str | None, desc: str) -> float | None:
    if amount in (None, ""):
        return None
    try:
        a = float(amount)
    except (TypeError, ValueError):
        return None
    rate = TO_SAR.get((currency or "SAR").upper())
    if rate is None:
        return None
    if a > 60000 or re.search(r"per year|annual|annually|/yr|سنوي", desc or "", re.I):
        a = a / 12
    return a * rate


def score_salary(job: Job, min_salary: int | None) -> tuple[int, str]:
    w = WEIGHTS["salary"]
    top = _monthly_sar(job.salary_max or job.salary_min, job.salary_currency, job.description or "")
    if top is None:
        return 5, "salary not published"
    if not min_salary:
        return 6, f"about {int(top):,} SAR/month published; no minimum set"
    if top >= min_salary:
        return w, f"up to ~{int(top):,} SAR/month (your minimum {min_salary:,})"
    return max(0, round(w * top / min_salary) - 3), f"up to ~{int(top):,} SAR/month, below your minimum {min_salary:,}"


DEGREE_REQ = [("phd", re.compile(r"\bph\.?d\b|doctorate|دكتوراه", re.I)), ("master", re.compile(r"\bmaster'?s?\b|\bm\.?sc\b|\bmba\b|ماجستير", re.I)),
              ("bachelor", re.compile(r"\bbachelor'?s?\b|\bb\.?sc\b|\bb\.?s\.?\b|\bb\.?eng\b|degree in|university degree|بكالوريوس|شهادة جامعية", re.I)),
              ("diploma", re.compile(r"\bdiploma\b|دبلوم", re.I)), ("high_school", re.compile(r"high school|ثانوية", re.I))]


def score_education(profile: dict, desc: str) -> tuple[int, str]:
    w = WEIGHTS["education"]
    have = LEVEL_RANK.get(profile.get("degree_level") or "", 0)
    req = None
    for lvl, pat in DEGREE_REQ:
        if pat.search(desc or ""):
            req = lvl   # the lowest level mentioned wins (e.g. "bachelor's, master's preferred")
    if req is None:
        return 8 if have else 6, "no degree requirement stated"
    need = LEVEL_RANK[req]
    if have >= need:
        return w, f"{req.replace('_', ' ')} required; you have {profile.get('degree_level', '').replace('_', ' ')}"
    if have and need - have == 1:
        return 5, f"{req.replace('_', ' ')} required; you have {profile.get('degree_level', '').replace('_', ' ')}"
    return 2, f"{req.replace('_', ' ')} required"


SAUDI_ONLY = re.compile(r"saudi nationals? only|only saudi|for saudis? only|saudi national(?:ity)? (?:is )?required|must be (?:a )?saudi|saudization|"
                        r"للسعوديين فقط|سعودي الجنسية|سعوديي الجنسية|أن يكون سعودي|ان يكون سعودي|للمواطنين فقط", re.I)
GCC_ONLY = re.compile(r"(?:uae|emirati|qatari|kuwaiti|bahraini|omani) nationals? only|emiratisation|qatarization|omanisation|kuwaitization", re.I)
NO_SPONSOR = re.compile(r"(?:no|not|unable to|cannot|can't|won't|will not) (?:provide |offer )?(?:visa )?sponsor|sponsorship (?:is )?not (?:available|provided)|"
                        r"must have (?:a )?(?:valid )?(?:work permit|right to work|transferable iqama)|transferable iqama|إقامة قابلة للنقل|نقل كفالة", re.I)
LICENSE_REQ = re.compile(r"\bscfhs\b|saudi commission for health|هيئة التخصصات الصحية|\bsce\b|saudi council of engineers|هيئة المهندسين|"
                         r"\bsocpa\b|license required|valid (?:professional )?license|professional license|رخصة مزاولة|ترخيص مهني|\bdha\b|\bdoh\b|\bmoh license\b", re.I)


def eligibility(cand: Candidate, profile: dict, job: Job) -> tuple[str, list[str], str]:
    """-> (ok|unknown|fail, missing essentials, detail)"""
    text = f"{job.title}\n{job.description or ''}"
    auth = cand.work_authorization
    missing, notes, status = [], [], "ok"

    def worse(a, b):
        order = {"ok": 0, "unknown": 1, "fail": 2}
        return a if order[a] >= order[b] else b

    if SAUDI_ONLY.search(text):
        if auth == "citizen":
            notes.append("Saudi nationals only: you qualify")
        elif auth in ("gcc_national", "iqama_transferable", "needs_sponsorship"):
            status = worse("fail", status)
            notes.append("Saudi nationals only")
        else:
            status = worse("unknown", status)
            missing.append("work_authorization")
            notes.append("Saudi nationals only: nationality not confirmed")
    if GCC_ONLY.search(text):
        status = worse("unknown" if not auth else ("fail" if auth != "gcc_national" else "ok"), status)
        notes.append("local nationals only")
        if not auth:
            missing.append("work_authorization")
    if NO_SPONSOR.search(text):
        if auth == "needs_sponsorship":
            status = worse("fail", status)
            notes.append("no visa sponsorship")
        elif auth is None:
            status = worse("unknown", status)
            missing.append("work_authorization")
            notes.append("no sponsorship: work authorisation not confirmed")
    if LICENSE_REQ.search(text) and not (cand.licenses or profile.get("licenses")):
        if profile.get("families_license_declined"):
            status = worse("fail", status)
        else:
            status = worse("unknown", status)
            missing.append("professional_license")
        notes.append("professional license required")
    if not job.remote and job.country and auth is None and "work_authorization" not in missing:
        status = worse("unknown", status)
        missing.append("work_authorization")
        notes.append("work authorisation not confirmed")
    elif not job.remote and job.country and job.country != "sa" and auth in ("iqama_transferable", "needs_sponsorship"):
        status = worse("unknown", status)
        notes.append("job outside Saudi Arabia: visa needed")
    return status, sorted(set(missing)), "; ".join(notes) or ("remote" if job.remote else "no restriction found")


ELIG_POINTS = {"ok": 5, "unknown": 3, "fail": 0}


def score_job(cand: Candidate, profile: dict, job: Job, sim: float, method: str) -> dict:
    text = f"{job.title}\n{job.description or ''}"
    s_sk, d_sk, matched = score_skills(profile, text, sim, method)
    s_ex, d_ex = score_experience(float(profile.get("years_experience") or 0), job.title, job.description or "")
    s_ti, d_ti = score_title(profile, job.title)
    tag = {"lat": None, "lon": None, "country": job.country, "remote": job.remote}
    if job.city:
        from ..connectors.gcc import detect_city
        c = detect_city(job.city)
        if c:
            tag.update(lat=c["lat"], lon=c["lon"])
    s_lo, d_lo = location_score(tag, cand.lat, cand.lon, cand.location_country, cand.radius_km or 25)
    s_sa, d_sa = score_salary(job, cand.min_salary_sar)
    s_ed, d_ed = score_education(profile, job.description or "")
    el, missing, d_el = eligibility(cand, profile, job)
    s_el = ELIG_POINTS[el]
    breakdown = {
        "skills": {"score": s_sk, "max": 30, "detail": d_sk}, "experience": {"score": s_ex, "max": 20, "detail": d_ex},
        "title": {"score": s_ti, "max": 15, "detail": d_ti}, "location": {"score": s_lo, "max": 10, "detail": d_lo},
        "salary": {"score": s_sa, "max": 10, "detail": d_sa}, "education": {"score": s_ed, "max": 10, "detail": d_ed},
        "eligibility": {"score": s_el, "max": 5, "detail": f"{el}: {d_el}"},
    }
    total = sum(v["score"] for v in breakdown.values())
    reasons = []
    if s_ti >= 12:
        reasons.append("Title matches your experience")
    if s_sk >= 18:
        reasons.append("Strong skills overlap")
    if s_lo >= 8:
        reasons.append("Close to your location" if not job.remote else "Remote")
    if el == "fail":
        reasons.append("Not eligible: " + d_el)
    elif el == "unknown":
        reasons.append("Needs your confirmation: " + d_el)
    return {"score": int(total), "breakdown": breakdown, "eligibility": el, "missing": missing, "reasons": reasons,
            "matched_skills": matched, "method": method}


# ------------------------------------------------------------------ agent
def latest_resume(db: Session, candidate_id: str) -> Resume | None:
    return db.execute(select(Resume).where(Resume.candidate_id == candidate_id, Resume.kind == "original")
                      .order_by(Resume.created_at.desc())).scalars().first()


def candidate_jobs(db: Session, cand: Candidate, max_jobs: int = 2000) -> list[Job]:
    since = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=60)
    q = select(Job).where(Job.last_seen_at >= since).order_by(Job.discovered_at.desc()).limit(max_jobs)
    jobs = db.execute(q).scalars().all()
    blocked = {norm(x) for x in ((getattr(cand, "_blocked", None)) or [])}
    return [j for j in jobs if norm(j.company_name) not in blocked]


def relevant(result: dict) -> bool:
    """A job must fit the candidate's field (title or skills); location/seniority alone never make a match."""
    b = result["breakdown"]
    return b["title"]["score"] >= 8 or b["skills"]["score"] >= 12


def prefilter(profile: dict, jobs: list[Job], sims: list[float], keep_ids: set, top_n: int = 250) -> list[int]:
    """Cheap pass before full scoring: same field by title, or among the most similar texts."""
    cand_fams = set(profile.get("families") or []) - generic_families()
    titles = field_titles(profile)
    idx = set()
    for i, j in enumerate(jobs):
        if j.id in keep_ids:
            idx.add(i)
            continue
        jt = norm(j.title)
        if any(contains_term(jt, t) for t in titles):
            idx.add(i)
            continue
        if cand_fams and ({f for _, f in dictionary_titles(j.title)} & cand_fams):
            idx.add(i)
    ranked = sorted(range(len(jobs)), key=lambda i: -sims[i])[:top_n]
    idx.update(ranked)
    return sorted(idx)


def run(db: Session, cand: Candidate, pipeline_id: str | None = None, job_ids: list[str] | None = None) -> dict:
    with agent_run(db, "job_matching", cand.id, pipeline_id) as rec:
        resume = latest_resume(db, cand.id)
        if resume is None:
            rec.status, rec.stats = "skipped", {"reason": "no_cv"}
            return rec.stats
        profile = cand.profile or {}
        from ..models import Permission
        perm = db.get(Permission, cand.id)
        cand._blocked = perm.blocked_companies if perm else []
        jobs = [db.get(Job, i) for i in job_ids] if job_ids else candidate_jobs(db, cand)
        jobs = [j for j in jobs if j is not None]
        sims = embedding_similarities(db, resume, jobs, cand.id) if jobs else []
        method = "embeddings" if sims is not None else "tfidf"
        if sims is None:
            sims = tfidf_similarities(resume.text, [f"{j.title}\n{j.title}\n{j.description or ''}" for j in jobs])
        threshold = int(tunable(db, "match_threshold"))
        existing = {m.job_id: m for m in db.execute(select(JobMatch).where(JobMatch.candidate_id == cand.id)).scalars()}
        stats = {"jobs": len(jobs), "matched": 0, "qualified": 0, "method": method, "top_score": 0, "top_title": None}
        order = prefilter(profile, jobs, sims, set(existing)) if not job_ids else range(len(jobs))
        stats["scored"] = len(order)
        for i in order:
            job, sim = jobs[i], sims[i]
            res = score_job(cand, profile, job, sim, method)
            m = existing.get(job.id)
            fits = relevant(res)
            if m is None and not fits:
                continue
            qualified = res["score"] >= threshold and res["eligibility"] != "fail" and fits
            if m is None:
                m = JobMatch(candidate_id=cand.id, job_id=job.id, score=res["score"], stage="discovered", dismissed=False)
                db.add(m)
            m.score, m.breakdown = res["score"], {**res["breakdown"], "method": method, "matched_skills": res["matched_skills"]}
            m.eligibility, m.missing, m.reasons = res["eligibility"], res["missing"], res["reasons"]
            if m.stage in ("discovered", "qualified"):
                m.stage = "qualified" if qualified else "discovered"
            stats["matched"] += 1
            stats["qualified"] += 1 if qualified else 0
            if res["score"] > stats["top_score"]:
                stats["top_score"], stats["top_title"] = res["score"], f"{job.title} — {job.company_name}"
        db.flush()
        rec.stats = stats
        return stats


def match_one(db: Session, cand: Candidate, job: Job) -> JobMatch:
    """Synchronous single-job match (extension handoff for a new URL)."""
    run(db, cand, job_ids=[job.id])
    m = db.execute(select(JobMatch).where(JobMatch.candidate_id == cand.id, JobMatch.job_id == job.id)).scalar_one_or_none()
    if m is None:   # below relevance floor: still record it so the extension can prepare on demand
        resume = latest_resume(db, cand.id)
        sim = tfidf_similarities(resume.text if resume else "", [f"{job.title}\n{job.description or ''}"])[0]
        res = score_job(cand, cand.profile or {}, job, sim, "tfidf")
        m = JobMatch(candidate_id=cand.id, job_id=job.id, score=res["score"], breakdown={**res["breakdown"], "method": "tfidf"},
                     eligibility=res["eligibility"], missing=res["missing"], reasons=res["reasons"], stage="discovered")
        db.add(m)
        db.flush()
    return m


def job_lang(job: Job) -> str:
    return "ar" if has_arabic(f"{job.title} {(job.description or '')[:2000]}") else "en"
