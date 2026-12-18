"""Approvals, applications, interviews, contacts, settings/permissions, Gmail + WhatsApp connections."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..agents import application_tracker as tracker
from ..agents import gmail_agent, whatsapp_agent
from ..config import get_settings
from ..db import get_db
from ..integrations import google
from ..integrations import whatsapp as wa
from ..models import (Application, ApplicationAnswer, Contact, Interview, Job, JobMatch, Outreach, Submission)
from ..quotas import limit, tunable
from .deps import ApiError, Idempotency, current_user, page, permissions
from .serializers import application_out, contact_out, iso, job_out

router = APIRouter(tags=["actions"])


# ------------------------------------------------------------------ approvals
def _approval_out(db: Session, o: Outreach) -> dict:
    app = db.get(Application, o.application_id) if o.application_id else None
    job = db.get(Job, app.job_id) if app else None
    c = db.get(Contact, o.contact_id) if o.contact_id else None
    from ..models import Resume
    r = db.execute(select(Resume).where(Resume.candidate_id == o.candidate_id).order_by(Resume.created_at.desc())).scalars().first()
    return {"id": o.id, "kind": o.kind, "application_id": o.application_id, "job": job_out(job) if job else None, "to": o.to_address,
            "contact": contact_out(db, c) if c else None, "subject": o.subject, "body": o.body, "lang": o.lang,
            "attachment": r.filename if r else None, "status": o.status, "created_at": iso(o.created_at)}


@router.get("/approvals")
def approvals(me=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Outreach).where(Outreach.candidate_id == me.id, Outreach.channel == "gmail",
                                             Outreach.status == "pending_approval").order_by(Outreach.created_at)).scalars().all()
    g = gmail_agent.status(db, me)
    return {"items": [_approval_out(db, o) for o in rows], "daily_cap": g["daily_cap"], "sent_today": g["sent_today"],
            "remaining": max(0, g["daily_cap"] - g["sent_today"]), "gmail_connected": g["can_send"]}


@router.post("/approvals/approve")
def approve(body: dict, request: Request, me=Depends(current_user), db: Session = Depends(get_db)):
    idem = Idempotency(request, db, me.id, "approvals_approve")
    if idem.cached:
        return idem.cached
    ids = (body or {}).get("ids")
    if ids is not None and (not isinstance(ids, list) or not all(isinstance(x, str) for x in ids)):
        raise ApiError(422, "validation_error", "ids must be a list of strings", fields=["ids"])
    if not ids and not (body or {}).get("all"):
        raise ApiError(422, "validation_error", "send ids or all:true")
    if me.search_status == "paused":
        raise ApiError(409, "search_paused", "Resume the search to send emails")
    try:
        res = gmail_agent.approve(db, me, ids=ids, all_pending=bool((body or {}).get("all")))
    except PermissionError:
        raise ApiError(409, "gmail_not_connected", "Connect Gmail first", connect_url="/api/auth/google/start?want=gmail") from None
    idem.store(res)
    db.commit()
    return res


def _my_outreach(db: Session, me, oid: str) -> Outreach:
    o = db.get(Outreach, oid)
    if o is None or o.candidate_id != me.id or o.channel != "gmail":
        raise ApiError(404, "not_found")
    return o


@router.patch("/approvals/{oid}")
def edit_approval(oid: str, body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    o = _my_outreach(db, me, oid)
    if o.status != "pending_approval":
        raise ApiError(409, "not_pending", "Only pending emails can be edited")
    if "subject" in body:
        o.subject = str(body["subject"] or "")[:300]
    if "body" in body:
        if not str(body["body"] or "").strip():
            raise ApiError(422, "validation_error", "body cannot be empty", fields=["body"])
        o.body = str(body["body"])[:20000]
    db.commit()
    return _approval_out(db, o)


@router.post("/approvals/{oid}/reject")
def reject_approval(oid: str, me=Depends(current_user), db: Session = Depends(get_db)):
    o = _my_outreach(db, me, oid)
    if o.status == "pending_approval":
        o.status = "cancelled"
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ applications
def _my_app(db: Session, me, aid: str) -> Application:
    a = db.get(Application, aid)
    if a is None or a.candidate_id != me.id:
        raise ApiError(404, "not_found")
    return a


@router.get("/applications")
def applications(status: str | None = None, limit: int = 50, offset: int = 0, me=Depends(current_user), db: Session = Depends(get_db)):
    lim, off = page(limit, offset)
    w = [Application.candidate_id == me.id]
    if status:
        w.append(Application.status.in_(status.split(",")))
    total = db.execute(select(func.count()).select_from(Application).where(*w)).scalar() or 0
    rows = db.execute(select(Application).where(*w).order_by(Application.updated_at.desc()).limit(lim).offset(off)).scalars().all()
    return {"total": total, "items": [application_out(db, a) for a in rows]}


@router.get("/applications/{aid}")
def application_detail(aid: str, me=Depends(current_user), db: Session = Depends(get_db)):
    a = _my_app(db, me, aid)
    outs = db.execute(select(Outreach).where(Outreach.application_id == a.id).order_by(Outreach.created_at)).scalars().all()
    sub = db.execute(select(Submission).where(Submission.application_id == a.id)).scalar_one_or_none()
    return {**application_out(db, a),
            "outreach": [{"id": o.id, "channel": o.channel, "kind": o.kind, "to": o.to_address, "subject": o.subject, "status": o.status,
                          "sent_at": iso(o.sent_at), "reply_class": o.reply_class} for o in outs],
            "submitted_snapshot": sub.snapshot if sub else a.submitted_snapshot, "submission_sha256": sub.sha256 if sub else None,
            "events": a.events or []}


@router.post("/applications/{aid}/answers")
def answer(aid: str, body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    a = _my_app(db, me, aid)
    if a.status in tracker.FINAL_OR_SENT:
        raise ApiError(409, "already_submitted", "A submitted application cannot be changed")
    items = (body or {}).get("answers")
    if not isinstance(items, list):
        raise ApiError(422, "validation_error", "answers must be a list", fields=["answers"])
    for it in items:
        x = db.get(ApplicationAnswer, str((it or {}).get("id")))
        if x is None or x.application_id != a.id:
            raise ApiError(404, "not_found", "unknown answer id")
        val = str(it.get("answer") or "").strip()
        x.answer, x.needs_user = (val[:2000] or None), not bool(val)
    db.flush()
    remaining = db.execute(select(ApplicationAnswer).where(ApplicationAnswer.application_id == a.id, ApplicationAnswer.needs_user.is_(True))).first()
    blocked_on_facts = (a.pause_reason or "").startswith("missing_info:work_authorization") and not me.work_authorization
    if a.status in ("needs_info", "paused") and remaining is None and not blocked_on_facts:
        tracker.set_status(db, a, "prepared", detail="answers completed by user")
        a.pause_reason = None
    db.commit()
    return application_out(db, a)


@router.post("/applications/{aid}/status")
def set_status(aid: str, body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    a = _my_app(db, me, aid)
    try:
        tracker.manual_status(db, a, str((body or {}).get("status")), (body or {}).get("note"))
    except ValueError as e:
        raise ApiError(409 if str(e) == "not_submitted" else 422, str(e), "Status change not allowed") from None
    db.commit()
    return application_out(db, a)


@router.post("/applications/{aid}/submitted")
def mark_submitted(aid: str, body: dict | None = None, me=Depends(current_user), db: Session = Depends(get_db)):
    a = _my_app(db, me, aid)
    route = (body or {}).get("route") or "manual"
    if route not in ("extension", "manual"):
        raise ApiError(422, "validation_error", "route must be extension or manual")
    sub, created = tracker.record_submission(db, a, route, extra={"marked_by": "user"}, confirmation=(body or {}).get("confirmation"))
    if not created:
        raise ApiError(409, "already_submitted", "This job was already submitted", submitted_at=iso(sub.created_at))
    db.commit()
    return application_out(db, a)


@router.get("/interviews")
def interviews(me=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Interview).where(Interview.candidate_id == me.id).order_by(Interview.created_at.desc())).scalars().all()
    return {"items": [{"id": i.id, "application_id": i.application_id, "company_name": i.company_name, "stage": i.stage,
                       "scheduled_at": iso(i.scheduled_at), "source": i.source, "notes": i.notes} for i in rows]}


# ------------------------------------------------------------------ contacts
@router.get("/contacts")
def contacts(verified: bool | None = None, limit: int = 50, offset: int = 0, me=Depends(current_user), db: Session = Depends(get_db)):
    from ..models import CandidateCompany
    lim, off = page(limit, offset)
    comp_ids = select(CandidateCompany.company_id).where(CandidateCompany.candidate_id == me.id).union(
        select(Job.company_id).join(JobMatch, JobMatch.job_id == Job.id).where(JobMatch.candidate_id == me.id, Job.company_id.is_not(None)))
    w = [Contact.company_id.in_(comp_ids)]
    if verified is not None:
        w.append(Contact.verified.is_(verified))
    total = db.execute(select(func.count()).select_from(Contact).where(*w)).scalar() or 0
    rows = db.execute(select(Contact).where(*w).order_by(Contact.verified.desc(), Contact.confidence.desc()).limit(lim).offset(off)).scalars().all()
    return {"total": total, "items": [contact_out(db, c) for c in rows]}


@router.post("/contacts/{cid}/do-not-contact")
def dnc(cid: str, me=Depends(current_user), db: Session = Depends(get_db)):
    c = db.get(Contact, cid)
    if c is None:
        raise ApiError(404, "not_found")
    c.do_not_contact = True
    for o in db.execute(select(Outreach).where(Outreach.contact_id == c.id, Outreach.candidate_id == me.id,
                                               Outreach.status == "pending_approval")).scalars():
        o.status = "cancelled"
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ settings
def _perm_out(db: Session, me) -> dict:
    p = permissions(db, me)
    cap = limit(db, "emails")
    return {"discovery": p.discovery, "contact_research": p.contact_research, "prepare_applications": p.prepare_applications,
            "email_mode": p.email_mode, "whatsapp_notifications": p.whatsapp_notifications, "reply_monitoring": p.reply_monitoring,
            "emails_per_day": min(p.emails_per_day or cap, cap), "emails_per_day_max": cap, "blocked_companies": p.blocked_companies or [],
            "auto_send_allowed": bool(tunable(db, "auto_send_verified_recruiters"))}


@router.get("/settings/permissions")
def get_perm(me=Depends(current_user), db: Session = Depends(get_db)):
    out = _perm_out(db, me)
    db.commit()
    return out


@router.put("/settings/permissions")
def put_perm(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    p = permissions(db, me)
    for k in ("discovery", "contact_research", "prepare_applications", "whatsapp_notifications"):
        if k in body:
            setattr(p, k, bool(body[k]))
    if "email_mode" in body:
        if body["email_mode"] not in ("off", "daily_batch", "auto_verified"):
            raise ApiError(422, "validation_error", "email_mode must be off|daily_batch|auto_verified", fields=["email_mode"])
        p.email_mode = body["email_mode"]
    if "emails_per_day" in body:
        try:
            p.emails_per_day = max(0, min(int(body["emails_per_day"]), limit(db, "emails")))
        except (TypeError, ValueError):
            raise ApiError(422, "validation_error", "emails_per_day must be a number", fields=["emails_per_day"]) from None
    if "blocked_companies" in body:
        if not isinstance(body["blocked_companies"], list):
            raise ApiError(422, "validation_error", "blocked_companies must be a list")
        p.blocked_companies = [str(x)[:120] for x in body["blocked_companies"]][:200]
    if "reply_monitoring" in body:
        want = bool(body["reply_monitoring"])
        if want and not gmail_agent.can_read(gmail_agent.connection(db, me.id)):
            raise ApiError(409, "scope_missing", "Grant Gmail read access first", connect_url="/api/auth/google/start?want=gmail_read")
        p.reply_monitoring = want
    db.commit()
    return _perm_out(db, me)


@router.get("/gmail/status")
def gmail_status(me=Depends(current_user), db: Session = Depends(get_db)):
    return gmail_agent.status(db, me)


@router.post("/gmail/disconnect")
def gmail_disconnect(me=Depends(current_user), db: Session = Depends(get_db)):
    conn = gmail_agent.connection(db, me.id)
    if conn is not None:
        google.revoke(conn)
        db.delete(conn)
    p = permissions(db, me)
    p.reply_monitoring = False
    from ..models import Consent
    db.add(Consent(candidate_id=me.id, purpose="gmail_send", granted=False))
    db.commit()
    return {"ok": True}


@router.get("/whatsapp/status")
def wa_status(me=Depends(current_user), db: Session = Depends(get_db)):
    optin = None
    if wa.configured() and get_settings().whatsapp_business_number and not me.whatsapp_verified and me.whatsapp_code:
        optin = whatsapp_agent.new_optin_code(db, me)
    return {"configured": wa.configured(), "connected": bool(me.whatsapp_verified), "number": me.whatsapp_number, "optin": optin}


@router.post("/whatsapp/optin")
def wa_optin(me=Depends(current_user), db: Session = Depends(get_db)):
    if not (wa.configured() and get_settings().whatsapp_business_number):
        raise ApiError(503, "feature_disabled", "WhatsApp is not configured by the operator")
    out = whatsapp_agent.new_optin_code(db, me)
    db.commit()
    return out


@router.post("/whatsapp/disconnect")
def wa_disconnect(me=Depends(current_user), db: Session = Depends(get_db)):
    me.whatsapp_number, me.whatsapp_verified, me.whatsapp_code = None, False, None
    from ..models import Consent
    db.add(Consent(candidate_id=me.id, purpose="whatsapp", granted=False))
    db.commit()
    return {"ok": True}
