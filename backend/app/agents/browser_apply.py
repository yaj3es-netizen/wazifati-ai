"""browser_apply agent (server side of the Chrome extension).

The extension does the in-page work (Playwright-like filling inside the user's own browser session); this module
gives it everything it needs for the tab it is on: the prepared application, profile fields, screening answers and
the CV file, and records what happened (submitted / paused on CAPTCHA, OTP, declarations, missing info).
Portals whose terms forbid automation are answered with `blocked_site` so the extension never touches them."""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..connectors import ats
from ..connectors.gcc import BLOCKED_AUTOMATION_HOSTS
from ..models import Application, Candidate, Job, JobMatch, Resume
from ..textutil import domain_of
from . import application_tracker as tracker
from . import application_writer, job_matching
from .common import upsert_company, upsert_job

JOB_REF = {
    "greenhouse": re.compile(r"(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io/([A-Za-z0-9_-]+)/jobs/(\d+)"),
    "lever": re.compile(r"jobs\.(?:eu\.)?lever\.co/([A-Za-z0-9_.-]+)/([0-9a-f-]{36})"),
    "ashby": re.compile(r"jobs\.ashbyhq\.com/([A-Za-z0-9_.%-]+)/([0-9a-f-]{36})"),
    "smartrecruiters": re.compile(r"jobs\.smartrecruiters\.com/([A-Za-z0-9_-]+)/(\d{6,})"),
    "workable": re.compile(r"apply\.workable\.com/([A-Za-z0-9_-]+)/j/([A-Z0-9]{6,})", re.I),
    "workday": re.compile(r"([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com/(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_-]+)(/job/.+?_[A-Za-z0-9-]+)(?:/apply.*)?$"),
}
PAUSE_REASONS = {"captcha", "otp", "declaration", "missing_info", "login_required", "unsupported_form"}


def blocked(url: str) -> bool:
    d = domain_of(url) or ""
    return any(d == h or d.endswith("." + h) for h in BLOCKED_AUTOMATION_HOSTS)


def normalize_url(url: str) -> str:
    p = urlparse(url.strip())
    path = re.sub(r"/(apply|application)/?$", "", p.path).rstrip("/")
    return f"{p.scheme}://{p.netloc.lower()}{path}"


def job_ref(url: str) -> tuple[str, str, str] | None:
    for prov, pat in JOB_REF.items():
        m = pat.search(url)
        if m:
            if prov == "workday":
                return prov, f"{m.group(1)}|{m.group(2)}|{m.group(3)}", m.group(4)
            return prov, m.group(1), m.group(2)
    gh = parse_qs(urlparse(url).query).get("gh_jid")
    if gh:
        return "greenhouse", "", gh[0]
    return None


def find_job(db: Session, url: str) -> Job | None:
    n = normalize_url(url)
    for col in (Job.url, Job.apply_url):
        j = db.execute(select(Job).where(col.in_([url, n, n + "/", n + "/apply"]))).scalars().first()
        if j:
            return j
    ref = job_ref(url)
    if ref:
        prov, _, rid = ref
        j = db.execute(select(Job).where(Job.source == prov, Job.url.contains(rid))).scalars().first()
        if j:
            return j
        j = db.execute(select(Job).where(Job.url.contains(rid))).scalars().first()
        if j:
            return j
    host = urlparse(n).netloc
    path = urlparse(n).path
    if host and len(path) > 8:
        return db.execute(select(Job).where(Job.url.contains(host + path))).scalars().first()
    return None


def fetch_unknown(db: Session, url: str) -> Job | None:
    """The user is on a supported ATS posting we have not seen: read it from the public board API."""
    ref = job_ref(url)
    if not ref or not ref[1]:
        return None
    prov, token, rid = ref
    for j in ats.fetch_board(prov, token):
        if (j.get("raw_id") and str(j["raw_id"]) == rid) or rid in (j.get("url") or "") or rid in (j.get("apply_url") or ""):
            comp = upsert_company(db, j["company_name"], source="ats", ats_provider=prov, ats_token=token, city=j.get("city"),
                                  country=j.get("country"))
            job, _ = upsert_job(db, j, comp)
            return job
    return None


LINK_RE = {"linkedin": re.compile(r"(?:https?://)?(?:[a-z]{2,3}\.)?linkedin\.com/in/[A-Za-z0-9_%-]+/?", re.I),
           "github": re.compile(r"(?:https?://)?github\.com/[A-Za-z0-9_-]+/?", re.I),
           "portfolio": re.compile(r"https?://(?!(?:[a-z]{2,3}\.)?linkedin|github)[A-Za-z0-9.-]+\.[a-z]{2,}(?:/[^\s]*)?", re.I)}


def profile_fields(db: Session, cand: Candidate) -> dict:
    ledger = application_writer.load_ledger(db, cand)
    prof = cand.profile or {}
    name = ledger.name.strip()
    parts = name.split()
    phone = (ledger.first("phone").value if ledger.first("phone") else "") or ""
    resume = job_matching.latest_resume(db, cand.id)
    text = resume.text if resume else ""
    links = {}
    for k, pat in LINK_RE.items():
        m = pat.search(text)
        links[k] = (m.group(0) if m.group(0).startswith("http") else "https://" + m.group(0)) if m else None
    uni = next((l for l in prof.get("education") or [] if re.search(r"university|college|institute|جامعة|كلية|معهد", l, re.I)), None)
    return {"first_name": parts[0] if parts else "", "last_name": " ".join(parts[1:]) if len(parts) > 1 else "", "full_name": name,
            "email": ledger.first("email").value if ledger.first("email") else (cand.email or ""), "phone": phone,
            "phone_local": ("0" + phone[4:]) if phone.startswith("+966") else phone,
            "city": cand.location_city or prof.get("city") or "", "country": cand.location_country or "",
            "nationality": cand.nationality or "", "linkedin": links["linkedin"], "github": links["github"], "portfolio": links["portfolio"],
            "years_experience": ledger.years, "degree": prof.get("degree") or "", "university": uni,
            "graduation_year": prof.get("graduation_year") or "", "current_title": (ledger.values("title") or [""])[0],
            "current_employer": (ledger.values("employer") or [""])[0], "work_authorization": cand.work_authorization,
            "min_salary_sar": cand.min_salary_sar}


def prepared_for_url(db: Session, cand: Candidate, url: str) -> dict:
    from ..api.serializers import application_out, job_out
    if blocked(url):
        return {"status": "blocked_site", "blocked_reason": "This site does not allow automated applications. Apply manually.",
                "job": None, "application": None, "profile_fields": None, "resume": None}
    job = find_job(db, url) or fetch_unknown(db, url)
    fields = profile_fields(db, cand)
    resume = db.execute(select(Resume).where(Resume.candidate_id == cand.id).order_by(Resume.created_at.desc())).scalars().first()
    res = ({"filename": resume.filename, "mime": resume.mime, "download_url": f"/api/extension/resume/{resume.id}"}
           if resume and resume.file_enc else None)
    if job is None:
        return {"status": "not_found", "blocked_reason": None, "job": None, "application": None, "profile_fields": fields, "resume": res}
    app = db.execute(select(Application).where(Application.candidate_id == cand.id, Application.job_id == job.id)).scalar_one_or_none()
    if app is None or app.status in ("needs_info", "paused") and app.pause_reason and app.pause_reason.startswith("missing_info"):
        m = db.execute(select(JobMatch).where(JobMatch.candidate_id == cand.id, JobMatch.job_id == job.id)).scalar_one_or_none()
        if m is None:
            m = job_matching.match_one(db, cand, job)
        app = application_writer.prepare(db, cand, job, m)
    st = ("already_submitted" if app.status in tracker.FINAL_OR_SENT else
          "needs_info" if app.status in ("needs_info", "paused") else "ready")
    return {"status": st, "blocked_reason": None, "job": job_out(job), "application": application_out(db, app, job),
            "profile_fields": fields, "resume": res}


def answer_fields(db: Session, cand: Candidate, url: str, questions: list[dict]) -> list[dict]:
    job = find_job(db, url) if url else None
    lang = job_matching.job_lang(job) if job else (cand.ui_lang or "en")
    ledger = application_writer.load_ledger(db, cand)
    out = []
    for q in questions[:100]:
        label = str((q or {}).get("label") or "")[:500]
        opts = [str(o)[:200] for o in (q.get("options") or [])][:50] if isinstance(q, dict) else None
        a = application_writer.answer_question(ledger, label, opts, "ar" if re.search(r"[\u0600-\u06FF]", label) else lang, job)
        out.append({"label": label, "answer": a["answer"], "needs_user": a["needs_user"], "fact_ids": a["fact_ids"]})
    return out


def apply_event(db: Session, cand: Candidate, ev: dict) -> dict:
    t = ev.get("type")
    app = None
    if ev.get("application_id"):
        app = db.get(Application, str(ev["application_id"]))
        if app is not None and app.candidate_id != cand.id:
            app = None
    if app is None and ev.get("url"):
        job = find_job(db, str(ev["url"]))
        if job is not None:
            app = db.execute(select(Application).where(Application.candidate_id == cand.id, Application.job_id == job.id)).scalar_one_or_none()
            if app is None and t == "submitted":
                m = job_matching.match_one(db, cand, job)
                app = application_writer.prepare(db, cand, job, m)
    if app is None:
        return {"status": "ignored", "application_status": None}
    if t == "submitted":
        fields = ev.get("fields") if isinstance(ev.get("fields"), dict) else {}
        _, created = tracker.record_submission(db, app, "extension", extra={"form_fields": {str(k)[:200]: str(v)[:2000] for k, v in list(fields.items())[:200]},
                                                                           "page_url": ev.get("url")},
                                               confirmation=(str(ev.get("confirmation"))[:4000] if ev.get("confirmation") else None))
        return {"status": "ok" if created else "duplicate", "application_status": app.status}
    if t == "paused":
        reason = str(ev.get("reason") or "unsupported_form")
        tracker.pause(db, app, reason if reason in PAUSE_REASONS else "unsupported_form")
        return {"status": "ok", "application_status": app.status}
    if t in ("opened", "filled"):
        ev_list = list(app.events or [])
        ev_list.append({"kind": t, "at": ev.get("at") or None, "detail": ev.get("url")})
        app.events = ev_list[-100:]
        return {"status": "ok", "application_status": app.status}
    return {"status": "ignored", "application_status": app.status}
