"""Scheduler process (APScheduler): the cloud, not the extension, owns 24/7 operation.

Jobs:
  every 5 min   start due pipelines for candidates whose search is active (interval = scheduler_interval_minutes)
  every 5 min   recover pipelines whose worker died (stale heartbeat)
  every 30 min  Gmail reply monitoring (opted-in users) + follow-ups
  daily         purge idempotency keys > 24 h
Run: python -m app.scheduler
"""
from __future__ import annotations

import datetime as dt
import logging

from sqlalchemy import delete, select

from .config import get_settings
from .db import session_scope
from .logging_setup import setup_logging
from .models import Candidate, IdempotencyKey, Permission, Pipeline, now
from .quotas import tunable, try_consume

log = logging.getLogger("wazifati.scheduler")


def schedule_due_pipelines() -> int:
    from .agents import orchestrator
    from .jobqueue import enqueue_pipeline
    started = []
    with session_scope() as db:
        interval = int(tunable(db, "scheduler_interval_minutes"))
        cutoff = now() - dt.timedelta(minutes=interval)
        for cand in db.execute(select(Candidate).where(Candidate.search_status == "active")).scalars():
            last = cand.last_run_at
            if last is not None and (last if last.tzinfo else last.replace(tzinfo=dt.timezone.utc)) > cutoff:
                continue
            if db.execute(select(Pipeline.id).where(Pipeline.candidate_id == cand.id, Pipeline.status.in_(["queued", "running"]))).first():
                continue
            if not try_consume(db, cand.id, "pipeline_runs"):
                continue
            p, created = orchestrator.start(db, cand, trigger="scheduler")
            if created:
                started.append(p.id)
    for pid in started:
        enqueue_pipeline(pid)
    return len(started)


def recover() -> int:
    from .agents.orchestrator import recover_stale
    return recover_stale()


def replies_and_followups() -> dict:
    from .agents import gmail_agent
    out = {"replies": 0, "followups": 0}
    with session_scope() as db:
        ids = [c.id for c in db.execute(select(Candidate).where(Candidate.search_status != "paused")).scalars()]
    for cid in ids:
        try:
            with session_scope() as db:
                cand = db.get(Candidate, cid)
                perm = db.get(Permission, cid)
                if perm and perm.reply_monitoring:
                    r = gmail_agent.check_replies(db, cand)
                    out["replies"] += sum(r.get(k, 0) for k in ("interview", "rejection", "other"))
                out["followups"] += gmail_agent.due_followups(db, cand)
        except Exception as e:  # noqa: BLE001
            log.warning("reply check failed", extra={"candidate_id": cid, "error": repr(e)[:200]})
    return out


def purge() -> None:
    with session_scope() as db:
        db.execute(delete(IdempotencyKey).where(IdempotencyKey.created_at < now() - dt.timedelta(hours=24)))


def main() -> None:
    setup_logging()
    from apscheduler.schedulers.blocking import BlockingScheduler
    s = BlockingScheduler(timezone="UTC", job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 300})
    s.add_job(schedule_due_pipelines, "interval", minutes=5, id="due_pipelines", next_run_time=dt.datetime.now(dt.timezone.utc))
    s.add_job(recover, "interval", minutes=5, id="recover")
    s.add_job(replies_and_followups, "interval", minutes=30, id="replies")
    s.add_job(purge, "interval", hours=24, id="purge")
    log.info("scheduler started", extra={"redis": get_settings().redis_url.split("@")[-1]})
    s.start()


if __name__ == "__main__":
    main()
