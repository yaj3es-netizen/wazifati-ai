"""Shared API plumbing: error envelope, auth dependencies, CSRF, idempotency, serializers."""
from __future__ import annotations

import hmac

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import Candidate, IdempotencyKey, Permission
from ..security import read_session

COOKIE = "wz_session"


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str = "", **extra):
        self.status, self.code, self.message, self.extra = status, code, message or code.replace("_", " "), extra


def _token(request: Request) -> tuple[str | None, str]:
    h = request.headers.get("authorization") or ""
    if h.lower().startswith("bearer "):
        return h[7:].strip(), "bearer"
    c = request.cookies.get(COOKIE)
    return (c, "cookie") if c else (None, "none")


def optional_user(request: Request, db: Session = Depends(get_db)) -> Candidate | None:
    tok, how = _token(request)
    if not tok:
        return None
    data = read_session(tok)
    if not data:
        return None
    cand = db.get(Candidate, data.get("sub"))
    if cand is None or cand.token_version != data.get("tv"):
        return None
    if how == "cookie" and request.method not in ("GET", "HEAD", "OPTIONS") and not request.headers.get("x-requested-with"):
        raise ApiError(403, "csrf_header_missing", "Send the X-Requested-With header on cookie-authenticated writes")
    request.state.auth_kind = data.get("kind", "user")
    return cand


def current_user(cand: Candidate | None = Depends(optional_user)) -> Candidate:
    if cand is None:
        raise ApiError(401, "unauthorized", "Sign in required")
    return cand


def is_admin(request: Request, cand: Candidate | None) -> bool:
    s = get_settings()
    tok = request.headers.get("x-admin-token")
    if s.admin_token and tok and hmac.compare_digest(tok, s.admin_token):
        return True
    return bool(cand and cand.email and cand.email.lower() in s.admin_email_set and not cand.is_guest)


def admin_user(request: Request, cand: Candidate | None = Depends(optional_user)) -> Candidate | None:
    if not is_admin(request, cand):
        raise ApiError(403, "forbidden", "Operator access only")
    return cand


def permissions(db: Session, cand: Candidate) -> Permission:
    p = db.get(Permission, cand.id)
    if p is None:
        p = Permission(candidate_id=cand.id)
        db.add(p)
        db.flush()
    return p


class Idempotency:
    """Usage: idem = Idempotency(request, db, owner, "search_start"); if idem.cached: return idem.cached ... idem.store(resp)"""

    def __init__(self, request: Request, db: Session, owner: str, endpoint: str):
        self.key = (request.headers.get("idempotency-key") or "").strip()[:80]
        self.db, self.owner, self.endpoint = db, owner, endpoint
        self.cached = None
        if self.key:
            row = db.execute(select(IdempotencyKey).where(IdempotencyKey.owner == owner, IdempotencyKey.endpoint == endpoint,
                                                          IdempotencyKey.key == self.key)).scalar_one_or_none()
            if row:
                self.cached = row.response

    def store(self, response: dict, status: int = 200) -> dict:
        if self.key:
            self.db.add(IdempotencyKey(owner=self.owner, endpoint=self.endpoint, key=self.key, response=response, status_code=status))
            self.db.flush()
        return response


def page(limit: int | None, offset: int | None) -> tuple[int, int]:
    return max(1, min(int(limit or 50), 200)), max(0, int(offset or 0))
