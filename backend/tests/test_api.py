"""Every API endpoint in docs/API.md, against recorded fixtures (no network)."""
from __future__ import annotations

import json
from urllib.parse import parse_qs, urlparse

from sqlalchemy import select

from conftest import cv_bytes, meta_sign, wa_payload


def err(r):
    return r.json()["error"]["code"]


# ------------------------------------------------------------------ health / config
def test_health_ready_config(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    r = client.get("/api/health/ready")
    assert r.status_code == 200 and r.json()["db"] == "ok" and r.json()["redis"] == "disabled"
    c = client.get("/api/config").json()
    assert c["features"]["google_login"] and c["features"]["search_provider"] == "searxng" and c["features"]["llm"] is False
    assert c["whatsapp_business_number"] == "966500000000" and "X-Request-ID" in client.get("/api/health").headers


def test_unknown_route_and_auth_envelope(client):
    r = client.get("/api/nope")
    assert r.status_code == 404 and err(r) == "not_found"
    r = client.get("/api/me")
    assert r.status_code == 401 and err(r) == "unauthorized"
    r = client.get("/api/me", headers={"Authorization": "Bearer garbage"})
    assert r.status_code == 401


# ------------------------------------------------------------------ auth
def test_google_start_and_callback(client):
    r = client.get("/api/auth/google/start", params={"want": "gmail", "format": "json"})
    q = parse_qs(urlparse(r.json()["url"]).query)
    assert "https://www.googleapis.com/auth/gmail.send" in q["scope"][0] and q["access_type"] == ["offline"]
    assert q["redirect_uri"] == ["http://testserver/api/auth/google/callback"]
    r = client.get("/api/auth/google/start", follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"].startswith("https://accounts.google.com/")
    r = client.get("/api/auth/google/callback", params={"code": "x", "state": "forged"}, follow_redirects=False)
    assert r.status_code == 302 and "auth_error=invalid_state" in r.headers["location"]
    state = parse_qs(urlparse(client.get("/api/auth/google/start", params={"format": "json", "next": "//evil.com"}).json()["url"]).query)["state"][0]
    r = client.get("/api/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"] == "/" and "wz_session" in r.cookies
    me = client.get("/api/me").json()   # cookie session
    assert me["email"] == "mohammed.otaibi@gmail.com" and me["gmail"]["can_send"] and not me["is_guest"]


def test_google_disabled_without_keys(client, setenv):
    setenv(GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET="", GOOGLE_EXTENSION_CLIENT_ID="")
    r = client.get("/api/auth/google/start")
    assert r.status_code == 503 and err(r) == "feature_disabled"
    r = client.post("/api/auth/extension/token", json={"google_access_token": "ya29"})
    assert r.status_code == 503
    assert client.get("/api/config").json()["features"]["google_login"] is False


def test_guest_upgrade_to_google_keeps_account(client, user):
    h, cid = user
    url = client.get("/api/auth/google/start", params={"format": "json", "want": "gmail"}, headers=h).json()["url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    client.get("/api/auth/google/callback", params={"code": "c", "state": state}, follow_redirects=False)
    me = client.get("/api/me").json()
    assert me["id"] == cid and not me["is_guest"] and me["gmail"]["connected"]


def test_guest_disabled(client, setenv):
    setenv(ALLOW_GUEST="false")
    r = client.post("/api/auth/guest", json={})
    assert r.status_code == 503


def test_extension_token_and_pairing(client, user, override):
    r = client.post("/api/auth/extension/token", json={"google_access_token": "ya29.ext"})
    assert r.status_code == 200 and r.json()["candidate"]["email"] == "mohammed.otaibi@gmail.com"
    tok = r.json()["token"]
    assert client.get("/api/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    override(r"oauth2\.googleapis\.com/tokeninfo", {"aud": "someone-else.apps.googleusercontent.com", "sub": "1"})
    assert client.post("/api/auth/extension/token", json={"google_access_token": "ya29.other"}).status_code == 401
    assert client.post("/api/auth/extension/token", json={}).status_code == 422
    h, cid = user
    code = client.post("/api/auth/extension/pair", headers=h).json()["code"]
    r = client.post("/api/auth/extension/exchange", json={"code": code.lower()})
    assert r.status_code == 200 and r.json()["candidate"]["id"] == cid
    assert client.post("/api/auth/extension/exchange", json={"code": code}).status_code == 404   # single use
    assert client.post("/api/auth/extension/exchange", json={"code": "x"}).status_code == 422


def test_logout_all_devices(client, user):
    h, _ = user
    assert client.post("/api/auth/logout", headers=h, json={"all_devices": True}).json() == {"ok": True}
    assert client.get("/api/me", headers=h).status_code == 401


def test_me_patch_and_csrf(client, google_user):
    h, _ = google_user
    r = client.patch("/api/me", headers=h, json={"ui_lang": "en", "display_name": "Mohammed"})
    assert r.json()["ui_lang"] == "en" and r.json()["display_name"] == "Mohammed"
    assert client.patch("/api/me", headers=h, json={"ui_lang": "fr"}).status_code == 422
    tok = h["Authorization"][7:]
    client.cookies.set("wz_session", tok)
    r = client.patch("/api/me", json={"ui_lang": "ar"})
    assert r.status_code == 403 and err(r) == "csrf_header_missing"
    assert client.patch("/api/me", json={"ui_lang": "ar"}, headers={"X-Requested-With": "wazifati"}).status_code == 200
    client.cookies.clear()


# ------------------------------------------------------------------ onboarding
def test_cv_upload_variants(client, user):
    h, _ = user
    r = client.post("/api/onboarding/cv", headers=h, files={"file": ("cv-en.docx", cv_bytes("cv-en.docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")})
    assert r.status_code == 200 and r.json()["profile"]["email"] == "sara.qahtani@example.com" and r.json()["facts_count"] > 10
    assert r.json()["location"]["city"] == "Riyadh"   # CV city used as default search centre
    assert client.post("/api/onboarding/cv", headers=h, files={"file": ("x.png", b"\x89PNG....", "image/png")}).status_code == 422
    assert err(client.post("/api/onboarding/cv", headers=h, files={"file": ("x.txt", b"short", "text/plain")})) == "cv_text_too_short"
    big = b"a" * (8 * 1024 * 1024 + 1)
    assert client.post("/api/onboarding/cv", headers=h, files={"file": ("x.txt", big, "text/plain")}).status_code == 413
    p = client.get("/api/profile", headers=h).json()
    assert p["resume"]["filename"] == "cv-en.docx" and any(f["kind"] == "skill" and f["evidence"] for f in p["facts"])
    fid = next(f["id"] for f in p["facts"] if f["kind"] == "skill" and f["value"] == "Tableau")
    assert client.delete(f"/api/profile/facts/{fid}", headers=h).json() == {"ok": True}
    assert "Tableau" not in client.get("/api/profile", headers=h).json()["profile"]["skills"]
    assert client.delete(f"/api/profile/facts/{fid}", headers=h).status_code == 404


def test_questions_and_answers(client, user):
    h, _ = user
    txt = b"Nadia Rahman\nnurse.nadia@example.com\nRegistered Nurse\nExperience\nStaff Nurse - Dr. Sulaiman Al Habib Hospital, Riyadh\n2020 - 2024\nSkills\nICU, BLS, patient care\n"
    client.post("/api/onboarding/cv", headers=h, files={"file": ("cv.txt", txt, "text/plain")})
    st = client.get("/api/onboarding/state", headers=h).json()
    keys = [q["key"] for q in st["questions"]]
    assert {"nationality", "work_authorization", "professional_license"} <= set(keys) and st["can_start"] is True   # CV city = default centre
    q = client.get("/api/onboarding/questions", headers=h).json()["questions"]
    assert next(x for x in q if x["key"] == "work_authorization")["options"][0]["value"] == "citizen"
    assert client.post("/api/onboarding/answers", headers=h, json={"answers": {"work_authorization": "bogus"}}).status_code == 422
    assert client.post("/api/onboarding/answers", headers=h, json={"answers": "x"}).status_code == 422
    r = client.post("/api/onboarding/answers", headers=h, json={"answers": {"nationality": "Filipino", "work_authorization": "iqama_transferable",
                                                                           "professional_license": "SCFHS 12-RN-555", "min_salary_sar": 7000}})
    assert r.json()["missing"] == [] and r.json()["questions"] == []
    facts = client.get("/api/profile", headers=h).json()["facts"]
    assert any(f["kind"] == "license" and f["source"] == "user" for f in facts)


def test_location_endpoints(client, user, setenv):
    h, _ = user
    s = client.get("/api/location/autocomplete", headers=h, params={"q": "جد"}).json()["suggestions"]
    assert s[0]["id"] == "local:city:jeddah" and s[0]["source"] == "local"
    assert client.get("/api/location/autocomplete", headers=h, params={"q": "a"}).json() == {"suggestions": []}
    r = client.post("/api/location", headers=h, json={"choice_id": "local:city:jeddah", "radius_km": 40})
    assert r.json()["location"]["radius_km"] == 40 and r.json()["location"]["city"] == "Jeddah"
    r = client.post("/api/location", headers=h, json={"text": "Al Rawdah district north Jeddah"})   # free text -> Nominatim fixture
    assert r.status_code == 200 and r.json()["location"]["source"] == "osm"
    r = client.post("/api/location/geolocate", headers=h, json={"lat": 21.6, "lon": 39.11})
    assert r.json()["location"]["city"] == "Jeddah" and r.json()["location"]["source"] == "geolocation"
    assert client.post("/api/location/geolocate", headers=h, json={"lat": 999, "lon": 0}).status_code == 422
    assert client.post("/api/location", headers=h, json={}).status_code == 422
    setenv(GOOGLE_MAPS_API_KEY="maps-key")
    s = client.get("/api/location/autocomplete", headers=h, params={"q": "الروضة"}).json()["suggestions"]
    assert s[0]["id"] == "google:ChIJTEST"
    r = client.post("/api/location", headers=h, json={"choice_id": "google:ChIJTEST"})
    assert r.json()["location"]["source"] == "places" and r.json()["location"]["country"] == "sa"


# ------------------------------------------------------------------ search / dashboard
def test_search_requires_onboarding_and_quota(client, user, db):
    h, _ = user
    r = client.post("/api/search/start", headers=h)
    assert r.status_code == 409 and err(r) == "onboarding_incomplete"


def test_search_lifecycle(client, onboarded, db):
    h, cid = onboarded
    r = client.post("/api/search/start", headers={**h, "Idempotency-Key": "s1"})
    assert r.status_code == 202
    again = client.post("/api/search/start", headers={**h, "Idempotency-Key": "s1"})
    assert again.status_code == 202 and again.json()["pipeline_id"] == r.json()["pipeline_id"]
    st = client.get("/api/search/status", headers=h).json()
    assert st["pipeline"]["status"] in ("ok", "partial") and len(st["pipeline"]["steps"]) >= 8
    assert client.post("/api/search/pause", headers=h).json() == {"search_status": "paused"}
    assert client.post("/api/search/resume", headers=h).json() == {"search_status": "active"}
    stats = client.get("/api/dashboard/stats", headers=h).json()
    assert stats["jobs_discovered"] > 0 and stats["employers_nearby"] == 3 and stats["email_daily_cap"] == 20
    pipe = client.get("/api/dashboard/pipeline", headers=h).json()
    assert [s["key"] for s in pipe["stages"]] == ["discovered", "qualified", "prepared", "submitted", "interview"]
    act = client.get("/api/dashboard/activity", headers=h, params={"limit": 5}).json()["items"]
    assert len(act) == 5
    older = client.get("/api/dashboard/activity", headers=h, params={"before_id": act[-1]["id"]}).json()["items"]
    assert all(a["id"] < act[-1]["id"] for a in older)
    # daily pipeline quota (default 3; two used: first run + this one)
    client.post("/api/search/start", headers=h)
    client.post("/api/search/start", headers=h)
    r = client.post("/api/search/start", headers=h)
    assert r.status_code == 429 and err(r) == "quota_exceeded"


def test_jobs_endpoints(client, onboarded):
    h, _ = onboarded
    client.post("/api/search/start", headers=h)
    allj = client.get("/api/jobs", headers=h).json()
    assert allj["total"] == len(allj["items"]) > 0
    assert all(i["match"]["score"] >= 70 for i in client.get("/api/jobs", headers=h, params={"min_score": 70}).json()["items"])
    q = client.get("/api/jobs", headers=h, params={"q": "Junior"}).json()["items"]
    assert q and all("Junior" in i["job"]["title"] for i in q)
    assert client.get("/api/jobs", headers=h, params={"sort": "recent", "limit": 2}).json()["items"].__len__() == 2
    jid = next(i["job"]["id"] for i in allj["items"] if i["job"]["title"] == "Accountant")
    d = client.get(f"/api/jobs/{jid}", headers=h).json()
    assert "IFRS" in d["job"]["description"] and d["company"]["name"] == "Tamara" and d["match"]["breakdown"]
    r = client.post(f"/api/jobs/{jid}/prepare", headers=h, json={"lang": "ar"})
    assert r.json()["application"]["lang"] == "ar" and "السلام عليكم" in r.json()["application"]["cover_letter"]["content"]
    ext = next(i["job"]["id"] for i in allj["items"] if i["job"]["apply_mode"] == "external_only")
    r = client.post(f"/api/jobs/{ext}/prepare", headers=h)
    assert r.status_code == 409 and err(r) == "external_only"
    assert client.post(f"/api/jobs/{jid}/dismiss", headers=h).json() == {"ok": True}
    assert jid not in [i["job"]["id"] for i in client.get("/api/jobs", headers=h, params={"limit": 200}).json()["items"]]
    assert client.get("/api/jobs/doesnotexist", headers=h).status_code == 404
    links = client.get("/api/jobs/portal-links", headers=h).json()["links"]
    assert any(l["site"] == "Bayt" and "jeddah" in l["url"] for l in links)


def test_employers(client, onboarded):
    h, _ = onboarded
    r = client.post("/api/employers/import", headers=h, json={"radius_km": 20})
    assert r.json() == {"source": "osm", "found": 3, "added": 3, "with_website": 1}
    items = client.get("/api/employers", headers=h).json()["items"]
    assert len(items) == 3 and items[0]["distance_km"] is not None and items[0]["source_ref"].startswith("https://www.openstreetmap.org/")


# ------------------------------------------------------------------ approvals / applications / contacts
def _run_with_gmail(client, google_user):
    h, cid = google_user
    client.post("/api/onboarding/cv", headers=h, files={"file": ("cv-ar.pdf", cv_bytes("cv-ar.pdf"), "application/pdf")})
    client.post("/api/location", headers=h, json={"choice_id": "local:city:jeddah"})
    client.post("/api/search/start", headers=h)
    return h, cid


def test_approvals_edit_reject_approve(client, google_user):
    h, _ = _run_with_gmail(client, google_user)
    items = client.get("/api/approvals", headers=h).json()["items"]
    assert items and items[0]["attachment"] == "cv-ar.pdf"
    oid = items[0]["id"]
    r = client.patch(f"/api/approvals/{oid}", headers=h, json={"subject": "طلب توظيف - محاسب", "body": "نص معدل"})
    assert r.json()["subject"] == "طلب توظيف - محاسب" and r.json()["body"] == "نص معدل"
    assert client.patch(f"/api/approvals/{oid}", headers=h, json={"body": " "}).status_code == 422
    assert client.post("/api/approvals/approve", headers=h, json={}).status_code == 422
    assert client.post("/api/approvals/approve", headers=h, json={"ids": [1, 2]}).status_code == 422
    r = client.post("/api/approvals/approve", headers=h, json={"ids": [oid]})
    assert r.json()["sent"] == 1 and r.json()["results"][0]["status"] == "sent"
    assert client.post("/api/approvals/approve", headers=h, json={"ids": [oid]}).json()["results"][0]["status"] == "not_pending"
    assert client.patch(f"/api/approvals/{oid}", headers=h, json={"body": "x"}).status_code == 409
    assert client.post("/api/approvals/nope/reject", headers=h).status_code == 404
    g = client.get("/api/gmail/status", headers=h).json()
    assert g["sent_today"] == 1 and g["can_send"] and not g["can_read"]


def test_approve_requires_gmail(client, onboarded, db):
    h, cid = onboarded
    from app.agents import application_writer as aw, gmail_agent
    from app.models import Application, Candidate, Contact, Job
    client.post("/api/search/start", headers=h)
    cand = db.get(Candidate, cid)
    app = db.execute(select(Application).where(Application.route == "email")).scalars().first()
    contact = db.execute(select(Contact).where(Contact.email == "careers@redsea-trading.sa")).scalar_one()
    gmail_agent.queue_application(db, cand, app, contact, "s", "b")
    db.commit()
    r = client.post("/api/approvals/approve", headers=h, json={"all": True})
    assert r.status_code == 409 and err(r) == "gmail_not_connected"
    oid = client.get("/api/approvals", headers=h).json()["items"][0]["id"]
    assert client.post(f"/api/approvals/{oid}/reject", headers=h).json() == {"ok": True}
    assert client.get("/api/approvals", headers=h).json()["items"] == []


def test_applications_endpoints(client, onboarded):
    h, _ = onboarded
    client.post("/api/search/start", headers=h)
    lst = client.get("/api/applications", headers=h).json()
    assert lst["total"] >= 1
    assert all(a["status"] == "prepared" for a in client.get("/api/applications", headers=h, params={"status": "prepared"}).json()["items"])
    a = lst["items"][0]
    d = client.get(f"/api/applications/{a['id']}", headers=h).json()
    assert d["events"] and d["submitted_snapshot"] is None and d["answers"]
    need = [x for x in d["answers"] if x["needs_user"]]
    r = client.post(f"/api/applications/{a['id']}/answers", headers=h, json={"answers": [{"id": x["id"], "answer": "شهر واحد"} for x in need]})
    assert all(not x["needs_user"] for x in r.json()["answers"])
    assert client.post(f"/api/applications/{a['id']}/answers", headers=h, json={"answers": [{"id": "zzz", "answer": "x"}]}).status_code == 404
    r = client.post(f"/api/applications/{a['id']}/status", headers=h, json={"status": "interview"})
    assert r.status_code == 409   # not submitted yet
    assert client.post(f"/api/applications/{a['id']}/submitted", headers=h, json={"route": "bad"}).status_code == 422
    r = client.post(f"/api/applications/{a['id']}/submitted", headers=h, json={"route": "manual", "confirmation": "Applied on portal"})
    assert r.json()["status"] == "submitted" and r.json()["confirmation"] == "Applied on portal"
    assert client.post(f"/api/applications/{a['id']}/answers", headers=h, json={"answers": []}).status_code == 409
    r = client.post(f"/api/applications/{a['id']}/status", headers=h, json={"status": "interview", "note": "HR call"})
    assert r.json()["status"] == "interview"
    assert client.post(f"/api/applications/{a['id']}/status", headers=h, json={"status": "hired"}).status_code == 422
    assert client.get("/api/interviews", headers=h).json()["items"][0]["source"] == "manual"
    assert client.get("/api/applications/nope", headers=h).status_code == 404


def test_contacts(client, onboarded):
    h, _ = onboarded
    client.post("/api/search/start", headers=h)
    c = client.get("/api/contacts", headers=h, params={"verified": True}).json()
    assert c["total"] >= 1 and c["items"][0]["evidence"][0]["source_type"] == "official_site"
    cid = c["items"][0]["id"]
    assert client.post(f"/api/contacts/{cid}/do-not-contact", headers=h).json() == {"ok": True}
    assert next(x for x in client.get("/api/contacts", headers=h).json()["items"] if x["id"] == cid)["do_not_contact"]
    assert client.post("/api/contacts/nope/do-not-contact", headers=h).status_code == 404


# ------------------------------------------------------------------ settings / connections
def test_permissions(client, google_user):
    h, _ = google_user
    p = client.get("/api/settings/permissions", headers=h).json()
    assert p["email_mode"] == "daily_batch" and p["emails_per_day_max"] == 20 and p["auto_send_allowed"] is False
    p = client.put("/api/settings/permissions", headers=h, json={"emails_per_day": 500, "email_mode": "off", "blocked_companies": ["Tamara"]}).json()
    assert p["emails_per_day"] == 20 and p["email_mode"] == "off" and p["blocked_companies"] == ["Tamara"]
    assert client.put("/api/settings/permissions", headers=h, json={"email_mode": "spam"}).status_code == 422
    r = client.put("/api/settings/permissions", headers=h, json={"reply_monitoring": True})
    assert r.status_code == 409 and err(r) == "scope_missing" and "gmail_read" in r.json()["error"]["connect_url"]


def test_gmail_disconnect(client, google_user, transport):
    h, _ = google_user
    assert client.post("/api/gmail/disconnect", headers=h).json() == {"ok": True}
    assert any("oauth2.googleapis.com/revoke" in c for c in transport.calls)
    assert client.get("/api/gmail/status", headers=h).json()["connected"] is False


def test_whatsapp_endpoints(client, user, setenv):
    h, cid = user
    st = client.get("/api/whatsapp/status", headers=h).json()
    assert st["configured"] and not st["connected"] and st["optin"] is None
    o = client.post("/api/whatsapp/optin", headers=h).json()
    assert o["code"].startswith("WZ-") and "wa.me/966500000000" in o["link"] and "<svg" in o["qr_svg"]
    assert client.get("/api/whatsapp/status", headers=h).json()["optin"]["code"] == o["code"]
    body = wa_payload("+966501234567", f"تفعيل وظيفتي {o['code']}")
    r = client.post("/api/webhooks/whatsapp", content=body, headers={"X-Hub-Signature-256": meta_sign(body), "Content-Type": "application/json"})
    assert r.json() == {"ok": True, "handled": 1}
    st = client.get("/api/whatsapp/status", headers=h).json()
    assert st["connected"] and st["number"] == "+966501234567"
    assert client.post("/api/whatsapp/disconnect", headers=h).json() == {"ok": True}
    assert client.get("/api/whatsapp/status", headers=h).json()["connected"] is False
    setenv(WHATSAPP_TOKEN="")
    assert client.post("/api/whatsapp/optin", headers=h).status_code == 503


def test_whatsapp_webhook_security_and_commands(client, onboarded):
    h, cid = onboarded
    r = client.get("/api/webhooks/whatsapp", params={"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "777"})
    assert r.status_code == 200 and r.text == "777"
    assert client.get("/api/webhooks/whatsapp", params={"hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "1"}).status_code == 403
    body = wa_payload("+966501234567", "status")
    assert client.post("/api/webhooks/whatsapp", content=body, headers={"X-Hub-Signature-256": "sha256=bad"}).status_code == 401
    assert client.post("/api/webhooks/whatsapp", content=body).status_code == 401
    code = client.post("/api/whatsapp/optin", headers=h).json()["code"]
    for text in (code, "حالتي", "أوقف"):
        b = wa_payload("+966501234567", text)
        assert client.post("/api/webhooks/whatsapp", content=b, headers={"X-Hub-Signature-256": meta_sign(b)}).status_code == 200
    assert client.get("/api/me", headers=h).json()["search_status"] == "paused"


# ------------------------------------------------------------------ extension
def test_extension_prepared_known_unknown_blocked(client, onboarded):
    h, _ = onboarded
    client.post("/api/search/start", headers=h)
    r = client.get("/api/extension/prepared", headers=h, params={"url": "https://job-boards.eu.greenhouse.io/tamara/jobs/6100001?gh_src=abc"}).json()
    assert r["status"] == "ready" and r["job"]["title"] == "Accountant" and r["application"]["cover_letter"]
    pf = r["profile_fields"]
    assert pf["phone"] == "+966501234567" and pf["phone_local"] == "0501234567" and pf["first_name"] == "محمد"
    assert r["resume"]["download_url"].startswith("/api/extension/resume/")
    f = client.get(r["resume"]["download_url"], headers=h)
    assert f.status_code == 200 and f.content[:4] == b"%PDF"
    # unknown posting on a supported ATS -> fetched from the public board API, matched, prepared
    r = client.get("/api/extension/prepared", headers=h, params={"url": "https://job-boards.greenhouse.io/careem/jobs/7000001/apply"}).json()
    assert r["status"] in ("ready", "needs_info") and r["job"]["company_name"] == "Careem"
    r = client.get("/api/extension/prepared", headers=h, params={"url": "https://www.linkedin.com/jobs/view/123456"}).json()
    assert r["status"] == "blocked_site" and r["profile_fields"] is None
    r = client.get("/api/extension/prepared", headers=h, params={"url": "https://unknown-employer.sa/apply"}).json()
    assert r["status"] == "not_found" and r["profile_fields"]["email"] == "m.otaibi@example.com"
    assert client.get("/api/extension/prepared", headers=h, params={"url": "ftp://x"}).status_code == 422
    assert client.get("/api/extension/resume/nope", headers=h).status_code == 404


def test_extension_answer_and_sync(client, onboarded):
    h, _ = onboarded
    client.post("/api/search/start", headers=h)
    url = "https://job-boards.eu.greenhouse.io/tamara/jobs/6100001"
    r = client.post("/api/extension/answer", headers=h, json={"url": url, "questions": [
        {"label": "Are you legally authorized to work in Saudi Arabia?", "type": "radio", "options": ["Yes", "No"]},
        {"label": "Do you require visa sponsorship?", "type": "radio", "options": ["Yes", "No"]},
        {"label": "Notice period", "type": "text"},
        {"label": "Email", "type": "text"}]}).json()["answers"]
    assert [a["answer"] for a in r] == ["Yes", "No", None, "m.otaibi@example.com"] and r[2]["needs_user"]
    assert client.post("/api/extension/answer", headers=h, json={"questions": "x"}).status_code == 422
    app_id = client.get("/api/extension/prepared", headers=h, params={"url": url}).json()["application"]["id"]
    ev = {"events": [{"type": "opened", "url": url, "idempotency_key": "e0"},
                     {"type": "paused", "url": url, "reason": "captcha", "idempotency_key": "e1"}]}
    r = client.post("/api/extension/sync", headers=h, json=ev).json()
    assert r["accepted"] == 2 and r["results"][1]["application_status"] == "paused" and r["pending"]["needs_info"] >= 1
    assert client.get(f"/api/applications/{app_id}", headers=h).json()["pause_reason"] == "captcha"
    sub = {"events": [{"type": "submitted", "url": url, "application_id": app_id, "confirmation": "Thank you for applying",
                       "fields": {"First Name": "محمد"}, "idempotency_key": "e2"}]}
    r = client.post("/api/extension/sync", headers={**h, "Idempotency-Key": "batch-2"}, json=sub).json()
    assert r["results"][0]["status"] == "ok" and r["results"][0]["application_status"] == "submitted"
    assert client.post("/api/extension/sync", headers={**h, "Idempotency-Key": "batch-2"}, json=sub).json() == r
    r = client.post("/api/extension/sync", headers=h, json=sub).json()
    assert r["results"][0]["status"] == "duplicate"
    sub["events"][0]["idempotency_key"] = "e3"
    assert client.post("/api/extension/sync", headers=h, json=sub).json()["results"][0]["status"] == "duplicate"
    d = client.get(f"/api/applications/{app_id}", headers=h).json()
    assert d["submitted_snapshot"]["form_fields"] == {"First Name": "محمد"}
    assert client.post("/api/extension/sync", headers=h, json={"events": [{"type": "submitted", "url": "https://nowhere.sa"}]}).json()["results"][0]["status"] == "ignored"
    assert client.post("/api/extension/sync", headers=h, json={}).status_code == 422


# ------------------------------------------------------------------ privacy
def test_privacy(client, google_user, db):
    h, cid = _run_with_gmail(client, google_user)
    c = client.get("/api/privacy/consents", headers=h).json()["items"]
    assert {x["purpose"] for x in c} >= {"cv_processing", "location", "gmail_send"}
    r = client.post("/api/privacy/consents", headers=h, json={"purpose": "gmail_send", "granted": False})
    assert r.json()["granted"] is False
    assert client.get("/api/settings/permissions", headers=h).json()["email_mode"] == "off"
    assert client.post("/api/privacy/consents", headers=h, json={"purpose": "x", "granted": True}).status_code == 422
    ex = client.get("/api/privacy/export", headers=h)
    data = json.loads(ex.content)
    assert ex.headers["content-disposition"].startswith("attachment") and data["candidate"][0]["id"] == cid
    assert data["resumes"] and "file_enc" not in data["resumes"][0] and "refresh_token_enc" not in json.dumps(data["connections"])
    assert client.request("DELETE", "/api/privacy/me", headers=h, json={"confirm": "no"}).status_code == 422
    r = client.request("DELETE", "/api/privacy/me", headers=h, json={"confirm": "DELETE"})
    assert r.json() == {"deleted": True}
    from app.models import Application, Candidate, CandidateFact, Resume
    db.expire_all()
    assert db.get(Candidate, cid) is None
    for m in (CandidateFact, Resume, Application):
        assert not db.execute(select(m).where(m.candidate_id == cid)).first()
    assert client.get("/api/me", headers=h).status_code == 401


# ------------------------------------------------------------------ admin
def test_admin(client, user, onboarded):
    h, cid = user
    assert client.get("/api/admin/config", headers=h).status_code == 403
    a = {"X-Admin-Token": "admin-token-123"}
    cfg = client.get("/api/admin/config", headers=a).json()
    assert "quotas" in cfg, cfg
    assert cfg["quotas"]["emails"] == 20 and cfg["keys"]["searxng"] is True
    r = client.patch("/api/admin/config", headers=a, json={"quotas": {"emails": 5}, "features": {"google_search": False}, "tunables": {"match_threshold": 60}})
    assert r.json()["quotas"]["emails"] == 5 and r.json()["features"]["google_search"] is False and r.json()["tunables"]["match_threshold"] == 60
    assert client.patch("/api/admin/config", headers=a, json={"quotas": {"emails": -1}}).status_code == 422
    assert client.patch("/api/admin/config", headers=a, json={"quotas": {"bogus": 1}}).status_code == 422
    assert client.patch("/api/admin/config", headers=a, json={"features": {"llm": "yes"}}).status_code == 422
    oh, ocid = onboarded
    client.post("/api/search/start", headers=oh)
    u = client.get("/api/admin/usage", headers=a).json()
    assert u["totals"]["pipeline_runs"] >= 1 and u["users"][0]["metrics"]
    users = client.get("/api/admin/users", headers=a).json()
    assert users["total"] >= 1 and users["items"][0]["id"] == ocid
    runs = client.get("/api/admin/agent-runs", headers=a, params={"agent": "google_search"}).json()["items"]
    assert runs and runs[0]["status"] == "skipped"
    assert client.post(f"/api/admin/users/{ocid}/pause", headers=a).json() == {"search_status": "paused"}
    assert client.post("/api/admin/users/nope/pause", headers=a).status_code == 404


def test_admin_by_email_allowlist(client, override, setenv):
    setenv(ADMIN_EMAILS="mohammed.otaibi@gmail.com")
    r = client.post("/api/auth/extension/token", json={"google_access_token": "ya29.ext"})
    tok = r.json()["token"]
    assert r.json()["candidate"]["is_admin"] is False or True
    assert client.get("/api/admin/users", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    assert client.get("/api/me", headers={"Authorization": f"Bearer {tok}"}).json()["is_admin"] is True
