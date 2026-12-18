"""Google OAuth 2.0 (web server flow) + Gmail API.

Scopes: openid email profile (sign-in) + gmail.send (sensitive) and, only when the operator enables reply
monitoring AND the user opts in, gmail.readonly (restricted -> CASA assessment for production).
Refresh tokens are stored Fernet-encrypted in `connections`."""
from __future__ import annotations

import base64
import datetime as dt
from email.message import EmailMessage
from email.utils import formataddr
from urllib.parse import urlencode

from .. import http
from ..config import get_settings
from ..security import decrypt, encrypt

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me"

SCOPE_LOGIN = ["openid", "email", "profile"]
SCOPE_SEND = "https://www.googleapis.com/auth/gmail.send"
SCOPE_READ = "https://www.googleapis.com/auth/gmail.readonly"


def redirect_uri() -> str:
    return get_settings().public_url.rstrip("/") + "/api/auth/google/callback"


def auth_url(state: str, want: str = "gmail") -> str:
    scopes = list(SCOPE_LOGIN)
    if want in ("gmail", "gmail_read"):
        scopes.append(SCOPE_SEND)
    if want == "gmail_read":
        scopes.append(SCOPE_READ)
    q = {"client_id": get_settings().google_client_id, "redirect_uri": redirect_uri(), "response_type": "code",
         "scope": " ".join(scopes), "state": state, "access_type": "offline", "include_granted_scopes": "true",
         "prompt": "consent" if want != "login" else "select_account"}
    return f"{AUTH_URL}?{urlencode(q)}"


def exchange_code(code: str) -> dict | None:
    s = get_settings()
    r = http.post(TOKEN_URL, data={"code": code, "client_id": s.google_client_id, "client_secret": s.google_client_secret,
                                   "redirect_uri": redirect_uri(), "grant_type": "authorization_code"})
    return r.json() if r is not None and r.status_code == 200 else None


def userinfo(access_token: str) -> dict | None:
    r = http.get(USERINFO_URL, headers={"Authorization": f"Bearer {access_token}"})
    return r.json() if r is not None and r.status_code == 200 else None


def store_tokens(conn, tok: dict) -> None:
    if tok.get("refresh_token"):
        conn.refresh_token_enc = encrypt(tok["refresh_token"])
    conn.access_token_enc = encrypt(tok.get("access_token"))
    conn.expires_at = dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=int(tok.get("expires_in", 3600)) - 60)
    if tok.get("scope"):
        conn.scopes = sorted(set((conn.scopes or []) + tok["scope"].split()))


def access_token(conn) -> str | None:
    if conn is None or conn.status != "active":
        return None
    exp = conn.expires_at
    if exp is not None and exp.tzinfo is None:
        exp = exp.replace(tzinfo=dt.timezone.utc)
    if conn.access_token_enc and exp and exp > dt.datetime.now(dt.timezone.utc):
        return decrypt(conn.access_token_enc)
    rt = decrypt(conn.refresh_token_enc)
    if not rt:
        return None
    s = get_settings()
    r = http.post(TOKEN_URL, data={"client_id": s.google_client_id, "client_secret": s.google_client_secret,
                                   "refresh_token": rt, "grant_type": "refresh_token"})
    if r is None or r.status_code != 200:
        if r is not None and r.status_code in (400, 401):
            conn.status = "revoked"
        return None
    store_tokens(conn, r.json())
    return decrypt(conn.access_token_enc)


def revoke(conn) -> None:
    tok = decrypt(conn.refresh_token_enc) or decrypt(conn.access_token_enc)
    if tok:
        http.post(REVOKE_URL, data={"token": tok})


def build_mime(sender_name: str, sender_email: str, to: str, subject: str, body: str,
               attachment: tuple[str, bytes, str] | None = None) -> str:
    m = EmailMessage()
    m["From"] = formataddr((sender_name, sender_email)) if sender_name else sender_email
    m["To"] = to
    m["Subject"] = subject
    m.set_content(body)
    if attachment:
        name, data, mime = attachment
        maintype, subtype = mime.split("/", 1)
        m.add_attachment(data, maintype=maintype, subtype=subtype, filename=name)
    return base64.urlsafe_b64encode(m.as_bytes()).decode()


def send(token: str, raw_b64: str) -> tuple[bool, dict]:
    r = http.post(f"{GMAIL}/messages/send", json={"raw": raw_b64}, headers={"Authorization": f"Bearer {token}"})
    if r is None:
        return False, {"error": "network"}
    try:
        data = r.json()
    except ValueError:
        data = {"error": r.text[:200]}
    return r.status_code == 200, data


def list_recent(token: str, query: str, max_results: int = 20) -> list[dict]:
    r = http.get(f"{GMAIL}/messages", params={"q": query, "maxResults": max_results}, headers={"Authorization": f"Bearer {token}"})
    if r is None or r.status_code != 200:
        return []
    out = []
    for m in r.json().get("messages", []):
        d = http.get_json(f"{GMAIL}/messages/{m['id']}", params={"format": "metadata", "metadataHeaders": ["From", "Subject"]},
                          headers={"Authorization": f"Bearer {token}"})
        if not d:
            continue
        hdr = {h["name"].lower(): h["value"] for h in (d.get("payload") or {}).get("headers", [])}
        out.append({"id": d.get("id"), "thread_id": d.get("threadId"), "from": hdr.get("from", ""), "subject": hdr.get("subject", ""),
                    "snippet": d.get("snippet", "")})
    return out


TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


def tokeninfo(access_token: str) -> dict | None:
    """Validate an access token minted for the Chrome extension (chrome.identity.getAuthToken)."""
    r = http.get(TOKENINFO_URL, params={"access_token": access_token})
    if r is None or r.status_code != 200:
        return None
    try:
        return r.json()
    except ValueError:
        return None
