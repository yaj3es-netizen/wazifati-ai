"""RQ worker process: python -m app.worker  (runs pipelines enqueued by the API and the scheduler)."""
from __future__ import annotations

import logging

from .jobqueue import QUEUE_NAME, redis_conn
from .logging_setup import setup_logging


def main() -> None:
    setup_logging()
    from rq import Queue, Worker
    w = Worker([Queue(QUEUE_NAME, connection=redis_conn())], connection=redis_conn())
    logging.getLogger("wazifati.worker").info("worker started")
    w.work(with_scheduler=True)   # with_scheduler: handles Retry intervals


if __name__ == "__main__":
    main()
