"""Structured JSON logging (one line per event) with request ids."""
from __future__ import annotations

import json
import logging
import sys
from contextvars import ContextVar

from .config import get_settings

request_id: ContextVar[str | None] = ContextVar("request_id", default=None)
_STD = set(vars(logging.LogRecord("x", 0, "", 0, "", None, None))) | {"message", "asctime"}


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        out = {"ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"), "level": record.levelname, "logger": record.name,
               "msg": record.getMessage()}
        rid = request_id.get()
        if rid:
            out["request_id"] = rid
        for k, v in record.__dict__.items():
            if k not in _STD and not k.startswith("_"):
                out[k] = v if isinstance(v, (str, int, float, bool, type(None), list, dict)) else repr(v)
        if record.exc_info:
            out["exc"] = self.formatException(record.exc_info)
        return json.dumps(out, ensure_ascii=False, default=str)


def setup_logging() -> None:
    s = get_settings()
    root = logging.getLogger()
    if getattr(root, "_wazifati", False):
        return
    h = logging.StreamHandler(sys.stdout)
    h.setFormatter(JsonFormatter() if s.log_json else logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    root.handlers = [h]
    root.setLevel(s.log_level.upper())
    for noisy in ("httpx", "httpcore", "apscheduler", "rq.worker"):
        logging.getLogger(noisy).setLevel(max(logging.WARNING, root.level) if noisy != "rq.worker" else logging.INFO)
    root._wazifati = True
