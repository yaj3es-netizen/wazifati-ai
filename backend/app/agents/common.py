"""Shared helpers for agents: agent_runs logging, company/job upserts with dedupe."""
from __future__ import annotations

import hashlib
import re
from contextlib import contextmanager
from contextvars import ContextVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import AgentRun, Company, Job, now
from ..textutil import domain_of, norm

COMPANY_SUFFIX = re.compile(r"\b(co|company|ltd|llc|inc|corp|corporation|group|holding|holdings|plc|gmbh|sa|ksa|شركة|مجموعة|المحدودة|القابضة)\b\.?", re.I)


current_attempt: ContextVar[int] = ContextVar("current_attempt", default=1)


def company_key(name: str) -> str:
    return re.sub(r"\s+", " ", COMPANY_SUFFIX.sub(" ", norm(name))).strip() or norm(name)


@contextmanager
def agent_run(db: Session, agent: str, candidate_id: str | None = None, pipeline_id: str | None = None):
    run = AgentRun(agent=agent, candidate_id=candidate_id, pipeline_id=pipeline_id, status="running", attempt=current_attempt.get())
    db.add(run)
    db.flush()
    try:
        yield run
        if run.status == "running":
            run.status = "ok"
    except Exception as e:  # recorded, re-raised only by the orchestrator's policy
        run.status = "error"
        run.error = f"{type(e).__name__}: {e}"[:2000]
        raise
    finally:
        run.finished_at = now()
        db.flush()


def upsert_company(db: Session, name: str, *, website: str | None = None, source: str = "ats", **fields) -> Company:
    key = company_key(name)
    dom = domain_of(website) if website else None
    q = None
    if dom:
        q = db.execute(select(Company).where(Company.domain == dom)).scalars().first()
    if q is None:
        q = db.execute(select(Company).where(Company.name_key == key)).scalars().first()
    if q is None:
        q = Company(name=name.strip()[:255], name_key=key[:255], domain=dom, website=website, source=source)
        db.add(q)
    else:
        if dom and not q.domain:
            q.domain, q.website = dom, website
    for k, v in fields.items():
        if v not in (None, "") and getattr(q, k, None) in (None, ""):
            setattr(q, k, v)
    db.flush()
    return q


def job_dedupe_key(company: str, title: str, city: str | None, country: str | None, url: str | None = None) -> str:
    base = "|".join([company_key(company), norm(title), norm(city or ""), (country or "")])
    return hashlib.sha1(base.encode()).hexdigest()


def upsert_job(db: Session, j: dict, company: Company | None = None) -> tuple[Job, bool]:
    key = job_dedupe_key(j["company_name"], j["title"], j.get("city"), j.get("country"))
    job = db.execute(select(Job).where(Job.dedupe_key == key)).scalar_one_or_none()
    if job:
        job.last_seen_at = now()
        if j.get("description") and not job.description:
            job.description = j["description"]
        return job, False
    sal = j.get("salary") or {}
    job = Job(dedupe_key=key, company_id=company.id if company else None, company_name=j["company_name"][:255],
              title=j["title"][:300], location=(j.get("location") or "")[:300], city=j.get("city"), country=j.get("country"),
              remote=bool(j.get("remote")), url=j["url"][:1000], apply_url=(j.get("apply_url") or j["url"])[:1000],
              source=j["source"], source_url=(j.get("source_url") or j["url"])[:1000], description=j.get("description"),
              salary_min=sal.get("min") if isinstance(sal, dict) else None, salary_max=sal.get("max") if isinstance(sal, dict) else None,
              salary_currency=sal.get("currency") if isinstance(sal, dict) else None, deadline=j.get("deadline"),
              posted_at=str(j.get("posted_at"))[:40] if j.get("posted_at") else None,
              recruiter_public=j.get("recruiter_public") or {}, apply_mode=j.get("apply_mode", "extension"))
    db.add(job)
    db.flush()
    return job, True
