"""Extension handoff, WhatsApp webhook, privacy (PDPL), admin, health/config."""
from __future__ import annotations

import base64
import datetime as dt
import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from ..agents import browser_apply, whatsapp_agent
from ..config import get_settings
from ..db import get_db
from ..integrations import google
from ..integrations import search as search_api
from ..integrations import whatsapp as wa
from ..models import (Activity, AgentRun, Application, ApplicationAnswer, Candidate, CandidateFact, Connection, Consent, Document,
                      IdempotencyKey, Interview, JobMatch, Outreach, Permission, Pipeline, Resume, Submission, UsageCounter)
from ..quotas import operator_config, save_operator_config, today
from ..security import decrypt, verify_meta_signature
from .deps import COOKIE, ApiError, Idempotency, admin_user, current_user, page
from .serializers import iso

router = APIRouter()


# ------------------------------------------------------------------ health / config
@router.get("/health", tags=["health"])
def health():
    return {"status": "ok"}


@router.get("/health/ready", tags=["health"])
def ready(db: Session = Depends(get_db)):
    s = get_settings()
    out = {"status": "ok", "db": "ok", "redis": "disabled", "version": s.app_version}
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        out["db"], out["status"] = "error", "degraded"
    if not s.run_jobs_inline:
        from ..jobqueue import redis_ok
        out["redis"] = "ok" if redis_ok() else "error"
        if out["redis"] == "error":
            out["status"] = "degraded"
    return JSONResponse(out, status_code=200 if out["db"] == "ok" else 503)


@router.get("/config", tags=["health"])
def config():
    s = get_settings()
    f = dict(s.features)
    f["search_provider"] = search_api.provider_name()
    for k in ("searxng", "brave_search", "google_cse"):
        f.pop(k, None)
    return {"app_name": s.app_name, "version": s.app_version, "features": f,
            "whatsapp_business_number": s.whatsapp_business_number or None,
            "google_extension_client_id": s.google_extension_client_id or None, "upload_max_mb": s.upload_max_mb}


# ------------------------------------------------------------------ extension
@router.get("/extension/prepared", tags=["extension"])
def ext_prepared(url: str, me=Depends(current_user), db: Session = Depends(get_db)):
    if not url.startswith(("http://", "https://")):
        raise ApiError(422, "validation_error", "url must be http(s)", fields=["url"])
    out = browser_apply.prepared_for_url(db, me, url)
    db.commit()
    return out


@router.get("/extension/resume/{resume_id}", tags=["extension"])
def ext_resume(resume_id: str, me=Depends(current_user), db: Session = Depends(get_db)):
    r = db.get(Resume, resume_id)
    if r is None or r.candidate_id != me.id or not r.file_enc:
        raise ApiError(404, "not_found")
    raw = decrypt(r.file_enc)
    if raw is None:
        raise ApiError(404, "not_found")
    return Response(base64.b64decode(raw), media_type=r.mime or "application/octet-stream",
                    headers={"Content-Disposition": f'attachment; filename="{r.filename.replace(chr(34), "")}"'})


@router.post("/extension/answer", tags=["extension"])
def ext_answer(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    qs = (body or {}).get("questions")
    if not isinstance(qs, list):
        raise ApiError(422, "validation_error", "questions must be a list", fields=["questions"])
    return {"answers": browser_apply.answer_fields(db, me, str((body or {}).get("url") or ""), qs)}


@router.post("/extension/sync", tags=["extension"])
def ext_sync(body: dict, request: Request, me=Depends(current_user), db: Session = Depends(get_db)):
    idem = Idempotency(request, db, me.id, "ext_sync")
    if idem.cached:
        return idem.cached
    events = (body or {}).get("events")
    if not isinstance(events, list):
        raise ApiError(422, "validation_error", "events must be a list", fields=["events"])
    results, accepted = [], 0
    for ev in events[:100]:
        if not isinstance(ev, dict):
            continue
        key = str(ev.get("idempotency_key") or "")[:80]
        if key and db.execute(select(IdempotencyKey).where(IdempotencyKey.owner == me.id, IdempotencyKey.endpoint == "ext_event",
                                                           IdempotencyKey.key == key)).first():
            results.append({"idempotency_key": key, "status": "duplicate", "application_status": None})
            continue
        r = browser_apply.apply_event(db, me, ev)
        if key:
            db.add(IdempotencyKey(owner=me.id, endpoint="ext_event", key=key, response=r))
        accepted += 1 if r["status"] == "ok" else 0
        results.append({"idempotency_key": key or None, **r})
        db.flush()
    cnt = lambda *w: db.execute(select(func.count()).select_from(Application).where(Application.candidate_id == me.id, *w)).scalar() or 0
    pend = db.execute(select(func.count()).select_from(Outreach).where(Outreach.candidate_id == me.id, Outreach.channel == "gmail",
                                                                       Outreach.status == "pending_approval")).scalar() or 0
    out = {"accepted": accepted, "results": results,
           "pending": {"prepared": cnt(Application.status == "prepared"), "needs_info": cnt(Application.status.in_(["needs_info", "paused"])),
                       "approvals": pend}, "search_status": me.search_status}
    idem.store(out)
    db.commit()
    return out


# ------------------------------------------------------------------ WhatsApp webhook
@router.get("/webhooks/whatsapp", tags=["webhooks"])
def wa_verify(request: Request):
    q = request.query_params
    token = get_settings().whatsapp_verify_token
    if q.get("hub.mode") == "subscribe" and token and q.get("hub.verify_token") == token:
        return PlainTextResponse(q.get("hub.challenge") or "")
    return PlainTextResponse("forbidden", status_code=403)


@router.post("/webhooks/whatsapp", tags=["webhooks"])
async def wa_webhook(request: Request, db: Session = Depends(get_db)):
    body = await request.body()
    if not verify_meta_signature(body, request.headers.get("x-hub-signature-256")):
        raise ApiError(401, "invalid_signature", "Webhook signature check failed")
    try:
        payload = json.loads(body or b"{}")
    except ValueError:
        raise ApiError(422, "validation_error", "invalid JSON") from None
    trace = []
    for msg in wa.parse_inbound(payload):
        trace.append(whatsapp_agent.handle_inbound(db, msg))
    db.commit()
    return {"ok": True, "handled": len(trace)}


# ------------------------------------------------------------------ privacy (PDPL)
PURPOSES = {"cv_processing", "location", "gmail_send", "gmail_read", "whatsapp", "contact_research"}


@router.get("/privacy/consents", tags=["privacy"])
def consents(me=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Consent).where(Consent.candidate_id == me.id).order_by(Consent.created_at.desc())).scalars().all()
    return {"items": [{"purpose": c.purpose, "granted": c.granted, "text_version": c.text_version, "created_at": iso(c.created_at)} for c in rows]}


@router.post("/privacy/consents", tags=["privacy"])
def set_consent(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    purpose = (body or {}).get("purpose")
    if purpose not in PURPOSES or not isinstance((body or {}).get("granted"), bool):
        raise ApiError(422, "validation_error", "purpose and granted(bool) required", fields=["purpose", "granted"])
    c = Consent(candidate_id=me.id, purpose=purpose, granted=body["granted"])
    db.add(c)
    if not body["granted"]:
        if purpose == "whatsapp":
            me.whatsapp_paused = True
        if purpose == "gmail_read":
            p = db.get(Permission, me.id)
            if p:
                p.reply_monitoring = False
        if purpose == "gmail_send":
            p = db.get(Permission, me.id)
            if p:
                p.email_mode = "off"
        if purpose == "contact_research":
            p = db.get(Permission, me.id)
            if p:
                p.contact_research = False
    db.commit()
    return {"purpose": c.purpose, "granted": c.granted, "text_version": c.text_version, "created_at": iso(c.created_at)}


def _rows(db, model, *w):
    out = []
    for r in db.execute(select(model).where(*w)).scalars():
        d = {}
        for col in model.__table__.columns:
            if col.name in ("refresh_token_enc", "access_token_enc", "file_enc", "embedding"):
                continue
            v = getattr(r, col.key)
            d[col.name] = v.isoformat() if hasattr(v, "isoformat") else v
        out.append(d)
    return out


@router.get("/privacy/export", tags=["privacy"])
def export(me=Depends(current_user), db: Session = Depends(get_db)):
    app_ids = [a.id for a in db.execute(select(Application).where(Application.candidate_id == me.id)).scalars()]
    data = {"exported_at": dt.datetime.now(dt.timezone.utc).isoformat(), "candidate": _rows(db, Candidate, Candidate.id == me.id),
            "candidate_facts": _rows(db, CandidateFact, CandidateFact.candidate_id == me.id),
            "resumes": _rows(db, Resume, Resume.candidate_id == me.id), "job_matches": _rows(db, JobMatch, JobMatch.candidate_id == me.id),
            "applications": _rows(db, Application, Application.candidate_id == me.id),
            "application_answers": _rows(db, ApplicationAnswer, ApplicationAnswer.application_id.in_(app_ids)) if app_ids else [],
            "submissions": _rows(db, Submission, Submission.candidate_id == me.id),
            "documents": _rows(db, Document, Document.candidate_id == me.id), "outreach": _rows(db, Outreach, Outreach.candidate_id == me.id),
            "interviews": _rows(db, Interview, Interview.candidate_id == me.id), "consents": _rows(db, Consent, Consent.candidate_id == me.id),
            "permissions": _rows(db, Permission, Permission.candidate_id == me.id),
            "connections": _rows(db, Connection, Connection.candidate_id == me.id),
            "activity": _rows(db, Activity, Activity.candidate_id == me.id), "agent_runs": _rows(db, AgentRun, AgentRun.candidate_id == me.id),
            "pipelines": _rows(db, Pipeline, Pipeline.candidate_id == me.id)}
    for r in data["candidate"]:
        for k in ("pairing_code", "whatsapp_code", "token_version"):
            r.pop(k, None)
    return Response(json.dumps(data, ensure_ascii=False, indent=1, default=str), media_type="application/json",
                    headers={"Content-Disposition": 'attachment; filename="wazifati-export.json"'})


@router.delete("/privacy/me", tags=["privacy"])
def delete_me(body: dict, response: Response, me=Depends(current_user), db: Session = Depends(get_db)):
    if (body or {}).get("confirm") != "DELETE":
        raise ApiError(422, "validation_error", 'send {"confirm":"DELETE"}', fields=["confirm"])
    conn = db.execute(select(Connection).where(Connection.candidate_id == me.id)).scalars().all()
    for c in conn:
        try:
            google.revoke(c)
        except Exception:  # noqa: BLE001 - deletion proceeds even if Google is unreachable
            pass
    cid = me.id
    db.expunge(me)
    db.execute(delete(UsageCounter).where(UsageCounter.candidate_id == cid))
    db.execute(delete(IdempotencyKey).where(IdempotencyKey.owner == cid))
    # submissions are insert-only for the ORM; a data-subject deletion removes them at SQL level
    db.execute(delete(Submission).where(Submission.candidate_id == cid))
    db.execute(delete(Candidate).where(Candidate.id == cid))
    db.commit()
    resp = JSONResponse({"deleted": True})
    resp.delete_cookie(COOKIE, path="/")
    return resp


# ------------------------------------------------------------------ admin
@router.get("/admin/config", tags=["admin"])
def admin_config(_=Depends(admin_user), db: Session = Depends(get_db)):
    return operator_config(db)


@router.patch("/admin/config", tags=["admin"])
def admin_patch(body: dict, _=Depends(admin_user), db: Session = Depends(get_db)):
    cur = operator_config(db)
    for sec in ("quotas", "features", "tunables"):
        for k, v in ((body or {}).get(sec) or {}).items():
            if k not in cur[sec]:
                raise ApiError(422, "validation_error", f"unknown {sec} key: {k}")
            if sec == "quotas" and (not isinstance(v, int) or v < 0):
                raise ApiError(422, "validation_error", f"{k} must be a non-negative integer")
            if sec == "features" and not isinstance(v, bool):
                raise ApiError(422, "validation_error", f"{k} must be boolean")
    return save_operator_config(db, body or {})


@router.get("/admin/usage", tags=["admin"])
def admin_usage(day: str | None = None, _=Depends(admin_user), db: Session = Depends(get_db)):
    d = day or today()
    rows = db.execute(select(UsageCounter).where(UsageCounter.day == d)).scalars().all()
    totals, users = {}, {}
    for r in rows:
        if r.candidate_id == "_all":
            totals[r.metric] = r.count
        else:
            users.setdefault(r.candidate_id, {})[r.metric] = r.count
    emails = dict(db.execute(select(Candidate.id, Candidate.email).where(Candidate.id.in_(list(users) or ["-"]))).all())
    return {"day": d, "totals": totals,
            "users": sorted([{"candidate_id": k, "email": emails.get(k), "metrics": v} for k, v in users.items()],
                            key=lambda x: -sum(x["metrics"].values()))[:200]}


@router.get("/admin/users", tags=["admin"])
def admin_users(limit: int = 50, offset: int = 0, _=Depends(admin_user), db: Session = Depends(get_db)):
    lim, off = page(limit, offset)
    total = db.execute(select(func.count()).select_from(Candidate)).scalar() or 0
    rows = db.execute(select(Candidate).order_by(Candidate.created_at.desc()).limit(lim).offset(off)).scalars().all()
    counts = dict(db.execute(select(Application.candidate_id, func.count()).where(Application.candidate_id.in_([c.id for c in rows] or ["-"]))
                             .group_by(Application.candidate_id)).all())
    return {"total": total, "items": [{"id": c.id, "email": c.email, "is_guest": c.is_guest, "created_at": iso(c.created_at),
                                       "search_status": c.search_status, "last_run_at": iso(c.last_run_at),
                                       "applications": counts.get(c.id, 0)} for c in rows]}


@router.get("/admin/agent-runs", tags=["admin"])
def admin_runs(status: str | None = None, agent: str | None = None, limit: int = 50, _=Depends(admin_user), db: Session = Depends(get_db)):
    lim, _o = page(limit, 0)
    q = select(AgentRun)
    if status:
        q = q.where(AgentRun.status == status)
    if agent:
        q = q.where(AgentRun.agent == agent)
    rows = db.execute(q.order_by(AgentRun.started_at.desc()).limit(lim)).scalars().all()
    return {"items": [{"id": r.id, "candidate_id": r.candidate_id, "pipeline_id": r.pipeline_id, "agent": r.agent, "status": r.status,
                       "stats": r.stats, "error": r.error, "attempt": r.attempt, "started_at": iso(r.started_at),
                       "finished_at": iso(r.finished_at)} for r in rows]}


@router.post("/admin/users/{cid}/pause", tags=["admin"])
def admin_pause(cid: str, _=Depends(admin_user), db: Session = Depends(get_db)):
    c = db.get(Candidate, cid)
    if c is None:
        raise ApiError(404, "not_found")
    c.search_status = "paused"
    db.commit()
    return {"search_status": "paused"}
