"""Encryption at rest (Fernet) for OAuth tokens, and stateless JWT sessions with revocation."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import secrets

import jwt
from cryptography.fernet import Fernet, InvalidToken

from .config import get_settings


def _fernet() -> Fernet:
    s = get_settings()
    key = s.fernet_key
    if not key:
        # dev fallback derived from SECRET_KEY so the app boots; production MUST set FERNET_KEY
        key = base64.urlsafe_b64encode(hashlib.sha256(("fernet:" + s.secret_key).encode()).digest()).decode()
    return Fernet(key.encode() if isinstance(key, str) else key)


def encrypt(plain: str | None) -> str | None:
    if plain is None:
        return None
    return _fernet().encrypt(plain.encode()).decode()


def decrypt(token: str | None) -> str | None:
    if not token:
        return None
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return None


def issue_session(candidate_id: str, token_version: int, days: int = 30, kind: str = "user") -> str:
    s = get_settings()
    now = dt.datetime.now(dt.timezone.utc)
    payload = {"sub": candidate_id, "tv": token_version, "kind": kind, "iat": int(now.timestamp()),
               "exp": int((now + dt.timedelta(days=days)).timestamp())}
    return jwt.encode(payload, s.secret_key, algorithm="HS256")


def read_session(token: str) -> dict | None:
    try:
        return jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def sign_state(data: str) -> str:
    """Signed OAuth `state` (CSRF protection) without server storage."""
    nonce = secrets.token_urlsafe(8)
    raw = f"{data}|{nonce}"
    sig = hmac.new(get_settings().secret_key.encode(), raw.encode(), hashlib.sha256).hexdigest()[:32]
    return base64.urlsafe_b64encode(f"{raw}|{sig}".encode()).decode()


def verify_state(state: str) -> str | None:
    try:
        raw = base64.urlsafe_b64decode(state.encode()).decode()
        data, nonce, sig = raw.rsplit("|", 2)
    except Exception:
        return None
    good = hmac.new(get_settings().secret_key.encode(), f"{data}|{nonce}".encode(), hashlib.sha256).hexdigest()[:32]
    return data if hmac.compare_digest(good, sig) else None


def verify_meta_signature(body: bytes, header: str | None) -> bool:
    secret = get_settings().whatsapp_app_secret
    if not secret:
        return False   # without an app secret no webhook can be trusted
    if not header or not header.startswith("sha256="):
        return False
    good = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(good, header[7:])


def short_code(n: int = 6) -> str:
    alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
    return "".join(secrets.choice(alphabet) for _ in range(n))
