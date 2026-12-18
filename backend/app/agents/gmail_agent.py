"""gmail_agent: application emails through the user's own Gmail (gmail.send), with a hard per-user daily cap.

Modes (permissions.email_mode):
  off            nothing is queued
  daily_batch    (default) emails wait in /approvals; the user approves the whole batch with one tap (web or WhatsApp "موافق")
  auto_verified  sends without asking ONLY to verified HR inboxes and only when the operator allows it; still capped
Reply monitoring (optional, gmail.readonly, restricted scope) classifies replies as interview / rejection / other.
"""
from __future__ import annotations

import datetime as dt
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..integrations import google
from ..models import (Application, Candidate, Connection, Contact, Followup, Interview, Job, Outreach, Permission, Resume, now)
from ..quotas import feature_on, limit, log_activity, try_consume, tunable, used
from ..security import decrypt
from .common import agent_run

INTERVIEW_RE = re.compile(r"interview|schedule (?:a|an) (?:call|meeting|chat)|invite you|invitation|assessment|next step|availability|"
                          r"مقابلة|مقابله|دعوة|موعد|اختبار|تقييم|الخطوة التالية|نود التواصل", re.I)
REJECT_RE = re.compile(r"unfortunately|regret|not (?:be )?moving forward|other candidates|not been selected|unsuccessful|position has been filled|"
                       r"decided to (?:pursue|proceed)|للأسف|نعتذر|نأسف|لم يتم (?:اختيار|قبول|ترشيح)|عدم قبول|تم شغل", re.I)


def classify_reply(subject: str, snippet: str) -> str:
    t = f"{subject}\n{snippet}"
    if REJECT_RE.search(t):
        return "rejection"
    if INTERVIEW_RE.search(t):
        return "interview"
    return "other"


def connection(db: Session, cand_id: str) -> Connection | None:
    return db.execute(select(Connection).where(Connection.candidate_id == cand_id, Connection.provider == "google")).scalar_one_or_none()


def can_send(conn: Connection | None) -> bool:
    return bool(conn and conn.status == "active" and google.SCOPE_SEND in (conn.scopes or []) and conn.refresh_token_enc)


def can_read(conn: Connection | None) -> bool:
    return bool(conn and conn.status == "active" and google.SCOPE_READ in (conn.scopes or []))


def daily_cap(db: Session, cand_id: str) -> int:
    perm = db.get(Permission, cand_id)
    cap = limit(db, "emails")
    if perm and perm.emails_per_day:
        cap = min(cap, perm.emails_per_day)
    return cap


def queue_application(db: Session, cand: Candidate, app: Application, contact: Contact, subject: str, body: str) -> Outreach | None:
    key = f"app:{app.id}:application"
    existing = db.execute(select(Outreach).where(Outreach.idempotency_key == key)).scalar_one_or_none()
    if existing:
        return existing
    o = Outreach(candidate_id=cand.id, application_id=app.id, contact_id=contact.id, channel="gmail", kind="application",
                 to_address=contact.email, subject=subject[:300], body=body, status="pending_approval", idempotency_key=key, lang=app.lang)
    db.add(o)
    db.flush()
    return o


def _attachment(db: Session, cand_id: str):
    r = db.execute(select(Resume).where(Resume.candidate_id == cand_id, Resume.kind == "original")
                   .order_by(Resume.created_at.desc())).scalars().first()
    if not r or not r.file_enc:
        return None
    import base64
    raw = decrypt(r.file_enc)
    if raw is None:
        return None
    return (r.filename, base64.b64decode(raw), r.mime or "application/octet-stream")


def send_one(db: Session, cand: Candidate, o: Outreach, conn: Connection) -> str:
    """-> sent|failed|skipped_quota|not_pending. Caller holds the candidate's lock (one worker per user)."""
    if o.status not in ("pending_approval", "approved"):
        return "not_pending"
    if not try_consume(db, cand.id, "emails", cap=daily_cap(db, cand.id)):
        log_activity(db, cand.id, "quota_reached", metric="emails")
        return "skipped_quota"
    token = google.access_token(conn)
    if not token:
        o.status, o.error = "failed", "gmail_token_unavailable"
        return "failed"
    sender = conn.account_email or cand.email or ""
    raw = google.build_mime(cand.display_name or "", sender, o.to_address, o.subject or "", o.body, _attachment(db, cand.id))
    ok, data = google.send(token, raw)
    if not ok:
        o.status, o.error = "failed", str(data.get("error") if isinstance(data, dict) else data)[:500]
        job = db.get(Job, db.get(Application, o.application_id).job_id) if o.application_id else None
        log_activity(db, cand.id, "email_failed", company=job.company_name if job else None, error=o.error[:120])
        return "failed"
    o.status, o.sent_at, o.provider_id, o.thread_id = "sent", now(), data.get("id"), data.get("threadId")
    if o.application_id and o.kind == "application":
        from . import application_tracker as tracker
        app = db.get(Application, o.application_id)
        tracker.record_submission(db, app, "email", extra={"email": {"to": o.to_address, "subject": o.subject, "body": o.body,
                                                                       "gmail_id": o.provider_id}},
                                  confirmation=f"Gmail message {o.provider_id}")
        db.add(Followup(candidate_id=cand.id, application_id=app.id, due_at=now() + dt.timedelta(days=7), kind="email_followup"))
    job = db.get(Job, db.get(Application, o.application_id).job_id) if o.application_id else None
    log_activity(db, cand.id, "email_sent", to=o.to_address, company=job.company_name if job else None, job_title=job.title if job else None)
    return "sent"


def approve(db: Session, cand: Candidate, ids: list[str] | None = None, all_pending: bool = False) -> dict:
    conn = connection(db, cand.id)
    if not can_send(conn):
        raise PermissionError("gmail_not_connected")
    q = select(Outreach).where(Outreach.candidate_id == cand.id, Outreach.channel == "gmail")
    if ids:
        q = q.where(Outreach.id.in_(ids))
    elif all_pending:
        q = q.where(Outreach.status == "pending_approval")
    else:
        return {"sent": 0, "failed": 0, "skipped_quota": 0, "results": []}
    rows = db.execute(q.order_by(Outreach.created_at)).scalars().all()
    res, counts = [], {"sent": 0, "failed": 0, "skipped_quota": 0}
    for o in rows:
        st = send_one(db, cand, o, conn)
        if st in counts:
            counts[st] += 1
        res.append({"id": o.id, "status": st, "error": o.error if st == "failed" else None})
        db.flush()
    return {**counts, "results": res}


def run(db: Session, cand: Candidate, pipeline_id: str | None = None) -> dict:
    """Pipeline step: queue approval emails for email-route applications; auto-send when allowed."""
    from .application_writer import latest_letter, pick_contact
    with agent_run(db, "gmail_agent", cand.id, pipeline_id) as rec:
        perm = db.get(Permission, cand.id)
        mode = perm.email_mode if perm else "daily_batch"
        conn = connection(db, cand.id)
        if mode == "off" or not feature_on(db, "gmail_send"):
            rec.status, rec.stats = "skipped", {"reason": "email_off"}
            return rec.stats
        apps = db.execute(select(Application).where(Application.candidate_id == cand.id, Application.route == "email",
                                                    Application.status == "prepared")).scalars().all()
        queued = 0
        for app in apps:
            job = db.get(Job, app.job_id)
            contact = pick_contact(db, job)
            letter = latest_letter(db, app.id)
            if contact is None or letter is None:
                continue
            if queue_application(db, cand, app, contact, letter.title or f"Application: {job.title}", letter.content):
                queued += 1
        pending = db.execute(select(Outreach).where(Outreach.candidate_id == cand.id, Outreach.channel == "gmail",
                                                    Outreach.status == "pending_approval")).scalars().all()
        stats = {"queued": queued, "pending": len(pending), "sent": 0, "gmail_connected": can_send(conn)}
        if mode == "auto_verified" and bool(tunable(db, "auto_send_verified_recruiters")) and can_send(conn) and cand.search_status != "paused":
            auto = []
            for o in pending:
                c = db.get(Contact, o.contact_id) if o.contact_id else None
                if c and c.verified and c.kind == "recruiter" and not c.do_not_contact:
                    auto.append(o.id)
            if auto:
                r = approve(db, cand, ids=auto)
                stats["sent"] = r["sent"]
                stats["pending"] -= r["sent"]
        if stats["pending"]:
            log_activity(db, cand.id, "approval_needed", count=stats["pending"])
        rec.stats = stats
        return stats


def check_replies(db: Session, cand: Candidate) -> dict:
    """Readonly reply monitoring (only when the user enabled it and granted gmail.readonly)."""
    perm = db.get(Permission, cand.id)
    conn = connection(db, cand.id)
    if not (perm and perm.reply_monitoring and can_read(conn) and feature_on(db, "gmail_readonly")):
        return {"skipped": True}
    with agent_run(db, "gmail_replies", cand.id) as rec:
        token = google.access_token(conn)
        if not token:
            rec.status, rec.stats = "error", {"reason": "token"}
            return rec.stats
        sent = db.execute(select(Outreach).where(Outreach.candidate_id == cand.id, Outreach.channel == "gmail",
                                                 Outreach.status == "sent", Outreach.reply_class.is_(None))).scalars().all()
        by_thread = {o.thread_id: o for o in sent if o.thread_id}
        msgs = google.list_recent(token, "newer_than:14d -from:me", 30) if by_thread else []
        stats = {"checked": len(msgs), "interview": 0, "rejection": 0, "other": 0}
        for m in msgs:
            o = by_thread.get(m["thread_id"])
            if o is None or o.reply_message_id == m["id"]:
                continue
            cls = classify_reply(m["subject"], m["snippet"])
            o.reply_class, o.reply_message_id = cls, m["id"]
            stats[cls] += 1
            app = db.get(Application, o.application_id) if o.application_id else None
            job = db.get(Job, app.job_id) if app else None
            log_activity(db, cand.id, "reply_received", company=job.company_name if job else None, **{"class": cls})
            if app and cls in ("interview", "rejection"):
                from . import application_tracker as tracker
                tracker.set_status(db, app, "interview" if cls == "interview" else "rejected", detail=f"gmail reply: {m['subject'][:120]}")
                if cls == "interview":
                    db.add(Interview(candidate_id=cand.id, application_id=app.id, company_name=job.company_name if job else None,
                                     source="gmail", notes=m["subject"][:500]))
                    log_activity(db, cand.id, "interview_detected", company=job.company_name if job else None)
                    from . import whatsapp_agent
                    whatsapp_agent.notify(db, cand, "interview", company=job.company_name if job else "", when=m["subject"][:60])
        rec.stats = stats
        return stats


def due_followups(db: Session, cand: Candidate) -> int:
    """Queue a polite follow-up (approval needed) for sent applications with no reply after 7 days."""
    n = 0
    for f in db.execute(select(Followup).where(Followup.candidate_id == cand.id, Followup.done.is_(False),
                                               Followup.due_at <= now())).scalars():
        f.done = True
        app = db.get(Application, f.application_id) if f.application_id else None
        if not app or app.status != "submitted":
            continue
        first = db.execute(select(Outreach).where(Outreach.application_id == app.id, Outreach.kind == "application",
                                                  Outreach.status == "sent")).scalars().first()
        if not first or first.reply_class:
            continue
        job = db.get(Job, app.job_id)
        key = f"app:{app.id}:followup1"
        if db.execute(select(Outreach).where(Outreach.idempotency_key == key)).first():
            continue
        if app.lang == "ar":
            body = (f"السلام عليكم،\n\nأود المتابعة بخصوص طلبي لوظيفة «{job.title}» الذي أرسلته بتاريخ {first.sent_at:%Y-%m-%d}. "
                    f"ما زلت مهتماً جداً بالفرصة ويسعدني تزويدكم بأي معلومات إضافية.\n\nمع خالص الشكر،\n{cand.display_name or ''}")
            subj = f"متابعة: {job.title}"
        else:
            body = (f"Hello,\n\nI am following up on my application for the {job.title} role, sent on {first.sent_at:%Y-%m-%d}. "
                    f"I remain very interested and am happy to provide anything else you need.\n\nThank you,\n{cand.display_name or ''}")
            subj = f"Following up: {job.title}"
        db.add(Outreach(candidate_id=cand.id, application_id=app.id, contact_id=first.contact_id, channel="gmail", kind="followup",
                        to_address=first.to_address, subject=subj, body=body, status="pending_approval", idempotency_key=key,
                        thread_id=first.thread_id, lang=app.lang))
        n += 1
    db.flush()
    return n


def status(db: Session, cand: Candidate) -> dict:
    conn = connection(db, cand.id)
    return {"connected": bool(conn and conn.status == "active"), "email": conn.account_email if conn else None,
            "scopes": conn.scopes if conn else [], "can_send": can_send(conn), "can_read": can_read(conn),
            "sent_today": used(db, cand.id, "emails"), "daily_cap": daily_cap(db, cand.id),
            "connect_url": "/api/auth/google/start?want=gmail" if get_settings().features["gmail_send"] else None}
