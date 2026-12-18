"""End-to-end: Google sign-in -> upload Arabic CV -> set Jeddah -> start -> jobs discovered from fixtures -> matched ->
application prepared -> Gmail send (HTTP layer fixture) -> immutable tracker record -> reply detected."""
from __future__ import annotations

import base64
import email
import json

from sqlalchemy import select

from conftest import cv_bytes


def test_full_workflow(client, google_user, transport, db):
    h, cid = google_user
    # 1. CV
    r = client.post("/api/onboarding/cv", headers=h, files={"file": ("cv-ar.pdf", cv_bytes("cv-ar.pdf"), "application/pdf")})
    assert r.status_code == 200, r.text
    prof = r.json()["profile"]
    assert prof["lang"] == "ar" and "محاسب" in " ".join(prof["titles"])
    assert r.json()["missing"] == [] or all(q["key"] == "min_salary_sar" for q in r.json()["missing"])   # Saudi nationality in CV
    # 2. location
    r = client.post("/api/location", headers=h, json={"choice_id": "local:city:jeddah"})
    assert r.status_code == 200 and r.json()["location"]["city"] == "Jeddah"
    # 3. start (runs inline in tests)
    r = client.post("/api/search/start", headers=h, json={}, )
    assert r.status_code == 202, r.text
    pid = r.json()["pipeline_id"]
    st = client.get("/api/search/status", headers=h).json()
    assert st["pipeline"]["id"] == pid and st["pipeline"]["status"] in ("ok", "partial"), st
    steps = {s["agent"]: s for s in st["pipeline"]["steps"]}
    for a in ("location_intelligence", "company_research", "job_discovery", "google_search", "job_matching",
              "recruiter_finder", "application_writer", "gmail_agent"):
        assert a in steps and steps[a]["status"] in ("ok", "skipped"), (a, steps.get(a))
    assert steps["location_intelligence"]["stats"]["source"] == "osm"
    assert steps["job_discovery"]["stats"]["new"] > 0
    assert st["search_status"] == "active"
    # 4. jobs matched: Jeddah accountant roles rank high; London job filtered out
    jobs = client.get("/api/jobs", headers=h).json()
    titles = [i["job"]["title"] for i in jobs["items"]]
    assert "Accountant" in titles and "Junior Accountant" in titles
    assert all("London" not in (i["job"]["location"] or "") for i in jobs["items"])
    top = jobs["items"][0]
    assert top["match"]["score"] >= 55 and set(top["match"]["breakdown"]) == {"skills", "experience", "title", "location", "salary", "education", "eligibility"}
    stats = client.get("/api/dashboard/stats", headers=h).json()
    assert stats["jobs_discovered"] >= 3 and stats["jobs_qualified"] >= 2 and stats["verified_contacts"] >= 1
    # 5. applications prepared; the Red Sea careers-page job goes by email to its published HR inbox
    apps = client.get("/api/applications", headers=h).json()["items"]
    assert apps, "no applications prepared"
    redsea = next(a for a in apps if a["job"]["company_name"].startswith("Red Sea"))
    assert redsea["route"] == "email" and redsea["status"] == "prepared"
    assert redsea["lang"] == "en" and "Junior Accountant" in redsea["cover_letter"]["content"]
    assert redsea["claim_check"]["ok"] is True
    # 6. approval queue -> one-tap approve -> Gmail API send (fixture)
    ap = client.get("/api/approvals", headers=h).json()
    assert ap["gmail_connected"] and ap["daily_cap"] == 20
    item = next(i for i in ap["items"] if i["to"] == "careers@redsea-trading.sa")
    r = client.post("/api/approvals/approve", headers={**h, "Idempotency-Key": "k1"}, json={"all": True})
    assert r.status_code == 200 and r.json()["sent"] >= 1, r.text
    again = client.post("/api/approvals/approve", headers={**h, "Idempotency-Key": "k1"}, json={"all": True})
    assert again.json() == r.json()
    sends = [q for q in transport.requests if q.url.path.endswith("/messages/send")]
    assert len(sends) == r.json()["sent"]
    raw = json.loads(sends[0].content)["raw"]
    msg = email.message_from_bytes(base64.urlsafe_b64decode(raw))
    assert msg["To"] == "careers@redsea-trading.sa" and sends[0].headers["authorization"] == "Bearer ya29.test-access"
    assert any(p.get_filename() == "cv-ar.pdf" for p in msg.walk())
    # 7. tracker: immutable submission
    d = client.get(f"/api/applications/{redsea['id']}", headers=h).json()
    assert d["status"] == "submitted" and d["submitted_snapshot"]["email"]["to"] == "careers@redsea-trading.sa"
    assert len(d["submission_sha256"]) == 64
    r = client.post(f"/api/applications/{redsea['id']}/submitted", headers=h, json={"route": "manual"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_submitted"
    from app.models import Submission
    sub = db.execute(select(Submission).where(Submission.application_id == redsea["id"])).scalar_one()
    sub.route = "tampered"
    import pytest
    with pytest.raises(ValueError):
        db.flush()
    db.rollback()
    # 8. reply monitoring classifies the recruiter's Arabic reply as an interview
    from app.agents import gmail_agent
    from app.models import Candidate, Connection, Permission
    conn = db.execute(select(Connection).where(Connection.candidate_id == cid)).scalar_one()
    conn.scopes = conn.scopes + ["https://www.googleapis.com/auth/gmail.readonly"]
    db.get(Permission, cid).reply_monitoring = True
    db.commit()
    res = gmail_agent.check_replies(db, db.get(Candidate, cid))
    db.commit()
    assert res["interview"] == 1
    assert client.get(f"/api/applications/{redsea['id']}", headers=h).json()["status"] == "interview"
    assert client.get("/api/interviews", headers=h).json()["items"][0]["source"] == "gmail"
    kinds = [a["kind"] for a in client.get("/api/dashboard/activity", headers=h).json()["items"]]
    for k in ("cv_parsed", "location_set", "search_started", "jobs_discovered", "email_sent", "application_submitted", "interview_detected"):
        assert k in kinds, k
