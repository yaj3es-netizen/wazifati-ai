"""Search pipeline control + dashboard + jobs/employers."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..agents import application_writer, location_intelligence, orchestrator
from ..agents.gmail_agent import daily_cap
from ..connectors.gcc import portal_links
from ..db import get_db
from ..jobqueue import enqueue_pipeline
from ..models import (Activity, AgentRun, Application, CandidateCompany, Company, Contact, Job, JobMatch, Outreach, Pipeline)
from ..quotas import log_activity, try_consume, used
from .deps import ApiError, Idempotency, current_user, page
from .serializers import application_out, company_out, contact_out, iso, job_out, match_out, onboarding_state

router = APIRouter(tags=["search"])


def _pipeline_out(db: Session, p: Pipeline | None) -> dict | None:
    if p is None:
        return None
    runs = db.execute(select(AgentRun).where(AgentRun.pipeline_id == p.id).order_by(AgentRun.started_at, AgentRun.id)).scalars().all()
    steps: dict[str, dict] = {}
    for r in runs:
        steps[r.agent] = {"agent": r.agent, "status": r.status, "attempts": max(r.attempt or 1, steps.get(r.agent, {}).get("attempts", 0)),
                          "stats": r.stats or {}, "error": r.error, "started_at": iso(r.started_at), "finished_at": iso(r.finished_at)}
    order = {n: i for i, n in enumerate(orchestrator.STEPS)}
    return {"id": p.id, "status": p.status, "trigger": p.trigger, "started_at": iso(p.started_at), "finished_at": iso(p.finished_at),
            "steps": sorted(steps.values(), key=lambda x: order.get(x["agent"], 99))}


@router.post("/search/start", status_code=202)
def start(request: Request, background: BackgroundTasks, me=Depends(current_user), db: Session = Depends(get_db)):
    idem = Idempotency(request, db, me.id, "search_start")
    if idem.cached:
        return JSONResponse(idem.cached, status_code=202)
    ob = onboarding_state(db, me)
    if not ob["can_start"]:
        raise ApiError(409, "onboarding_incomplete", "Upload a CV and choose a location first", has_cv=ob["has_cv"], has_location=ob["has_location"])
    active = db.execute(select(Pipeline).where(Pipeline.candidate_id == me.id, Pipeline.status.in_(["queued", "running"]))).scalars().first()
    if active is None and not try_consume(db, me.id, "pipeline_runs"):
        log_activity(db, me.id, "quota_reached", metric="pipeline_runs")
        db.commit()
        raise ApiError(429, "quota_exceeded", "Daily search limit reached; the search continues automatically tomorrow")
    if me.search_status == "paused":
        me.search_status = "active"
    p, created = orchestrator.start(db, me, trigger="user")
    resp = idem.store({"pipeline_id": p.id, "status": p.status, "search_status": me.search_status}, 202)
    db.commit()
    if created:
        enqueue_pipeline(p.id, background)
    return JSONResponse(resp, status_code=202)


@router.post("/search/pause")
def pause(me=Depends(current_user), db: Session = Depends(get_db)):
    me.search_status = "paused"
    log_activity(db, me.id, "search_paused", by="user")
    db.commit()
    return {"search_status": "paused"}


@router.post("/search/resume")
def resume(me=Depends(current_user), db: Session = Depends(get_db)):
    if me.search_status in ("paused", "idle"):
        me.search_status = "active"
    db.commit()
    return {"search_status": me.search_status}


@router.get("/search/status")
def status(me=Depends(current_user), db: Session = Depends(get_db)):
    p = db.execute(select(Pipeline).where(Pipeline.candidate_id == me.id).order_by(Pipeline.created_at.desc())).scalars().first()
    return {"search_status": me.search_status, "last_run_at": iso(me.last_run_at), "pipeline": _pipeline_out(db, p)}


# ------------------------------------------------------------------ dashboard
def _count(db, model, *where):
    return db.execute(select(func.count()).select_from(model).where(*where)).scalar() or 0


@router.get("/dashboard/stats")
def stats(me=Depends(current_user), db: Session = Depends(get_db)):
    mine = JobMatch.candidate_id == me.id
    contacts = db.execute(select(func.count(func.distinct(Contact.id))).select_from(Contact)
                          .join(Job, Job.company_id == Contact.company_id).join(JobMatch, JobMatch.job_id == Job.id)
                          .where(mine, Contact.verified.is_(True))).scalar() or 0
    near_contacts = db.execute(select(func.count(func.distinct(Contact.id))).select_from(Contact)
                               .join(CandidateCompany, CandidateCompany.company_id == Contact.company_id)
                               .where(CandidateCompany.candidate_id == me.id, Contact.verified.is_(True))).scalar() or 0
    return {"jobs_discovered": _count(db, JobMatch, mine, JobMatch.dismissed.is_(False)),
            "jobs_qualified": _count(db, JobMatch, mine, JobMatch.stage.in_(["qualified", "prepared", "submitted", "interview"])),
            "applications_prepared": _count(db, Application, Application.candidate_id == me.id, Application.status.in_(["prepared", "approved"])),
            "applications_submitted": _count(db, Application, Application.candidate_id == me.id,
                                             Application.status.in_(["submitted", "interview", "rejected", "offer"])),
            "interviews": _count(db, Application, Application.candidate_id == me.id, Application.status.in_(["interview", "offer"])),
            "verified_contacts": max(contacts, near_contacts),
            "employers_nearby": _count(db, CandidateCompany, CandidateCompany.candidate_id == me.id),
            "pending_approvals": _count(db, Outreach, Outreach.candidate_id == me.id, Outreach.channel == "gmail", Outreach.status == "pending_approval"),
            "emails_sent_today": used(db, me.id, "emails"), "email_daily_cap": daily_cap(db, me.id)}


@router.get("/dashboard/pipeline")
def pipeline(me=Depends(current_user), db: Session = Depends(get_db)):
    mine = JobMatch.candidate_id == me.id
    disc = _count(db, JobMatch, mine, JobMatch.dismissed.is_(False))
    qual = _count(db, JobMatch, mine, JobMatch.stage.in_(["qualified", "prepared", "submitted", "interview"]))
    app = lambda st: _count(db, Application, Application.candidate_id == me.id, Application.status.in_(st))
    return {"stages": [{"key": "discovered", "count": disc}, {"key": "qualified", "count": qual},
                       {"key": "prepared", "count": app(["prepared", "approved", "needs_info", "paused"])},
                       {"key": "submitted", "count": app(["submitted", "interview", "rejected", "offer"])},
                       {"key": "interview", "count": app(["interview", "offer"])}],
            "paused": app(["paused"]), "needs_info": app(["needs_info"])}


@router.get("/dashboard/activity")
def activity(limit: int = 30, before_id: int | None = None, me=Depends(current_user), db: Session = Depends(get_db)):
    lim, _ = page(limit, 0)
    q = select(Activity).where(Activity.candidate_id == me.id)
    if before_id:
        q = q.where(Activity.id < before_id)
    rows = db.execute(q.order_by(Activity.id.desc()).limit(lim)).scalars().all()
    return {"items": [{"id": a.id, "kind": a.kind, "params": a.params or {}, "created_at": iso(a.created_at)} for a in rows]}


# ------------------------------------------------------------------ jobs
@router.get("/jobs")
def jobs(stage: str | None = None, min_score: int | None = None, q: str | None = None, remote: bool | None = None,
         sort: str = "score", limit: int = 50, offset: int = 0, me=Depends(current_user), db: Session = Depends(get_db)):
    lim, off = page(limit, offset)
    w = [JobMatch.candidate_id == me.id, JobMatch.dismissed.is_(False)]
    if stage:
        w.append(JobMatch.stage.in_(stage.split(",")))
    if min_score is not None:
        w.append(JobMatch.score >= min_score)
    if remote is not None:
        w.append(Job.remote.is_(remote))
    if q:
        like = f"%{q.strip()[:80]}%"
        w.append(or_(Job.title.ilike(like), Job.company_name.ilike(like), Job.location.ilike(like)))
    base = select(JobMatch, Job).join(Job, Job.id == JobMatch.job_id).where(*w)
    total = db.execute(select(func.count()).select_from(base.subquery())).scalar() or 0
    order = (Job.discovered_at.desc(),) if sort == "recent" else (JobMatch.score.desc(), Job.discovered_at.desc())
    rows = db.execute(base.order_by(*order).limit(lim).offset(off)).all()
    return {"total": total, "items": [{"job": job_out(j), "match": match_out(m)} for m, j in rows]}


@router.get("/jobs/portal-links")
def links(me=Depends(current_user)):
    prof = me.profile or {}
    titles = [t for t in prof.get("titles") or [] if t] or ["jobs"]
    from ..connectors.gcc import detect_city
    c = detect_city(me.location_city or me.location_label or "") or {"en": me.location_city or "Riyadh", "ar": ""}
    kw = next((t for t in titles if not any("\u0600" <= ch <= "\u06ff" for ch in t)), titles[0])
    return {"links": portal_links(kw, c["en"], c.get("ar", ""), me.location_country or "sa")}


def _my_job(db: Session, me, job_id: str) -> tuple[Job, JobMatch | None]:
    j = db.get(Job, job_id)
    if j is None:
        raise ApiError(404, "not_found")
    m = db.execute(select(JobMatch).where(JobMatch.candidate_id == me.id, JobMatch.job_id == job_id)).scalar_one_or_none()
    return j, m


@router.get("/jobs/{job_id}")
def job_detail(job_id: str, me=Depends(current_user), db: Session = Depends(get_db)):
    j, m = _my_job(db, me, job_id)
    comp = db.get(Company, j.company_id) if j.company_id else None
    contacts = db.execute(select(Contact).where(Contact.company_id == j.company_id).order_by(Contact.verified.desc(), Contact.confidence.desc())
                          ).scalars().all() if j.company_id else []
    a = db.execute(select(Application).where(Application.candidate_id == me.id, Application.job_id == j.id)).scalar_one_or_none()
    return {"job": job_out(j, full=True), "match": match_out(m), "company": company_out(comp),
            "contacts": [contact_out(db, c) for c in contacts[:10]], "application": application_out(db, a, j) if a else None}


@router.post("/jobs/{job_id}/dismiss")
def dismiss(job_id: str, me=Depends(current_user), db: Session = Depends(get_db)):
    j, m = _my_job(db, me, job_id)
    if m is None:
        raise ApiError(404, "not_found")
    m.dismissed = True
    db.commit()
    return {"ok": True}


@router.post("/jobs/{job_id}/prepare")
def prepare(job_id: str, body: dict | None = None, me=Depends(current_user), db: Session = Depends(get_db)):
    from ..agents import job_matching
    j, m = _my_job(db, me, job_id)
    if j.apply_mode == "external_only":
        raise ApiError(409, "external_only", "This portal does not allow automated applications; open it and apply there")
    if m is None:
        m = job_matching.match_one(db, me, j)
    lang = (body or {}).get("lang") if isinstance(body, dict) else None
    a = application_writer.prepare(db, me, j, m, lang=lang if lang in ("ar", "en") else None)
    db.commit()
    return {"application": application_out(db, a, j)}


@router.get("/employers")
def employers(limit: int = 100, me=Depends(current_user), db: Session = Depends(get_db)):
    lim, _ = page(limit, 0)
    rows = location_intelligence.employers_for(db, me.id, lim)
    return {"items": [{"id": c.id, "name": c.name, "website": c.website, "careers_url": c.careers_url, "ats_provider": c.ats_provider,
                       "category": c.category, "phone": c.phone, "distance_km": round(d, 1) if d is not None else None, "source": c.source,
                       "source_ref": c.source_ref, "researched_at": iso(c.researched_at)} for c, d in rows]}


@router.post("/employers/import")
def import_employers(body: dict | None = None, me=Depends(current_user), db: Session = Depends(get_db)):
    if me.lat is None:
        raise ApiError(409, "onboarding_incomplete", "Choose a location first")
    if isinstance(body, dict) and body.get("radius_km"):
        me.radius_km = max(1, min(int(body["radius_km"]), 200))
    r = location_intelligence.run(db, me, me.profile or {})
    if r.get("found"):
        log_activity(db, me.id, "employers_found", added=r.get("added", 0), source=r.get("source"))
    db.commit()
    return {k: r.get(k) for k in ("source", "found", "added", "with_website")}
