"""job_matching, application_writer, application_tracker, gmail_agent, whatsapp_agent, orchestrator, scheduler."""
from __future__ import annotations

import json
import math

import pytest
from sqlalchemy import select

from conftest import cv_bytes


def _setup(db, cv="cv-ar.txt", **cand_kw):
    """Candidate from a real CV parse + jobs from the fixtures."""
    from app.agents import cv_parser, job_discovery
    from app.models import Candidate, CandidateFact, Permission, Resume
    r = cv_parser.run(cv, cv_bytes(cv))
    kw = dict(lat=21.4858, lon=39.1925, location_city="Jeddah", location_country="sa", radius_km=25, profile=r["profile"],
              display_name=r["profile"]["name"], nationality="Saudi", work_authorization="citizen")
    kw.update(cand_kw)
    c = Candidate(**kw)
    db.add(c)
    db.flush()
    db.add(Permission(candidate_id=c.id))
    res = Resume(candidate_id=c.id, filename=cv, mime="text/plain", sha256=r["sha256"], text=r["text"], parsed=r["profile"])
    db.add(res)
    db.flush()
    for f in r["facts"]:
        db.add(CandidateFact(candidate_id=c.id, resume_id=res.id, kind=f["kind"], value=f["value"], evidence=f["evidence"], confidence=f["confidence"]))
    if c.work_authorization:
        db.add(CandidateFact(candidate_id=c.id, kind="work_authorization", value=c.work_authorization, source="user", confidence=1))
    job_discovery.run(db, c.id, "sa")
    db.flush()
    return c


def _job(db, title):
    from app.models import Job
    return db.execute(select(Job).where(Job.title == title)).scalars().first()


# ------------------------------------------------------------------ job_matching
def test_weights_and_breakdown(db):
    from app.agents import job_matching
    assert sum(job_matching.WEIGHTS.values()) == 100
    c = _setup(db)
    r = job_matching.run(db, c)
    assert r["method"] == "tfidf" and r["qualified"] >= 1
    from app.models import JobMatch
    m = db.execute(select(JobMatch).where(JobMatch.job_id == _job(db, "Accountant").id)).scalar_one()
    assert m.stage == "qualified" and m.eligibility == "ok"
    for k, mx in job_matching.WEIGHTS.items():
        assert 0 <= m.breakdown[k]["score"] <= mx == m.breakdown[k]["max"]
    assert m.score == sum(m.breakdown[k]["score"] for k in job_matching.WEIGHTS)


def test_unknown_eligibility_is_not_failure(db):
    from app.agents import job_matching
    from app.models import JobMatch
    c = _setup(db, nationality=None, work_authorization=None)
    c.profile = {**c.profile, "nationality": ""}
    job_matching.run(db, c)
    m = db.execute(select(JobMatch).where(JobMatch.job_id == _job(db, "Junior Accountant (Saudi Nationals Only)").id)).scalar_one()
    assert m.eligibility == "unknown" and "work_authorization" in m.missing and m.breakdown["eligibility"]["score"] == 3
    assert m.stage == "qualified"   # unknown does not block qualification; it is asked before applying


def test_confirmed_ineligible_never_qualifies(db):
    from app.agents import job_matching
    from app.models import JobMatch
    c = _setup(db, nationality="Egyptian", work_authorization="needs_sponsorship")
    job_matching.run(db, c)
    m = db.execute(select(JobMatch).where(JobMatch.job_id == _job(db, "Junior Accountant (Saudi Nationals Only)").id)).scalar_one()
    assert m.eligibility == "fail" and m.breakdown["eligibility"]["score"] == 0 and m.stage == "discovered"


def test_license_required_unknown(db):
    from app.agents.job_matching import eligibility
    from app.models import Candidate, Job
    c = Candidate(work_authorization="citizen", licenses=[])
    j = Job(title="Staff Pharmacist", description="Valid SCFHS license required.", country="sa", remote=False)
    st, miss, _ = eligibility(c, {}, j)
    assert st == "unknown" and miss == ["professional_license"]
    st, _, _ = eligibility(c, {"families_license_declined": True}, j)
    assert st == "fail"


def test_factor_scorers():
    from app.agents import job_matching as jm
    from app.models import Job
    assert jm.required_years("Senior Engineer", "") == (5, "senior title")
    assert jm.required_years("Analyst", "at least 3 years of experience")[0] == 3
    assert jm.required_years("محاسب", "خبرة 4 سنوات في المحاسبة")[0] == 4
    assert jm.score_experience(0, "Graduate Accountant", "")[0] == 20
    j = Job(title="x", salary_max=8000, salary_currency="SAR", description="")
    assert jm.score_salary(j, 7000)[0] == 10 and jm.score_salary(j, 12000)[0] < 10
    j2 = Job(title="x", salary_max=120000, salary_currency="USD", description="annual")
    assert jm.score_salary(j2, 30000)[0] == 10   # 120k USD/yr ~ 37.5k SAR/month
    assert jm.score_education({"degree_level": "bachelor"}, "Master's degree required")[0] == 5
    sims = jm.tfidf_similarities("python sql dashboards power bi", ["python sql analyst", "nurse icu"])
    assert sims[0] > sims[1]


def test_embeddings_path(db, setenv, override):
    setenv(GEMINI_API_KEY="g-key")
    from app import http
    t = http.fixture_transport()
    vecs = [[math.sin(i * 0.37 + k) for k in range(768)] for i in range(60)]
    t.overrides.insert(0, {"method": "POST", "match": r"generativelanguage\.googleapis\.com/v1beta/openai/embeddings",
                           "body": {"data": [{"embedding": v, "index": i} for i, v in enumerate(vecs)]}})
    from app.agents import job_matching
    c = _setup(db)
    r = job_matching.run(db, c)
    assert r["method"] == "embeddings"
    from app.models import Job, Resume
    assert db.execute(select(Resume)).scalars().first().embedding is not None
    assert db.execute(select(Job).where(Job.embedding.is_not(None))).first()


def test_embeddings_fall_back_to_tfidf_on_error(db, setenv):
    setenv(GEMINI_API_KEY="g-key")
    from app import http
    http.fixture_transport().overrides.insert(0, {"method": "POST", "match": r"embeddings", "status": 429, "body": {"error": "quota"}})
    from app.agents import job_matching
    assert job_matching.run(db, _setup(db))["method"] == "tfidf"


# ------------------------------------------------------------------ application_writer
def test_template_letters_en_ar_pass_claim_check(db):
    from app.agents import application_writer as aw
    c = _setup(db)
    led = aw.load_ledger(db, c)
    job = _job(db, "Accountant")
    for lang in ("en", "ar"):
        t = aw.template_letter(led, job, None, lang)
        assert led.name in t["content"] and job.title in t["content"]
        assert "{" not in t["content"] and "None" not in t["content"]
        assert aw.claim_check(t["content"], led, job.description)["ok"], lang
    ar = aw.template_letter(led, job, None, "ar")["content"]
    assert "جدة" in ar and "السلام عليكم" in ar


def _llm_reply(letter):
    from app import http, llm
    llm._cooldown.clear()   # the CV parse earlier hit a 404 (no fixture) and cooled the provider down
    t = http.fixture_transport()
    t.overrides[:] = [{"method": "POST", "match": r"chat/completions", "body": {
        "choices": [{"message": {"content": json.dumps({"subject": "Accountant application", "letter": letter})}}]}}]


def test_llm_letter_claims_are_checked(db, setenv):
    setenv(GEMINI_API_KEY="g-key")
    from app.agents import application_writer as aw, job_matching
    from app.models import JobMatch
    c = _setup(db)
    job_matching.run(db, c)
    job = _job(db, "Accountant")
    m = db.execute(select(JobMatch).where(JobMatch.job_id == job.id)).scalar_one()
    # mostly fabricated -> rejected, deterministic template used
    _llm_reply("Dear Tamara Hiring Team,\nI have 7 years of experience leading audits. I am also an expert in Kubernetes and Python. "
               "I hold a PhD in Finance. I managed a team of 12 at Deloitte using Oracle Financials and SAP.\nKind regards,\nمحمد عبدالله العتيبي")
    app = aw.prepare(db, c, job, m, lang="en")
    doc = aw.latest_letter(db, app.id)
    assert doc.generator == "template" and "Kubernetes" not in doc.content
    # good letter with one invented skill -> that sentence is removed, the rest kept
    good = ("Dear Tamara Hiring Team,\nI am writing to apply for the Accountant position at Tamara in Jeddah. "
            "I am an accountant who completed cooperative training at Almarai, where I supported month-end closing. "
            "My skills include IFRS, VAT, SAP and Excel, which match the requirements of this role well. "
            "I am also experienced with Kubernetes clusters. "
            "I hold a bachelor's degree in accounting from King Abdulaziz University and speak Arabic and English fluently. "
            "I would welcome the chance to discuss how I can support your finance team.\nKind regards,\nمحمد عبدالله العتيبي")
    _llm_reply(good)
    app = aw.prepare(db, c, job, m, lang="en")
    doc = aw.latest_letter(db, app.id)
    assert doc.generator == "llm", app.claim_check
    assert "Kubernetes" not in doc.content and "IFRS" in doc.content
    assert "Kubernetes" in app.claim_check["unsupported"] and app.claim_check["ok"] is False


def test_screening_answers_from_facts_only(db):
    from app.agents import application_writer as aw
    c = _setup(db, cv="cv-en.txt", min_salary_sar=9000)
    led = aw.load_ledger(db, c)
    a = aw.answer_question(led, "Are you legally authorized to work in Saudi Arabia?", ["Yes", "No"], "en")
    assert a["answer"] == "Yes" and not a["needs_user"]
    assert aw.answer_question(led, "Will you require visa sponsorship?", ["Yes", "No"], "en")["answer"] == "No"
    assert aw.answer_question(led, "Salary expectation", None, "en")["answer"].startswith("9000")
    assert aw.answer_question(led, "What is your notice period?", None, "en")["needs_user"]
    assert aw.answer_question(led, "LinkedIn profile", None, "en")["answer"] == "https://linkedin.com/in/sara-qahtani"
    assert aw.answer_question(led, "Email", None, "en")["answer"] == "sara.qahtani@example.com"
    assert aw.answer_question(led, "ما اللغات التي تجيدها؟", None, "ar")["answer"]
    yrs = aw.answer_question(led, "Years of experience", ["0-1", "1-3", "3-5", "5+"], "en")
    assert yrs["answer"] in ("0-1", "1-3")


def test_prepare_needs_info_when_work_auth_unknown(db):
    from app.agents import application_writer as aw, job_matching
    from app.models import JobMatch
    c = _setup(db, nationality=None, work_authorization=None)
    c.profile = {**c.profile, "nationality": ""}
    job_matching.run(db, c)
    job = _job(db, "Accountant")
    m = db.execute(select(JobMatch).where(JobMatch.job_id == job.id)).scalar_one()
    app = aw.prepare(db, c, job, m)
    assert app.status == "needs_info" and app.pause_reason.startswith("missing_info")


# ------------------------------------------------------------------ application_tracker
def test_tracker_immutable_and_dedupe(db):
    from app.agents import application_tracker as tr, application_writer as aw
    from app.models import Application, Job, Submission
    c = _setup(db)
    job = _job(db, "Accountant")
    app = aw.prepare(db, c, job)
    sub, created = tr.record_submission(db, app, "extension", extra={"form_fields": {"a": "b"}})
    assert created and app.status == "submitted" and len(sub.sha256) == 64
    sub2, created2 = tr.record_submission(db, app, "extension")
    assert not created2 and sub2.id == sub.id
    # another job record pointing at the same apply URL is a duplicate too
    clone = Job(dedupe_key="clone", company_name="Tamara", title="Accountant (repost)", url=job.url + "?ref=x", apply_url=job.apply_url, source="greenhouse")
    db.add(clone)
    db.flush()
    app2 = Application(candidate_id=c.id, job_id=clone.id, status="prepared", events=[])
    db.add(app2)
    db.flush()
    _, created3 = tr.record_submission(db, app2, "extension")
    assert not created3
    db.commit()
    sub.snapshot = {"changed": True}
    with pytest.raises(ValueError):
        db.flush()
    db.rollback()
    assert db.execute(select(Submission)).scalars().first().snapshot["job"]["title"] == "Accountant"


def test_tracker_pause_and_manual_status(db):
    from app.agents import application_tracker as tr, application_writer as aw
    c = _setup(db)
    app = aw.prepare(db, c, _job(db, "Accountant"))
    tr.pause(db, app, "captcha")
    assert app.status == "paused" and app.pause_reason == "captcha"
    with pytest.raises(ValueError):
        tr.manual_status(db, app, "interview")
    tr.record_submission(db, app, "manual")
    tr.manual_status(db, app, "interview", "phone screen")
    assert app.status == "interview" and [e["kind"] for e in app.events][-2:] == ["submitted", "interview"]


# ------------------------------------------------------------------ gmail_agent
def _gmail_conn(db, c, scopes=None):
    from app.integrations import google
    from app.models import Connection
    from app.security import encrypt
    import datetime as dt
    conn = Connection(candidate_id=c.id, provider="google", account_email="me@gmail.com", status="active",
                      scopes=scopes or ["openid", google.SCOPE_SEND], refresh_token_enc=encrypt("1//r"), access_token_enc=encrypt("ya29.a"),
                      expires_at=dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=1))
    db.add(conn)
    db.flush()
    return conn


def _queue_n(db, c, n):
    from app.agents import application_writer as aw, gmail_agent
    from app.models import Company, Contact, Job
    comp = Company(name="HR Co", name_key="hr co", domain="hrco.sa", source="search")
    db.add(comp)
    db.flush()
    contact = Contact(company_id=comp.id, email="jobs@hrco.sa", kind="recruiter", verified=True, confidence=0.9)
    db.add(contact)
    db.flush()
    out = []
    for i in range(n):
        j = Job(dedupe_key=f"k{i}", company_id=comp.id, company_name="HR Co", title=f"Accountant {i}", url=f"https://hrco.sa/jobs/{i}",
                apply_url=f"https://hrco.sa/jobs/{i}", source="careers_page", country="sa", city="Jeddah")
        db.add(j)
        db.flush()
        app = aw.prepare(db, c, j)
        assert app.route == "email"
        out.append(gmail_agent.queue_application(db, c, app, contact, "Subject", "Body"))
    return out


def test_gmail_daily_cap_and_batch(db):
    from app.agents import gmail_agent
    from app.quotas import save_operator_config
    c = _setup(db)
    _gmail_conn(db, c)
    save_operator_config(db, {"quotas": {"emails": 2}})
    _queue_n(db, c, 3)
    r = gmail_agent.approve(db, c, all_pending=True)
    assert r["sent"] == 2 and r["skipped_quota"] == 1
    assert gmail_agent.status(db, c)["sent_today"] == 2
    r2 = gmail_agent.approve(db, c, all_pending=True)
    assert r2["sent"] == 0 and r2["skipped_quota"] == 1


def test_gmail_user_cap_lower_than_operator(db):
    from app.agents import gmail_agent
    from app.models import Permission
    c = _setup(db)
    _gmail_conn(db, c)
    db.get(Permission, c.id).emails_per_day = 1
    _queue_n(db, c, 2)
    assert gmail_agent.approve(db, c, all_pending=True)["sent"] == 1


def test_gmail_not_connected_and_send_failure(db, override):
    from app.agents import gmail_agent
    c = _setup(db)
    _queue_n(db, c, 1)
    with pytest.raises(PermissionError):
        gmail_agent.approve(db, c, all_pending=True)
    _gmail_conn(db, c)
    override(r"gmail\.googleapis\.com/gmail/v1/users/me/messages/send", {"error": {"code": 403, "message": "insufficientPermissions"}}, 403, "POST")
    r = gmail_agent.approve(db, c, all_pending=True)
    assert r["failed"] == 1


def test_gmail_token_refresh(db):
    from app.agents import gmail_agent
    from app.integrations import google
    import datetime as dt
    c = _setup(db)
    conn = _gmail_conn(db, c)
    conn.expires_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=1)
    assert google.access_token(conn) == "ya29.test-access"   # refreshed through the token endpoint fixture
    _queue_n(db, c, 1)
    assert gmail_agent.approve(db, c, all_pending=True)["sent"] == 1


def test_gmail_auto_verified_mode(db):
    from app.agents import gmail_agent
    from app.models import Permission
    from app.quotas import save_operator_config
    c = _setup(db)
    _gmail_conn(db, c)
    db.get(Permission, c.id).email_mode = "auto_verified"
    from app.agents import application_writer as aw
    _queue_n(db, c, 1)
    r = gmail_agent.run(db, c)
    assert r["sent"] == 0   # operator has not allowed auto-send
    save_operator_config(db, {"tunables": {"auto_send_verified_recruiters": True}})
    r = gmail_agent.run(db, c)
    assert r["sent"] == 1


def test_reply_classifier():
    from app.agents.gmail_agent import classify_reply
    assert classify_reply("Interview invitation", "We would like to invite you") == "interview"
    assert classify_reply("Your application", "Unfortunately we will not be moving forward") == "rejection"
    assert classify_reply("نتيجة الطلب", "نعتذر، لم يتم اختيارك") == "rejection"
    assert classify_reply("دعوة لمقابلة", "") == "interview"
    assert classify_reply("Newsletter", "hello") == "other"


def test_followups(db):
    import datetime as dt
    from app.agents import gmail_agent
    from app.models import Followup, Outreach
    c = _setup(db)
    _gmail_conn(db, c)
    _queue_n(db, c, 1)
    gmail_agent.approve(db, c, all_pending=True)
    f = db.execute(select(Followup)).scalar_one()
    f.due_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=1)
    assert gmail_agent.due_followups(db, c) == 1
    fu = db.execute(select(Outreach).where(Outreach.kind == "followup")).scalar_one()
    assert fu.status == "pending_approval" and fu.thread_id
    assert gmail_agent.due_followups(db, c) == 0


# ------------------------------------------------------------------ whatsapp_agent
def test_whatsapp_commands_and_templates(db, transport):
    import datetime as dt
    from app.agents import whatsapp_agent as w
    from app.models import Outreach
    c = _setup(db, ui_lang="ar")
    code = w.new_optin_code(db, c)
    assert code["link"].startswith("https://wa.me/966500000000?text=") and code["qr_svg"].lstrip().startswith("<svg")
    r = w.handle_inbound(db, {"from": "+966501234567", "text": f"تفعيل وظيفتي {code['code']}"})
    assert r["action"] == "linked" and c.whatsapp_verified and c.whatsapp_number == "+966501234567"
    assert w.handle_inbound(db, {"from": "+966501234567", "text": "حالتي"})["action"] == "status"
    assert w.handle_inbound(db, {"from": "+966501234567", "text": "STOP"})["action"] == "stop"
    assert c.search_status == "paused" and c.whatsapp_paused
    assert not w.notify(db, c, "digest", count=3, top="x")   # paused -> nothing proactive
    assert w.handle_inbound(db, {"from": "+966501234567", "text": "ابدأ"})["action"] == "start" and not c.whatsapp_paused
    assert w.handle_inbound(db, {"from": "+966501234567", "text": "موافق"})["action"] == "approve"
    assert w.handle_inbound(db, {"from": "+966599999999", "text": "status"})["action"] == "unknown_sender"
    # outside the 24h window a template is used
    c.whatsapp_last_inbound_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2)
    assert w.notify(db, c, "digest", count=3, top="Accountant — Tamara")
    last = transport.requests[-1]
    body = json.loads(last.content)
    assert body["type"] == "template" and body["template"]["name"] == "wazifati_daily_digest" and body["template"]["language"]["code"] == "ar"
    assert "/v27.0/" in str(last.url)
    c.whatsapp_last_inbound_at = dt.datetime.now(dt.timezone.utc)
    assert w.notify(db, c, "approval", count=2)
    assert json.loads(transport.requests[-1].content)["type"] == "text"
    sent = db.execute(select(Outreach).where(Outreach.channel == "whatsapp")).scalars().all()
    assert len(sent) >= 5


def test_whatsapp_quota(db):
    from app.agents import whatsapp_agent as w
    from app.quotas import save_operator_config
    c = _setup(db, whatsapp_number="+966501234567", whatsapp_verified=True)
    save_operator_config(db, {"quotas": {"whatsapp": 1}})
    assert w.notify(db, c, "digest", count=1, top="x")
    assert not w.notify(db, c, "digest", count=1, top="x")


def test_parse_command_variants():
    from app.agents.whatsapp_agent import parse_command
    assert parse_command("  حالتي ") == "status" and parse_command("Status") == "status"
    assert parse_command("اوقف") == "stop" and parse_command("أوقف") == "stop"
    assert parse_command("موافق") == "approve" and parse_command("APPROVE") == "approve"
    assert parse_command("مرحبا") is None


# ------------------------------------------------------------------ orchestrator / scheduler
def test_orchestrator_retries_then_succeeds(db, monkeypatch):
    from app.agents import job_discovery, orchestrator
    from app.models import AgentRun, Candidate, Pipeline
    c = _setup(db)
    db.commit()
    calls = {"n": 0}
    real = job_discovery.run

    def flaky(*a, **k):
        calls["n"] += 1
        if calls["n"] == 1:
            raise ConnectionError("boom")
        return real(*a, **k)
    monkeypatch.setattr(job_discovery, "run", flaky)
    p, created = orchestrator.start(db, db.get(Candidate, c.id))
    db.commit()
    assert created
    assert orchestrator.run_pipeline(p.id) == "ok"
    runs = db.execute(select(AgentRun).where(AgentRun.pipeline_id == p.id, AgentRun.agent == "job_discovery")
                      .order_by(AgentRun.attempt)).scalars().all()
    assert [(r.status, r.attempt) for r in runs] == [("error", 1), ("ok", 2)]
    db.expire_all()
    assert db.get(Pipeline, p.id).status == "ok" and db.get(Candidate, c.id).search_status == "active"


def test_orchestrator_permanent_failure_is_partial(db, monkeypatch):
    from app.agents import company_research, orchestrator
    from app.models import AgentRun, Candidate
    c = _setup(db)
    db.commit()
    monkeypatch.setattr(company_research, "run", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    p, _ = orchestrator.start(db, db.get(Candidate, c.id))
    db.commit()
    assert orchestrator.run_pipeline(p.id) == "partial"
    errs = db.execute(select(AgentRun).where(AgentRun.pipeline_id == p.id, AgentRun.status == "error")).scalars().all()
    assert len(errs) == 3 and {e.agent for e in errs} == {"company_research"}
    ok = db.execute(select(AgentRun).where(AgentRun.pipeline_id == p.id, AgentRun.agent == "job_matching")).scalar_one()
    assert ok.status == "ok"   # later steps still ran


def test_one_pipeline_per_user_and_stale_recovery(db):
    import datetime as dt
    from app.agents import orchestrator
    from app.models import Candidate, Pipeline
    c = _setup(db)
    db.commit()
    p1, c1 = orchestrator.start(db, db.get(Candidate, c.id))
    p2, c2 = orchestrator.start(db, db.get(Candidate, c.id))
    assert c1 and not c2 and p1.id == p2.id
    p1.status, p1.heartbeat_at = "running", dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=2)
    db.commit()
    assert orchestrator.recover_stale() == 1   # re-queued and (inline) re-run
    db.expire_all()
    assert db.get(Pipeline, p1.id).status in ("ok", "partial")


def test_operator_toggle_skips_step(db):
    from app.agents import orchestrator
    from app.models import AgentRun, Candidate
    from app.quotas import save_operator_config
    c = _setup(db)
    save_operator_config(db, {"features": {"google_search": False}})
    db.commit()
    p, _ = orchestrator.start(db, db.get(Candidate, c.id))
    db.commit()
    orchestrator.run_pipeline(p.id)
    r = db.execute(select(AgentRun).where(AgentRun.pipeline_id == p.id, AgentRun.agent == "google_search")).scalar_one()
    assert r.status == "skipped" and r.stats["reason"] == "disabled_by_operator"


def test_scheduler_starts_due_pipelines(db):
    import datetime as dt
    from app import scheduler
    from app.models import Candidate, Pipeline
    c = _setup(db)
    c.search_status = "active"
    c.last_run_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1)
    db.commit()
    assert scheduler.schedule_due_pipelines() == 1
    assert scheduler.schedule_due_pipelines() == 0   # just ran
    db.expire_all()
    assert db.execute(select(Pipeline).where(Pipeline.candidate_id == c.id)).scalar_one().trigger == "scheduler"
    scheduler.purge()
    assert scheduler.replies_and_followups() == {"replies": 0, "followups": 0}
