"""Google OAuth sign-in (+ Gmail grants), guest accounts, Chrome-extension token exchange and pairing."""
from __future__ import annotations

import datetime as dt
import json
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..integrations import google
from ..models import Candidate, Connection, Consent, Permission, now
from ..quotas import log_activity
from ..security import issue_session, short_code, sign_state, verify_state
from .deps import COOKIE, ApiError, current_user, is_admin, optional_user
from .serializers import me_out

router = APIRouter(prefix="/auth", tags=["auth"])


def set_cookie(resp: Response, token: str) -> None:
    resp.set_cookie(COOKIE, token, httponly=True, samesite="lax", secure=get_settings().cookie_secure, max_age=30 * 86400, path="/")


def _safe_next(n: str | None) -> str:
    return n if n and n.startswith("/") and not n.startswith("//") else "/"


def _new_candidate(db: Session, **kw) -> Candidate:
    c = Candidate(**kw)
    db.add(c)
    db.flush()
    db.add(Permission(candidate_id=c.id))
    db.flush()
    return c


@router.get("/google/start")
def google_start(request: Request, want: str = "login", next: str = "/", format: str = "redirect",
                 me: Candidate | None = Depends(optional_user)):
    s = get_settings()
    if not s.features["google_login"]:
        raise ApiError(503, "feature_disabled", "Google sign-in is not configured by the operator")
    if want not in ("login", "gmail", "gmail_read"):
        raise ApiError(422, "validation_error", "want must be login|gmail|gmail_read")
    if want == "gmail_read" and not s.gmail_readonly_enabled:
        want = "gmail"
    state = sign_state(json.dumps({"w": want, "n": _safe_next(next), "c": me.id if me else None}))
    url = google.auth_url(state, want)
    return {"url": url} if format == "json" else RedirectResponse(url, status_code=302)


@router.get("/google/callback")
def google_callback(request: Request, code: str | None = None, state: str | None = None, error: str | None = None,
                    db: Session = Depends(get_db)):
    raw = verify_state(state or "")
    if error or not code or raw is None:
        return RedirectResponse(f"/?auth_error={quote(error or 'invalid_state')}", status_code=302)
    st = json.loads(raw)
    tok = google.exchange_code(code)
    if not tok or not tok.get("access_token"):
        return RedirectResponse("/?auth_error=token_exchange_failed", status_code=302)
    info = google.userinfo(tok["access_token"]) or {}
    sub, email = info.get("sub"), (info.get("email") or "").lower() or None
    if not sub:
        return RedirectResponse("/?auth_error=userinfo_failed", status_code=302)
    cand = db.execute(select(Candidate).where(Candidate.google_sub == sub)).scalar_one_or_none()
    if cand is None and st.get("c"):
        linked = db.get(Candidate, st["c"])
        if linked is not None and linked.google_sub is None:
            cand = linked
            cand.google_sub, cand.is_guest = sub, False
    if cand is None:
        cand = _new_candidate(db, google_sub=sub, email=email, display_name=info.get("name"), ui_lang="ar")
    cand.email = email or cand.email
    cand.display_name = cand.display_name or info.get("name")
    conn = db.execute(select(Connection).where(Connection.candidate_id == cand.id, Connection.provider == "google")).scalar_one_or_none()
    if conn is None:
        conn = Connection(candidate_id=cand.id, provider="google", scopes=[])
        db.add(conn)
    conn.account_email, conn.status = email, "active"
    google.store_tokens(conn, tok)
    if google.SCOPE_SEND in (conn.scopes or []):
        db.add(Consent(candidate_id=cand.id, purpose="gmail_send", granted=True))
    if google.SCOPE_READ in (conn.scopes or []):
        db.add(Consent(candidate_id=cand.id, purpose="gmail_read", granted=True))
    db.commit()
    resp = RedirectResponse(_safe_next(st.get("n")), status_code=302)
    set_cookie(resp, issue_session(cand.id, cand.token_version))
    return resp


@router.post("/guest")
def guest(response: Response, body: dict | None = None, db: Session = Depends(get_db)):
    if not get_settings().allow_guest:
        raise ApiError(503, "feature_disabled", "Guest accounts are disabled by the operator")
    lang = (body or {}).get("lang") if isinstance(body, dict) else None
    cand = _new_candidate(db, is_guest=True, ui_lang=lang if lang in ("ar", "en") else "ar")
    db.commit()
    token = issue_session(cand.id, cand.token_version)
    set_cookie(response, token)
    return {"token": token, "candidate": me_out(db, cand)}


@router.post("/extension/token")
def extension_token(body: dict, db: Session = Depends(get_db)):
    s = get_settings()
    at = (body or {}).get("google_access_token")
    if not at:
        raise ApiError(422, "validation_error", "google_access_token required")
    if not (s.google_extension_client_id or s.google_client_id):
        raise ApiError(503, "feature_disabled", "Google sign-in is not configured by the operator")
    info = google.tokeninfo(at)
    allowed = {x for x in (s.google_extension_client_id, s.google_client_id) if x}
    if not info or (info.get("aud") not in allowed and info.get("azp") not in allowed) or not info.get("sub"):
        raise ApiError(401, "unauthorized", "Google token rejected")
    cand = db.execute(select(Candidate).where(Candidate.google_sub == info["sub"])).scalar_one_or_none()
    if cand is None:
        cand = _new_candidate(db, google_sub=info["sub"], email=(info.get("email") or "").lower() or None, ui_lang="ar")
    db.commit()
    return {"token": issue_session(cand.id, cand.token_version, days=90, kind="extension"), "candidate": me_out(db, cand)}


@router.post("/extension/pair")
def extension_pair(me: Candidate = Depends(current_user), db: Session = Depends(get_db)):
    me.pairing_code = short_code(6)
    me.pairing_expires_at = now() + dt.timedelta(minutes=10)
    db.commit()
    return {"code": me.pairing_code, "expires_at": me.pairing_expires_at.isoformat()}


@router.post("/extension/exchange")
def extension_exchange(body: dict, db: Session = Depends(get_db)):
    code = str((body or {}).get("code") or "").strip().upper()
    if len(code) != 6:
        raise ApiError(422, "validation_error", "code must be 6 characters")
    cand = db.execute(select(Candidate).where(Candidate.pairing_code == code)).scalar_one_or_none()
    exp = cand.pairing_expires_at if cand else None
    if exp is not None and exp.tzinfo is None:
        exp = exp.replace(tzinfo=dt.timezone.utc)
    if cand is None or exp is None or exp < now():
        raise ApiError(404, "not_found", "Code not found or expired")
    cand.pairing_code, cand.pairing_expires_at = None, None
    log_activity(db, cand.id, "extension_paired")
    db.commit()
    return {"token": issue_session(cand.id, cand.token_version, days=90, kind="extension"), "candidate": me_out(db, cand)}


@router.post("/logout")
def logout(response: Response, body: dict | None = None, me: Candidate | None = Depends(optional_user), db: Session = Depends(get_db)):
    if me is not None and isinstance(body, dict) and body.get("all_devices"):
        me.token_version += 1
        db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


me_router = APIRouter(tags=["me"])


@me_router.get("/me")
def get_me(request: Request, me: Candidate = Depends(current_user), db: Session = Depends(get_db)):
    return me_out(db, me, is_admin(request, me))


@me_router.patch("/me")
def patch_me(body: dict, request: Request, me: Candidate = Depends(current_user), db: Session = Depends(get_db)):
    if "ui_lang" in body:
        if body["ui_lang"] not in ("ar", "en"):
            raise ApiError(422, "validation_error", "ui_lang must be ar or en", fields=["ui_lang"])
        me.ui_lang = body["ui_lang"]
    if "display_name" in body:
        me.display_name = str(body["display_name"] or "")[:200] or None
    db.commit()
    return me_out(db, me, is_admin(request, me))
