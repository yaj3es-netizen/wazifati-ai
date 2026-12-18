"""Pipeline orchestrator (master agent).

One pipeline = the ordered steps below for one candidate. Each step:
  * runs in its own DB transaction, so a failure never rolls back earlier steps' results;
  * is recorded in `agent_runs` (one row per attempt, with stats or the error);
  * is retried up to STEP_MAX_ATTEMPTS times with exponential backoff, then the pipeline continues as `partial`.
Only one pipeline per candidate runs at a time. A crashed worker's pipeline is re-queued by the scheduler
(stale heartbeat), and all steps are idempotent (upserts, dedupe keys, unique constraints).
Per-application pauses (CAPTCHA, OTP, declarations, missing eligibility) never stop the pipeline.
"""
from __future__ import annotations

import logging
import time

from sqlalchemy import select

from ..config import get_settings
from ..db import session_scope
from ..models import AgentRun, Candidate, Consent, Permission, Pipeline, now
from ..quotas import feature_on, log_activity
from .common import current_attempt

log = logging.getLogger("wazifati.pipeline")

STEPS = ["location_intelligence", "company_research", "job_discovery", "google_search", "job_matching",
         "recruiter_finder", "application_writer", "gmail_agent", "whatsapp_agent"]
FEATURE = {"location_intelligence": "location_intelligence", "company_research": "company_research", "job_discovery": "discovery",
           "google_search": "google_search", "job_matching": None, "recruiter_finder": "recruiter_finder",
           "application_writer": "application_writer", "gmail_agent": "gmail_send", "whatsapp_agent": "whatsapp"}


def _consent_withdrawn(db, cand_id: str, purpose: str) -> bool:
    row = db.execute(select(Consent).where(Consent.candidate_id == cand_id, Consent.purpose == purpose)
                     .order_by(Consent.created_at.desc())).scalars().first()
    return bool(row and not row.granted)


def _execute(name: str, db, cand: Candidate, pipeline_id: str, ctx: dict) -> dict:
    from . import (application_writer, company_research, gmail_agent, google_search, job_discovery, job_matching,
                   location_intelligence, recruiter_finder, whatsapp_agent)
    perm = db.get(Permission, cand.id)
    profile = cand.profile or {}
    if name == "location_intelligence":
        if _consent_withdrawn(db, cand.id, "location"):
            return {"skipped": "consent"}
        return location_intelligence.run(db, cand, profile, pipeline_id)
    if name == "company_research":
        return company_research.run(db, cand, pipeline_id)
    if name == "job_discovery":
        if perm and not perm.discovery:
            return {"skipped": "permission"}
        return job_discovery.run(db, cand.id, cand.location_country, pipeline_id)
    if name == "google_search":
        return google_search.run(db, cand, profile, pipeline_id)
    if name == "job_matching":
        r = job_matching.run(db, cand, pipeline_id)
        ctx["match"] = r
        if r.get("qualified"):
            log_activity(db, cand.id, "jobs_matched", qualified=r["qualified"], top_score=r.get("top_score"), top_title=r.get("top_title"))
        return r
    if name == "recruiter_finder":
        if (perm and not perm.contact_research) or _consent_withdrawn(db, cand.id, "contact_research"):
            return {"skipped": "permission"}
        return recruiter_finder.run(db, cand, pipeline_id, use_providers=feature_on(db, "hunter") or feature_on(db, "apollo"))
    if name == "application_writer":
        return application_writer.run(db, cand, pipeline_id)
    if name == "gmail_agent":
        if _consent_withdrawn(db, cand.id, "gmail_send"):
            return {"skipped": "consent"}
        return gmail_agent.run(db, cand, pipeline_id)
    if name == "whatsapp_agent":
        if _consent_withdrawn(db, cand.id, "whatsapp"):
            return {"skipped": "consent"}
        return whatsapp_agent.run(db, cand, pipeline_id, ctx.get("match"))
    raise ValueError(name)


ACTIVITY = {
    "location_intelligence": lambda s: ("employers_found", {"added": s.get("added", 0), "source": s.get("source")}) if s.get("found") else None,
    "company_research": lambda s: ("companies_researched", {"companies": s.get("companies", 0), "careers_pages": s.get("careers_pages", 0)}) if s.get("companies") else None,
    "job_discovery": lambda s: ("jobs_discovered", {"new": s.get("new", 0), "gcc": s.get("gcc", 0)}) if s.get("gcc") is not None else None,
    "google_search": lambda s: ("search_results", {"queries": s.get("queries", 0), "jobs": s.get("jobs", 0)}) if s.get("queries") else None,
    "recruiter_finder": lambda s: ("contacts_found", {"verified": s.get("verified", 0)}) if s.get("verified") else None,
}


def run_step(name: str, pipeline_id: str, candidate_id: str, ctx: dict) -> tuple[str, dict | None]:
    s = get_settings()
    attempts = max(1, s.step_max_attempts)
    for attempt in range(1, attempts + 1):
        token = current_attempt.set(attempt)
        try:
            with session_scope() as db:
                cand = db.get(Candidate, candidate_id)
                if cand is None:
                    return "error", {"error": "candidate_deleted"}
                p = db.get(Pipeline, pipeline_id)
                p.heartbeat_at = now()
                feat = FEATURE.get(name)
                if feat and not feature_on(db, feat):
                    db.add(AgentRun(agent=name, candidate_id=candidate_id, pipeline_id=pipeline_id, status="skipped",
                                    stats={"reason": "disabled_by_operator"}, finished_at=now(), attempt=attempt))
                    return "skipped", None
                stats = _execute(name, db, cand, pipeline_id, ctx)
                if isinstance(stats, dict) and stats.get("skipped"):
                    db.add(AgentRun(agent=name, candidate_id=candidate_id, pipeline_id=pipeline_id, status="skipped",
                                    stats=stats, finished_at=now(), attempt=attempt))
                act = ACTIVITY.get(name)
                if act and isinstance(stats, dict):
                    a = act(stats)
                    if a:
                        log_activity(db, candidate_id, a[0], **a[1])
            return "ok", stats
        except Exception as e:  # noqa: BLE001 - every failure is recorded and retried
            log.warning("step failed", extra={"agent": name, "pipeline_id": pipeline_id, "attempt": attempt, "error": repr(e)[:300]})
            with session_scope() as db:
                db.add(AgentRun(agent=name, candidate_id=candidate_id, pipeline_id=pipeline_id, status="error",
                                error=f"{type(e).__name__}: {e}"[:2000], finished_at=now(), attempt=attempt))
            if attempt < attempts:
                time.sleep(s.retry_backoff_seconds * (2 ** (attempt - 1)))
        finally:
            current_attempt.reset(token)
    return "error", None


def run_pipeline(pipeline_id: str) -> str:
    with session_scope() as db:
        p = db.get(Pipeline, pipeline_id)
        if p is None or p.status in ("ok", "partial", "error"):
            return p.status if p else "missing"
        cand = db.get(Candidate, p.candidate_id)
        if cand is None:
            p.status = "error"
            return "error"
        p.status, p.started_at, p.heartbeat_at = "running", now(), now()
        if cand.search_status != "paused":
            cand.search_status = "running"
        candidate_id = p.candidate_id
    log.info("pipeline start", extra={"pipeline_id": pipeline_id, "candidate_id": candidate_id})
    ctx: dict = {}
    failed = []
    for name in STEPS:
        with session_scope() as db:
            if db.get(Candidate, candidate_id) is None:
                return "error"
            paused = db.get(Candidate, candidate_id).search_status == "paused"
        if paused and name in ("gmail_agent", "whatsapp_agent", "application_writer"):
            continue
        st, _ = run_step(name, pipeline_id, candidate_id, ctx)
        if st == "error":
            failed.append(name)
            with session_scope() as db:
                log_activity(db, candidate_id, "step_failed", agent=name)
    final = "ok" if not failed else ("error" if len(failed) == len(STEPS) else "partial")
    with session_scope() as db:
        p = db.get(Pipeline, pipeline_id)
        cand = db.get(Candidate, candidate_id)
        if p is None or cand is None:
            return final
        p.status, p.finished_at, p.error = final, now(), (", ".join(failed) or None)
        cand.last_run_at = now()
        if cand.search_status == "running":
            cand.search_status = "active"
        log_activity(db, candidate_id, "search_finished", status=final)
    log.info("pipeline done", extra={"pipeline_id": pipeline_id, "status": final, "failed": failed})
    return final


def start(db, cand: Candidate, trigger: str = "user") -> tuple[Pipeline, bool]:
    """Create (or return the active) pipeline. -> (pipeline, created)."""
    if db.bind.dialect.name == "postgresql":
        db.execute(select(Candidate.id).where(Candidate.id == cand.id).with_for_update())
    active = db.execute(select(Pipeline).where(Pipeline.candidate_id == cand.id, Pipeline.status.in_(["queued", "running"]))
                        .order_by(Pipeline.created_at.desc())).scalars().first()
    if active:
        return active, False
    p = Pipeline(candidate_id=cand.id, status="queued", trigger=trigger)
    db.add(p)
    if cand.search_status in ("idle", "active", None):
        cand.search_status = "running"
    if cand.search_started_at is None:
        cand.search_started_at = now()
    db.flush()
    log_activity(db, cand.id, "search_started", pipeline_id=p.id)
    return p, True


def recover_stale() -> int:
    """Re-queue pipelines whose worker died (no heartbeat). Called by the scheduler."""
    import datetime as dt
    from ..jobqueue import enqueue_pipeline
    cutoff = now() - dt.timedelta(minutes=get_settings().stale_pipeline_minutes)
    ids = []
    with session_scope() as db:
        for p in db.execute(select(Pipeline).where(Pipeline.status.in_(["running", "queued"]))).scalars():
            hb = p.heartbeat_at or p.created_at
            if hb.tzinfo is None:
                hb = hb.replace(tzinfo=dt.timezone.utc)
            if hb < cutoff:
                p.status, p.heartbeat_at = "queued", now()
                ids.append(p.id)
    for i in ids:
        enqueue_pipeline(i)
    return len(ids)
