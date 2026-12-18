"""Queue fallback, readiness, migrations, LLM-backed CV parse, no-keys operation, security helpers, logging."""
from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
from pathlib import Path

import pytest

from conftest import cv_bytes

BACKEND = Path(__file__).resolve().parent.parent


def test_enqueue_falls_back_to_thread_without_redis(setenv, monkeypatch):
    setenv(RUN_JOBS_INLINE="false", REDIS_URL="redis://127.0.0.1:1/0")
    from app import jobqueue
    jobqueue._redis = None
    ran = []
    import app.agents.orchestrator as orch
    monkeypatch.setattr(orch, "run_pipeline", lambda pid: ran.append(pid))
    assert jobqueue.redis_ok() is False
    assert jobqueue.enqueue_pipeline("abc") == "thread"
    import time
    for _ in range(50):
        if ran:
            break
        time.sleep(0.02)
    assert ran == ["abc"]
    jobqueue._redis = None


def test_ready_reports_redis_down(client, setenv):
    setenv(RUN_JOBS_INLINE="false", REDIS_URL="redis://127.0.0.1:1/0")
    from app import jobqueue
    jobqueue._redis = None
    r = client.get("/api/health/ready")
    assert r.status_code == 200 and r.json()["redis"] == "error" and r.json()["status"] == "degraded"
    jobqueue._redis = None


def test_worker_and_scheduler_modules_import():
    import app.scheduler as s
    import app.worker as w
    assert callable(w.main) and callable(s.main)


@pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL", "").startswith("postgresql"), reason="needs PostgreSQL")
def test_alembic_upgrade_matches_models():
    import psycopg
    base = os.environ["TEST_DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://")
    admin = base.rsplit("/", 1)[0] + "/postgres"
    with psycopg.connect(admin, autocommit=True) as c:
        c.execute("DROP DATABASE IF EXISTS wazifati_alembic_test")
        c.execute("CREATE DATABASE wazifati_alembic_test")
    url = os.environ["TEST_DATABASE_URL"].rsplit("/", 1)[0] + "/wazifati_alembic_test"
    env = {**os.environ, "DATABASE_URL": url}
    up = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert up.returncode == 0, up.stderr
    chk = subprocess.run([sys.executable, "-m", "alembic", "check"], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert chk.returncode == 0 and "No new upgrade operations" in (chk.stdout + chk.stderr), chk.stdout + chk.stderr
    down = subprocess.run([sys.executable, "-m", "alembic", "downgrade", "base"], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert down.returncode == 0, down.stderr


def test_cv_parse_with_llm_is_evidence_checked(setenv, override):
    setenv(GEMINI_API_KEY="g-key")
    from app import http
    http.fixture_transport().overrides.insert(0, {"method": "POST", "match": r"chat/completions", "body": {"choices": [{"message": {"content": json.dumps({
        "name": "SARA AL-QAHTANI", "skills": ["Python", "Kubernetes", "SQL"], "titles": ["Data Analyst", "Software Engineer"],
        "employers": ["King Saud University", "Google"], "degree_level": "bachelor"})}}]}})
    from app.agents import cv_parser
    r = cv_parser.run("cv-en.txt", cv_bytes("cv-en.txt"))
    p = r["profile"]
    assert r["parser"] == "llm"
    assert "Python" in p["skills"] and "Kubernetes" not in p["skills"]          # not in the CV text
    assert "Google" not in p["employers"]
    assert "Software Engineer" in p.get("titles_derived", [])                    # translated/derived, flagged


def test_llm_provider_rotation(setenv):
    setenv(GEMINI_API_KEY="g", GROQ_API_KEY="q")
    from app import http, llm
    t = http.fixture_transport()
    t.overrides[:] = [{"method": "POST", "match": r"generativelanguage", "status": 429, "body": {"error": "rate"}},
                      {"method": "POST", "match": r"api\.groq\.com/openai/v1/chat/completions", "body": {"choices": [{"message": {"content": "{\"ok\": 1}"}}]}}]
    assert llm.chat_json("s", "u") == {"ok": 1}
    assert llm._cooldown["gemini"] > 0
    assert llm._extract_json("```json\n{\"a\": 2}\n```") == {"a": 2}


def test_pipeline_runs_with_no_optional_keys(client, setenv):
    """Free fallbacks only: no SearXNG, no Maps, no LLM, no WhatsApp, no Google."""
    setenv(SEARXNG_URL="", WHATSAPP_TOKEN="", GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET="")
    r = client.post("/api/auth/guest", json={})
    h = {"Authorization": "Bearer " + r.json()["token"]}
    client.cookies.clear()
    client.post("/api/onboarding/cv", headers=h, files={"file": ("cv-en.pdf", cv_bytes("cv-en.pdf"), "application/pdf")})
    client.post("/api/location", headers=h, json={"choice_id": "local:city:riyadh"})
    assert client.post("/api/search/start", headers=h).status_code == 202
    st = client.get("/api/search/status", headers=h).json()["pipeline"]
    steps = {s["agent"]: s["status"] for s in st["steps"]}
    assert st["status"] == "ok" and steps["google_search"] == "skipped" and steps["whatsapp_agent"] == "skipped"
    jobs = client.get("/api/jobs", headers=h).json()["items"]
    assert any(i["job"]["title"] == "Data Analyst" for i in jobs)
    apps = client.get("/api/applications", headers=h).json()["items"]
    assert apps and all(a["cover_letter"]["generator"] == "template" for a in apps)


def test_security_helpers():
    from app.security import decrypt, encrypt, issue_session, read_session, sign_state, verify_meta_signature, verify_state
    assert decrypt(encrypt("secret")) == "secret" and decrypt("garbage") is None
    tok = issue_session("abc", 3)
    assert read_session(tok)["sub"] == "abc" and read_session(tok + "x") is None
    st = sign_state('{"a":1}')
    assert verify_state(st) == '{"a":1}' and verify_state(st[:-4] + "AAAA") is None
    from conftest import meta_sign
    assert verify_meta_signature(b"{}", meta_sign(b"{}")) and not verify_meta_signature(b"{}", "sha256=00")


def test_unsigned_webhook_rejected_without_app_secret(client, setenv):
    setenv(WHATSAPP_APP_SECRET="")
    assert client.post("/api/webhooks/whatsapp", content=b"{}").status_code == 401


def test_textutil():
    from app.textutil import normalize_phone, parse_date, years_of_experience
    assert normalize_phone("٠٥٠١٢٣٤٥٦٧") == "+966501234567" and normalize_phone("00971501234567") == "+971501234567"
    assert parse_date("رمضان 1445").year == 2024 and parse_date("May 2021").month == 5
    assert years_of_experience(["Jan 2020 - Jan 2022"]) == 2.0


def test_json_logging(capsys):
    from app.logging_setup import JsonFormatter
    rec = logging.LogRecord("wazifati.test", logging.INFO, __file__, 1, "hello", None, None)
    rec.pipeline_id = "p1"
    out = json.loads(JsonFormatter().format(rec))
    assert out["msg"] == "hello" and out["pipeline_id"] == "p1" and out["level"] == "INFO"


def test_alembic_upgrade_on_sqlite(tmp_path):
    """Local dev path in the README: `alembic upgrade head` on SQLite (no pgvector extension there)."""
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{tmp_path}/alembic.db"}
    up = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert up.returncode == 0, up.stderr
    import sqlite3
    n = sqlite3.connect(f"{tmp_path}/alembic.db").execute("select count(*) from sqlite_master where type='table'").fetchone()[0]
    assert n >= 20
