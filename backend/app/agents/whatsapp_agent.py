"""whatsapp_agent: notifications + simple commands over the official WhatsApp Business Cloud API.

Opt-in: the dashboard shows a QR / wa.me link to the operator's business number pre-filled with `WZ-XXXXXX`.
The user's inbound message proves they own the number (consent recorded) and opens the 24-hour service window.
Inside the window we reply with free text; outside it only the approved UTILITY templates are used.
Commands (AR/EN): حالتي/status · أوقف/stop · موافق/approve · ابدأ/start · مساعدة/help
"""
from __future__ import annotations

import datetime as dt
import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..integrations import whatsapp as wa
from ..models import Application, Candidate, Consent, JobMatch, Outreach, Permission, now
from ..quotas import feature_on, log_activity, try_consume
from ..security import short_code
from ..textutil import normalize_arabic, normalize_text

CODE_RE = re.compile(r"\bWZ-?([2-9A-HJ-NP-Z]{6})\b", re.I)
COMMANDS = {
    "status": ["حالتي", "الحالة", "حالة", "status", "progress"],
    "stop": ["أوقف", "اوقف", "إيقاف", "ايقاف", "توقف", "stop", "pause", "unsubscribe"],
    "approve": ["موافق", "أوافق", "اوافق", "approve", "approved", "yes send", "send"],
    "start": ["ابدأ", "ابدا", "استئناف", "start", "resume"],
    "help": ["مساعدة", "مساعده", "help", "?", "؟"],
}


def parse_command(text: str) -> str | None:
    t = normalize_arabic(normalize_text(text).lower()).strip(" .!")
    for cmd, words in COMMANDS.items():
        for w in words:
            wn = normalize_arabic(w.lower())
            if t == wn or t.startswith(wn + " ") or (len(t) <= 20 and wn in t.split()):
                return cmd
    return None


def window_open(cand: Candidate) -> bool:
    last = cand.whatsapp_last_inbound_at
    if last is None:
        return False
    if last.tzinfo is None:
        last = last.replace(tzinfo=dt.timezone.utc)
    return now() - last < dt.timedelta(hours=23, minutes=50)


def new_optin_code(db: Session, cand: Candidate) -> dict:
    if not cand.whatsapp_code:
        cand.whatsapp_code = short_code(6)
        db.flush()
    code = f"WZ-{cand.whatsapp_code}"
    link = wa.optin_link(code, cand.ui_lang or "ar")
    qr = None
    if link:
        import io
        import segno
        buf = io.BytesIO()
        segno.make(link, error="m").save(buf, kind="svg", scale=6, border=2, xmldecl=False)
        qr = buf.getvalue().decode()
    return {"code": code, "link": link, "qr_svg": qr}


def status_text(db: Session, cand: Candidate) -> str:
    q = lambda *w: db.execute(select(func.count()).select_from(JobMatch).where(JobMatch.candidate_id == cand.id, *w)).scalar() or 0
    found, qualified = q(), q(JobMatch.stage.in_(["qualified", "prepared", "submitted", "interview"]))
    a = lambda st: db.execute(select(func.count()).select_from(Application).where(Application.candidate_id == cand.id,
                                                                                    Application.status.in_(st))).scalar() or 0
    prepared, submitted, needs = a(["prepared", "approved"]), a(["submitted", "interview", "offer"]), a(["needs_info", "paused"])
    pending = db.execute(select(func.count()).select_from(Outreach).where(Outreach.candidate_id == cand.id, Outreach.channel == "gmail",
                                                                          Outreach.status == "pending_approval")).scalar() or 0
    url = get_settings().public_url
    if (cand.ui_lang or "ar") == "ar":
        st = {"active": "يعمل", "running": "يبحث الآن", "paused": "متوقف", "idle": "لم يبدأ"}.get(cand.search_status, cand.search_status)
        return (f"وظيفتي — حالة البحث: {st}\nوظائف مكتشفة: {found}\nمناسبة لك: {qualified}\nطلبات جاهزة: {prepared}\n"
                f"طلبات مرسلة: {submitted}\nتحتاج معلومة منك: {needs}\nرسائل بانتظار موافقتك: {pending}"
                + ("\nأرسل «موافق» لإرسالها." if pending else "") + f"\n{url}")
    st = cand.search_status
    return (f"Wazifati — search: {st}\nJobs found: {found}\nGood matches: {qualified}\nReady applications: {prepared}\n"
            f"Submitted: {submitted}\nNeed your input: {needs}\nEmails awaiting approval: {pending}"
            + ("\nReply APPROVE to send them." if pending else "") + f"\n{url}")


HELP = {"ar": "أوامر وظيفتي:\nحالتي — ملخص البحث\nموافق — إرسال الطلبات الجاهزة\nأوقف — إيقاف البحث والرسائل\nابدأ — استئناف البحث",
        "en": "Wazifati commands:\nSTATUS — search summary\nAPPROVE — send ready applications\nSTOP — pause search and messages\nSTART — resume"}


def _record(db: Session, cand: Candidate, kind: str, body: str, ok: bool, data: dict) -> Outreach:
    o = Outreach(candidate_id=cand.id, channel="whatsapp", kind=kind, to_address=cand.whatsapp_number or "", body=body[:4000],
                 status="sent" if ok else "failed", sent_at=now() if ok else None,
                 provider_id=((data.get("messages") or [{}])[0].get("id") if ok and isinstance(data, dict) else None),
                 error=None if ok else str(data)[:500], lang=cand.ui_lang or "ar")
    db.add(o)
    db.flush()
    return o


def reply(db: Session, cand: Candidate, text: str, kind: str = "status") -> bool:
    """Free-form reply inside the 24h window (replies to the user's own message are not quota'd)."""
    if not (wa.configured() and cand.whatsapp_number):
        return False
    ok, data = wa.send_text(cand.whatsapp_number, text)
    _record(db, cand, kind, text, ok, data)
    return ok


def notify(db: Session, cand: Candidate, kind: str, **params) -> bool:
    """Proactive notification: digest | approval | interview. Template outside the window, text inside. Quota'd."""
    if not (wa.configured() and cand.whatsapp_verified and cand.whatsapp_number) or cand.whatsapp_paused:
        return False
    perm = db.get(Permission, cand.id)
    if (perm and not perm.whatsapp_notifications) or not feature_on(db, "whatsapp"):
        return False
    if not try_consume(db, cand.id, "whatsapp"):
        return False
    s = get_settings()
    lang = cand.ui_lang or "ar"
    url = s.public_url
    tpl = {"digest": s.whatsapp_template_digest, "approval": s.whatsapp_template_approval, "interview": s.whatsapp_template_interview}[kind]
    args = {"digest": [str(params.get("count", 0)), params.get("top", "-"), url],
            "approval": [str(params.get("count", 0)), url],
            "interview": [params.get("company", ""), params.get("when", "")]}[kind]
    default_name = {"digest": "wazifati_daily_digest", "approval": "wazifati_approval_request", "interview": "wazifati_interview_reminder"}[kind]
    body = (wa.TEMPLATES.get(tpl) or wa.TEMPLATES[default_name])[lang if lang in ("ar", "en") else "ar"]
    for i, a in enumerate(args, 1):
        body = body.replace("{{%d}}" % i, a)
    if window_open(cand):
        ok, data = wa.send_text(cand.whatsapp_number, body)
    else:
        ok, data = wa.send_template(cand.whatsapp_number, tpl, lang, args)
    _record(db, cand, kind, body, ok, data)
    if ok:
        log_activity(db, cand.id, "whatsapp_sent", kind=kind)
    return ok


def handle_inbound(db: Session, msg: dict) -> dict:
    """One inbound message -> action. Returns a small trace for logs/tests."""
    text, sender = msg.get("text") or "", msg.get("from") or ""
    m = CODE_RE.search(text)
    if m:
        cand = db.execute(select(Candidate).where(Candidate.whatsapp_code == m.group(1).upper())).scalar_one_or_none()
        if cand is None:
            return {"action": "unknown_code"}
        other = db.execute(select(Candidate).where(Candidate.whatsapp_number == sender, Candidate.id != cand.id)).scalars().all()
        for o in other:   # a number belongs to one account
            o.whatsapp_number, o.whatsapp_verified = None, False
        cand.whatsapp_number, cand.whatsapp_verified, cand.whatsapp_paused = sender, True, False
        cand.whatsapp_last_inbound_at, cand.whatsapp_code = now(), None
        db.add(Consent(candidate_id=cand.id, purpose="whatsapp", granted=True))
        log_activity(db, cand.id, "whatsapp_connected", number=sender)
        welcome = ("تم ربط واتساب بحسابك في وظيفتي ✅\nسنرسل لك ملخص الوظائف وطلبات الموافقة هنا.\n" + HELP["ar"]
                   if (cand.ui_lang or "ar") == "ar" else "WhatsApp is now linked to your Wazifati account ✅\n" + HELP["en"])
        reply(db, cand, welcome, "welcome")
        return {"action": "linked", "candidate_id": cand.id}
    cand = db.execute(select(Candidate).where(Candidate.whatsapp_number == sender, Candidate.whatsapp_verified.is_(True))).scalar_one_or_none()
    if cand is None:
        return {"action": "unknown_sender"}
    cand.whatsapp_last_inbound_at = now()
    cmd = parse_command(text)
    lang = cand.ui_lang or "ar"
    if cmd == "status":
        reply(db, cand, status_text(db, cand))
    elif cmd == "stop":
        cand.search_status = "paused"
        cand.whatsapp_paused = True
        log_activity(db, cand.id, "search_paused", by="whatsapp")
        reply(db, cand, "تم إيقاف البحث والرسائل. أرسل «ابدأ» للاستئناف." if lang == "ar" else "Search and messages paused. Send START to resume.", "status")
    elif cmd == "start":
        cand.whatsapp_paused = False
        if cand.search_status == "paused":
            cand.search_status = "active"
        reply(db, cand, "تم استئناف البحث ✅" if lang == "ar" else "Search resumed ✅", "status")
    elif cmd == "approve":
        from . import gmail_agent
        try:
            r = gmail_agent.approve(db, cand, all_pending=True)
            txt = (f"تم إرسال {r['sent']} طلب" + (f"، وتأجيل {r['skipped_quota']} بسبب الحد اليومي" if r["skipped_quota"] else "") + "."
                   if lang == "ar" else f"Sent {r['sent']} application(s)" + (f", {r['skipped_quota']} held by the daily limit" if r["skipped_quota"] else "") + ".")
        except PermissionError:
            txt = "اربط Gmail من لوحة التحكم أولاً." if lang == "ar" else "Connect Gmail in the dashboard first."
        reply(db, cand, txt, "status")
    else:
        reply(db, cand, HELP[lang], "status")
    db.flush()
    return {"action": cmd or "help", "candidate_id": cand.id}


def run(db: Session, cand: Candidate, pipeline_id: str | None = None, stats_in: dict | None = None) -> dict:
    """Pipeline step: one digest per run when there is something new."""
    from .common import agent_run
    with agent_run(db, "whatsapp_agent", cand.id, pipeline_id) as rec:
        if not (wa.configured() and cand.whatsapp_verified):
            rec.status, rec.stats = "skipped", {"reason": "not_connected"}
            return rec.stats
        st = stats_in or {}
        sent = []
        if st.get("qualified"):
            if notify(db, cand, "digest", count=st["qualified"], top=st.get("top_title") or "-"):
                sent.append("digest")
        pending = db.execute(select(func.count()).select_from(Outreach).where(Outreach.candidate_id == cand.id, Outreach.channel == "gmail",
                                                                              Outreach.status == "pending_approval")).scalar() or 0
        if pending and notify(db, cand, "approval", count=pending):
            sent.append("approval")
        rec.stats = {"sent": sent}
        return rec.stats
