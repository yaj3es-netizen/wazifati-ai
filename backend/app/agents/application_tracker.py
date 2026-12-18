"""application_tracker agent: status history, immutable submission records, duplicate protection.

* `record_submission` inserts one row in `submissions` (insert-only; an ORM update raises) with the exact payload
  that left the system and its SHA-256. A second submission for the same candidate+job, or for another job with
  the same apply URL, is refused as a duplicate.
* `set_status` appends to `applications.events`; submitted snapshots are never modified.
"""
from __future__ import annotations

import hashlib
import json

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Application, ApplicationAnswer, Document, Interview, Job, JobMatch, Submission, now
from ..quotas import log_activity

FINAL_OR_SENT = {"submitted", "interview", "rejected", "offer", "withdrawn"}
ALLOWED_MANUAL = {"interview", "rejected", "offer", "withdrawn"}


def set_status(db: Session, app: Application, status: str, detail: str | None = None) -> None:
    if app.status == status and app.events:
        return
    ev = list(app.events or [])
    ev.append({"kind": status, "at": now().isoformat(), "detail": detail})
    app.events = ev
    app.status = status


def snapshot_of(db: Session, app: Application, extra: dict | None = None) -> dict:
    job = db.get(Job, app.job_id)
    letter = db.execute(select(Document).where(Document.application_id == app.id, Document.kind == "cover_letter")
                        .order_by(Document.created_at.desc())).scalars().first()
    answers = db.execute(select(ApplicationAnswer).where(ApplicationAnswer.application_id == app.id)).scalars().all()
    snap = {"job": {"id": job.id, "title": job.title, "company": job.company_name, "url": job.url, "apply_url": job.apply_url},
            "cover_letter": {"id": letter.id, "content": letter.content, "lang": letter.lang} if letter else None,
            "answers": [{"question": a.question, "answer": a.answer} for a in answers if a.answer],
            "route": app.route, "lang": app.lang}
    if extra:
        snap.update(extra)
    return snap


def find_duplicate(db: Session, candidate_id: str, job: Job) -> Submission | None:
    s = db.execute(select(Submission).where(Submission.candidate_id == candidate_id, Submission.job_id == job.id)).scalar_one_or_none()
    if s:
        return s
    if job.apply_url:
        same = db.execute(select(Submission).join(Job, Job.id == Submission.job_id)
                          .where(Submission.candidate_id == candidate_id, Job.apply_url == job.apply_url)).scalars().first()
        if same:
            return same
    return None


def record_submission(db: Session, app: Application, route: str, extra: dict | None = None,
                      confirmation: str | None = None) -> tuple[Submission, bool]:
    """-> (submission, created). Idempotent: an existing submission for the job is returned with created=False."""
    job = db.get(Job, app.job_id)
    dup = find_duplicate(db, app.candidate_id, job)
    if dup:
        return dup, False
    snap = snapshot_of(db, app, extra)
    raw = json.dumps(snap, sort_keys=True, ensure_ascii=False).encode()
    sub = Submission(application_id=app.id, candidate_id=app.candidate_id, job_id=app.job_id, route=route, snapshot=snap,
                     sha256=hashlib.sha256(raw).hexdigest(), confirmation=confirmation)
    try:
        with db.begin_nested():
            db.add(sub)
            db.flush()
    except IntegrityError:
        dup = find_duplicate(db, app.candidate_id, job)
        return dup, False
    app.submitted_at = sub.created_at or now()
    app.submitted_snapshot = snap
    app.confirmation = confirmation
    app.pause_reason = None
    set_status(db, app, "submitted", detail=f"via {route}")
    m = db.execute(select(JobMatch).where(JobMatch.candidate_id == app.candidate_id, JobMatch.job_id == app.job_id)).scalar_one_or_none()
    if m:
        m.stage = "submitted"
    log_activity(db, app.candidate_id, "application_submitted", company=job.company_name, job_title=job.title, route=route)
    db.flush()
    return sub, True


def pause(db: Session, app: Application, reason: str) -> None:
    if app.status in FINAL_OR_SENT:
        return
    app.pause_reason = reason[:200]
    set_status(db, app, "paused", detail=reason)
    job = db.get(Job, app.job_id)
    log_activity(db, app.candidate_id, "application_paused", company=job.company_name, job_title=job.title, reason=reason)
    db.flush()


def manual_status(db: Session, app: Application, status: str, note: str | None = None) -> None:
    if status not in ALLOWED_MANUAL:
        raise ValueError("invalid_status")
    if status != "withdrawn" and app.status not in FINAL_OR_SENT:
        raise ValueError("not_submitted")
    set_status(db, app, status, detail=note)
    m = db.execute(select(JobMatch).where(JobMatch.candidate_id == app.candidate_id, JobMatch.job_id == app.job_id)).scalar_one_or_none()
    if m and status in ("interview", "rejected"):
        m.stage = status
    if status == "interview":
        job = db.get(Job, app.job_id)
        if not db.execute(select(Interview).where(Interview.application_id == app.id)).first():
            db.add(Interview(candidate_id=app.candidate_id, application_id=app.id, company_name=job.company_name, source="manual", notes=note))
    db.flush()
