"""Background execution: RQ on Redis in production; in-process (thread / FastAPI background task) when
RUN_JOBS_INLINE=true or Redis is unreachable, so a Redis outage degrades instead of losing work."""
from __future__ import annotations

import logging
import threading

from .config import get_settings

log = logging.getLogger("wazifati.queue")
QUEUE_NAME = "wazifati"
_redis = None


def redis_conn():
    global _redis
    if _redis is None:
        from redis import Redis
        _redis = Redis.from_url(get_settings().redis_url, socket_connect_timeout=3, socket_timeout=10)
    return _redis


def redis_ok() -> bool:
    try:
        return bool(redis_conn().ping())
    except Exception:  # noqa: BLE001
        return False


def queue():
    from rq import Queue
    return Queue(QUEUE_NAME, connection=redis_conn(), default_timeout=1800)


def enqueue_pipeline(pipeline_id: str, background=None) -> str:
    """-> 'inline' | 'rq' | 'thread'."""
    from .agents.orchestrator import run_pipeline
    if get_settings().run_jobs_inline:
        if background is not None:
            background.add_task(run_pipeline, pipeline_id)
        else:
            run_pipeline(pipeline_id)
        return "inline"
    try:
        from rq import Retry
        queue().enqueue("app.agents.orchestrator.run_pipeline", pipeline_id, job_id=f"pipeline-{pipeline_id}",
                        retry=Retry(max=2, interval=[60, 300]), job_timeout=3600, result_ttl=86400, failure_ttl=7 * 86400)
        return "rq"
    except Exception as e:  # noqa: BLE001
        log.warning("redis unavailable, running pipeline in a thread", extra={"error": repr(e)[:200], "pipeline_id": pipeline_id})
        threading.Thread(target=run_pipeline, args=(pipeline_id,), daemon=True).start()
        return "thread"
