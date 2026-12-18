"""Per-user daily quotas + operator overrides (set live in /admin, stored in operator_settings)."""
from __future__ import annotations

import datetime as dt

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Activity, OperatorSetting, UsageCounter

QUOTA_KEYS = {
    "pipeline_runs": "quota_pipeline_runs_per_day",
    "emails": "quota_emails_per_day",
    "whatsapp": "quota_whatsapp_per_day",
    "llm_calls": "quota_llm_calls_per_day",
    "maps_calls": "quota_maps_calls_per_day",
    "search_queries": "quota_search_queries_per_day",
    "company_crawls": "quota_company_crawls_per_day",
}

FEATURE_TOGGLES = ["discovery", "google_search", "location_intelligence", "company_research", "recruiter_finder",
                   "application_writer", "gmail_send", "gmail_readonly", "whatsapp", "llm", "embeddings", "hunter", "apollo"]

TUNABLES = ["match_threshold", "max_prepared_per_run", "search_radius_km", "auto_send_verified_recruiters",
            "scheduler_interval_minutes"]


def today() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


def operator_config(db: Session) -> dict:
    s = get_settings()
    row = db.get(OperatorSetting, "config")
    over = row.value if row else {}
    quotas = {k: int(over.get("quotas", {}).get(k, getattr(s, env))) for k, env in QUOTA_KEYS.items()}
    toggles = {k: bool(over.get("features", {}).get(k, True)) for k in FEATURE_TOGGLES}
    tun = {k: over.get("tunables", {}).get(k, getattr(s, k)) for k in TUNABLES}
    return {"quotas": quotas, "features": toggles, "tunables": tun, "keys": s.features}


def save_operator_config(db: Session, patch: dict) -> dict:
    row = db.get(OperatorSetting, "config")
    cur = dict(row.value) if row else {}
    for section in ("quotas", "features", "tunables"):
        if section in patch and isinstance(patch[section], dict):
            merged = dict(cur.get(section, {}))
            merged.update(patch[section])
            cur[section] = merged
    if row:
        row.value = cur
    else:
        db.add(OperatorSetting(key="config", value=cur))
    db.commit()
    return operator_config(db)


def feature_on(db: Session, name: str) -> bool:
    return operator_config(db)["features"].get(name, True)


def tunable(db: Session, name: str):
    return operator_config(db)["tunables"][name]


def used(db: Session, candidate_id: str, metric: str) -> int:
    row = db.execute(select(UsageCounter).where(UsageCounter.candidate_id == candidate_id,
                                                UsageCounter.day == today(), UsageCounter.metric == metric)).scalar_one_or_none()
    return row.count if row else 0


def limit(db: Session, metric: str) -> int:
    return operator_config(db)["quotas"].get(metric, 0)


def try_consume(db: Session, candidate_id: str, metric: str, n: int = 1, cap: int | None = None) -> bool:
    """Atomically-enough (single worker per user) consume n units. Returns False when over quota."""
    cap = limit(db, metric) if cap is None else min(cap, limit(db, metric))
    row = db.execute(select(UsageCounter).where(UsageCounter.candidate_id == candidate_id,
                                                UsageCounter.day == today(), UsageCounter.metric == metric)).scalar_one_or_none()
    cur = row.count if row else 0
    if cur + n > cap:
        return False
    if row:
        row.count = cur + n
    else:
        db.add(UsageCounter(candidate_id=candidate_id, day=today(), metric=metric, count=n))
    # global counter for the admin usage view
    g = db.execute(select(UsageCounter).where(UsageCounter.candidate_id == "_all",
                                              UsageCounter.day == today(), UsageCounter.metric == metric)).scalar_one_or_none()
    if g:
        g.count += n
    else:
        db.add(UsageCounter(candidate_id="_all", day=today(), metric=metric, count=n))
    db.flush()
    return True


def log_activity(db: Session, candidate_id: str, activity_kind: str, /, **params) -> None:
    db.add(Activity(candidate_id=candidate_id, kind=activity_kind, params=params))
    db.flush()
