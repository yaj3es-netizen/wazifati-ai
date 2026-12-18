"""Test harness: every outbound HTTP call is served from tests/fixtures/http (no network).
DB: TEST_DATABASE_URL (PostgreSQL + pgvector recommended) or a temporary SQLite file."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import tempfile
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
FIX = HERE / "fixtures"
_tmp = tempfile.mkdtemp(prefix="wz-test-")

BASE_ENV = {
    "DATABASE_URL": os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.db",
    "HTTP_FIXTURES_DIR": str(FIX / "http"),
    "RUN_JOBS_INLINE": "true",
    "RETRY_BACKOFF_SECONDS": "0",
    "SECRET_KEY": "test-secret-key-0123456789abcdef0123456789",
    "PUBLIC_URL": "http://testserver",
    "GOOGLE_CLIENT_ID": "web-client.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "test-secret",
    "GOOGLE_EXTENSION_CLIENT_ID": "ext-client.apps.googleusercontent.com",
    "SEARXNG_URL": "http://searxng.test",
    "WHATSAPP_TOKEN": "EAAG-test",
    "WHATSAPP_PHONE_NUMBER_ID": "123456789012345",
    "WHATSAPP_BUSINESS_NUMBER": "966500000000",
    "WHATSAPP_VERIFY_TOKEN": "verify-me",
    "WHATSAPP_APP_SECRET": "app-secret",
    "ADMIN_EMAILS": "operator@wazifati.test",
    "ADMIN_TOKEN": "admin-token-123",
    "LOG_JSON": "false",
    "LOG_LEVEL": "WARNING",
}
# keys that must be absent so free fallbacks are exercised unless a test sets them
UNSET = ["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "GOOGLE_MAPS_API_KEY", "HUNTER_API_KEY", "APOLLO_API_KEY",
         "BRAVE_SEARCH_API_KEY", "GOOGLE_CSE_API_KEY", "GOOGLE_CSE_CX", "REDIS_URL"]
for k, v in BASE_ENV.items():
    os.environ[k] = v
for k in UNSET:
    os.environ.pop(k, None)


def _reset():
    from app import config, db, http, llm
    from app.agents import job_discovery
    config.reset_settings_cache()
    http.reset_client()
    llm._cooldown.clear()
    job_discovery.curated_boards.cache_clear()
    from app.integrations import maps
    maps._nom_cache.clear()
    maps._overpass_cache.clear()
    maps._overpass_down.clear()
    return db


@pytest.fixture(scope="session", autouse=True)
def _schema():
    db = _reset()
    db.reset_engine()
    from app.db import Base, create_all, engine
    eng = engine()
    if eng.dialect.name == "postgresql":
        Base.metadata.drop_all(eng)
    create_all()
    yield
    db.reset_engine()


def _truncate():
    from app.db import Base, engine
    eng = engine()
    with eng.begin() as c:
        if eng.dialect.name == "postgresql":
            names = ", ".join(t.name for t in Base.metadata.sorted_tables)
            c.exec_driver_sql(f"TRUNCATE {names} RESTART IDENTITY CASCADE")
        else:
            for t in reversed(Base.metadata.sorted_tables):
                c.execute(t.delete())


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k, v in BASE_ENV.items():
        monkeypatch.setenv(k, v)
    for k in UNSET:
        monkeypatch.delenv(k, raising=False)
    _reset()
    _truncate()
    yield
    _reset()


@pytest.fixture
def setenv(monkeypatch):
    """setenv(KEY=value, ...) then reset caches so get_settings() sees it."""
    def _set(**kw):
        for k, v in kw.items():
            if v is None:
                monkeypatch.delenv(k, raising=False)
            else:
                monkeypatch.setenv(k, str(v))
        _reset()
    return _set


@pytest.fixture
def db():
    from app.db import SessionLocal
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import create_app
    with TestClient(create_app()) as c:
        yield c


@pytest.fixture
def transport():
    from app import http
    return http.fixture_transport()


@pytest.fixture
def override(transport):
    """override(match_regex, body=..., status=200, method='GET') - consulted before index.json for this test."""
    def _o(match, body=None, status=200, method="GET", content_type=None):
        r = {"method": method, "match": match, "status": status}
        if body is not None:
            r["body"] = body
        if content_type:
            r["content_type"] = content_type
        transport.overrides.insert(0, r)
    yield _o
    transport.overrides.clear()


def cv_bytes(name: str) -> bytes:
    return (FIX / name).read_bytes()


@pytest.fixture
def user(client):
    """A guest account with a Bearer token; returns (headers, candidate_id)."""
    r = client.post("/api/auth/guest", json={"lang": "ar"})
    assert r.status_code == 200, r.text
    tok = r.json()["token"]
    assert "wz_session" in r.cookies
    client.cookies.clear()   # tests use the Bearer token
    return {"Authorization": f"Bearer {tok}"}, r.json()["candidate"]["id"]


@pytest.fixture
def onboarded(client, user):
    """Arabic accountant CV uploaded + Jeddah selected."""
    h, cid = user
    r = client.post("/api/onboarding/cv", headers=h, files={"file": ("cv-ar.pdf", cv_bytes("cv-ar.pdf"), "application/pdf")})
    assert r.status_code == 200, r.text
    r = client.post("/api/location", headers=h, json={"choice_id": "local:city:jeddah", "radius_km": 25})
    assert r.status_code == 200, r.text
    return h, cid


@pytest.fixture
def google_user(client):
    """Signed in through the Google OAuth callback (fixtures for token + userinfo) with gmail.send granted."""
    r = client.get("/api/auth/google/start", params={"want": "gmail", "format": "json"})
    from urllib.parse import parse_qs, urlparse
    state = parse_qs(urlparse(r.json()["url"]).query)["state"][0]
    r = client.get("/api/auth/google/callback", params={"code": "4/test-code", "state": state}, follow_redirects=False)
    assert r.status_code == 302, r.text
    tok = r.cookies.get("wz_session") or client.cookies.get("wz_session")
    client.cookies.clear()
    from app.security import read_session
    return {"Authorization": f"Bearer {tok}"}, read_session(tok)["sub"]


def meta_sign(body: bytes, secret: str = "app-secret") -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def wa_payload(sender: str, text: str) -> bytes:
    return json.dumps({"object": "whatsapp_business_account", "entry": [{"id": "1", "changes": [{"field": "messages", "value": {
        "messaging_product": "whatsapp", "metadata": {"phone_number_id": "123456789012345"},
        "messages": [{"from": sender.lstrip("+"), "id": "wamid.in1", "timestamp": "1765000000", "type": "text", "text": {"body": text}}]}}]}]},
        ensure_ascii=False).encode()
