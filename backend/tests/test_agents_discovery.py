"""cv_parser, connectors, job_discovery, location_intelligence, company_research, recruiter_finder, google_search."""
from __future__ import annotations

import pytest
from sqlalchemy import select

from conftest import cv_bytes


# ------------------------------------------------------------------ cv_parser
@pytest.mark.parametrize("name", ["cv-en.pdf", "cv-en.docx", "cv-en.txt"])
def test_cv_parser_english(name):
    from app.agents import cv_parser
    r = cv_parser.run(name, cv_bytes(name))
    p = r["profile"]
    assert p["name"] == "SARA AL-QAHTANI" or p["name"].lower() == "sara al-qahtani"
    assert p["email"] == "sara.qahtani@example.com" and p["phone"] == "+966551234567"
    assert p["city"] == "Riyadh" and p["degree_level"] == "bachelor" and p["lang"] == "en"
    assert {"Python", "SQL", "Power BI"} <= set(p["skills"])
    assert p["nationality"] == "Saudi"
    kinds = {f["kind"] for f in r["facts"]}
    assert {"name", "email", "phone", "skill", "degree"} <= kinds
    assert all(f["evidence"] for f in r["facts"] if f["kind"] in ("email", "skill"))


@pytest.mark.parametrize("name", ["cv-ar.pdf", "cv-ar.docx", "cv-ar.txt"])
def test_cv_parser_arabic(name):
    from app.agents import cv_parser
    p = cv_parser.run(name, cv_bytes(name))["profile"]
    assert p["lang"] == "ar" and p["phone"] == "+966501234567" and p["city"] == "Jeddah"
    assert "محاسب" in p["titles"] and "accountant" in p["families"]
    assert p["degree_level"] == "bachelor" and "IFRS" in p["skills"]


def test_cv_parser_rejects_empty():
    from app.agents import cv_parser
    with pytest.raises(ValueError):
        cv_parser.run("x.txt", b"hi")


def test_missing_essentials_never_invented():
    from app.agents.cv_parser import missing_essentials
    assert missing_essentials({"families": ["nurse"]}, None, None) == ["nationality", "work_authorization", "professional_license"]
    assert missing_essentials({"families": ["nurse"], "licenses": ["SCFHS 1"]}, "Saudi", "citizen") == []


# ------------------------------------------------------------------ connectors
def test_ats_connectors_parse_fixtures():
    from app.connectors import ats
    gh = ats.greenhouse("tamara")
    assert len(gh) == 7 and gh[0]["city"] == "Jeddah" and gh[0]["country"] == "sa" and "IFRS" in gh[0]["description"]
    lv = ats.lever("palantir")
    assert lv and all(j["source"] == "lever" for j in lv)
    wk = ats.workable("salla")
    assert any(j["city"] == "Jeddah" for j in wk)
    sr = ats.smartrecruiters("DeliveryHero", country="sa")
    assert sr and sr[0]["country"] == "sa"
    ash = ats.ashby("ramp")
    assert ash and ash[0]["source"] == "ashby"
    assert ats.fetch_board("greenhouse", "does-not-exist") == []
    assert ats.fetch_board("nope", "x") == []


def test_detect_ats_and_gcc_tagging():
    from app.connectors import ats, gcc
    assert ats.detect_ats("https://boards.greenhouse.io/tamara/jobs/1") == ("greenhouse", "tamara")
    assert ats.detect_ats("https://jobs.lever.co/foodics/abc") == ("lever", "foodics")
    assert ats.detect_ats("https://acme.wd3.myworkdayjobs.com/en-US/External/job/x") == ("workday", "acme|wd3|External")
    t = gcc.tag_location("الرياض، المملكة العربية السعودية")
    assert t["city"] == "Riyadh" and t["country"] == "sa"
    assert gcc.in_gcc({"country": "ae", "remote": False}) and not gcc.in_gcc({"country": "gb", "remote": False})
    links = gcc.portal_links("Accountant", "Jeddah", "جدة", "sa")
    assert {l["site"] for l in links} >= {"LinkedIn", "Indeed", "Bayt", "GulfTalent", "Naukrigulf", "Jadarat (جدارات)"}


# ------------------------------------------------------------------ job_discovery
def test_job_discovery_filters_gcc_and_dedupes(db):
    from app.agents import job_discovery
    from app.models import AgentRun, Job
    r1 = job_discovery.run(db, None, "sa")
    db.commit()
    assert r1["new"] > 0 and r1["gcc"] <= r1["postings"]
    titles = {j.title for j in db.execute(select(Job)).scalars()}
    assert "Accountant" in titles
    assert not db.execute(select(Job).where(Job.location.like("%London%"))).first()
    r2 = job_discovery.run(db, None, "sa")
    db.commit()
    assert r2["new"] == 0   # dedupe keys
    runs = db.execute(select(AgentRun).where(AgentRun.agent == "job_discovery")).scalars().all()
    assert len(runs) == 2 and all(r.status == "ok" for r in runs)


# ------------------------------------------------------------------ location_intelligence / company_research / recruiter_finder
def _cand(db, **kw):
    from app.models import Candidate, Permission
    c = Candidate(lat=21.4858, lon=39.1925, location_city="Jeddah", location_country="sa", radius_km=25,
                  profile={"families": ["accountant"], "titles": ["Accountant"], "skills": ["Excel", "IFRS"]}, **kw)
    db.add(c)
    db.flush()
    db.add(Permission(candidate_id=c.id))
    db.flush()
    return c


def test_location_intelligence_osm_then_places(db, setenv):
    from app.agents import location_intelligence
    c = _cand(db)
    r = location_intelligence.run(db, c, c.profile)
    assert r["source"] == "osm" and r["found"] == 3 and r["with_website"] == 1
    rows = location_intelligence.employers_for(db, c.id)
    assert rows[0][0].name in ("Red Sea Trading Co.", "Al Andalus Medical Center", "Jeddah Logistics Hub")
    db.commit()
    setenv(GOOGLE_MAPS_API_KEY="maps-key")
    c2 = _cand(db)
    r = location_intelligence.run(db, c2, c2.profile)
    assert r["source"] == "places" and r["found"] >= 1


def test_location_intelligence_without_location(db):
    from app.agents import location_intelligence
    from app.models import Candidate
    c = Candidate(profile={})
    db.add(c)
    db.flush()
    assert location_intelligence.run(db, c, {})["reason"] == "no_location"


def test_company_research_and_recruiter_finder(db):
    from app.agents import company_research, location_intelligence, recruiter_finder
    from app.models import Contact, ContactEvidence, Job
    c = _cand(db)
    location_intelligence.run(db, c, c.profile)
    r = company_research.run(db, c)
    assert r["companies"] == 1 and r["careers_pages"] == 1 and r["jobs"] == 1
    job = db.execute(select(Job).where(Job.source == "careers_page")).scalar_one()
    assert job.title == "Junior Accountant" and job.salary_min == 6000 and job.city == "Jeddah"
    rf = recruiter_finder.run(db, c, use_providers=False)
    assert rf["verified"] >= 1
    hr = db.execute(select(Contact).where(Contact.email == "careers@redsea-trading.sa")).scalar_one()
    assert hr.verified and hr.kind == "recruiter"
    ev = db.execute(select(ContactEvidence).where(ContactEvidence.contact_id == hr.id)).scalar_one()
    assert ev.source_url.endswith("/careers") and ev.source_type == "official_site"
    osm = db.execute(select(Contact).where(Contact.email == "info@andalus-med.sa")).scalars().all()
    assert all(not x.verified for x in osm)   # OSM-tagged email is not "verified"


def test_recruiter_finder_providers_only_keep_verified(db, setenv):
    setenv(HUNTER_API_KEY="hk", APOLLO_API_KEY="ak")
    from app.agents import company_research, location_intelligence, recruiter_finder
    from app.models import Contact
    c = _cand(db)
    location_intelligence.run(db, c, c.profile)
    company_research.run(db, c)
    recruiter_finder.run(db, c, use_providers=True)
    noura = db.execute(select(Contact).where(Contact.email == "noura.hr@redsea-trading.sa")).scalar_one()
    assert noura.verified and noura.name == "Noura Alharbi"
    guess = db.execute(select(Contact).where(Contact.email == "guess@redsea-trading.sa")).scalar_one()
    assert not guess.verified
    assert not db.execute(select(Contact).where(Contact.name == "Khalid A.")).first()   # Apollo search has no email -> not stored


# ------------------------------------------------------------------ google_search
def test_google_search_safe_queries():
    from app.agents.google_search import UNSAFE, build_queries
    qs = build_queries(["Accountant"], ["محاسب"], "Jeddah", "جدة", "sa", 8)
    assert len(qs) == 8 and any("site:boards.greenhouse.io" in q for q in qs) and any("وظائف" in q or "قدم الآن" in q for q in qs)
    assert all(not UNSAFE.search(q) for q in qs)
    assert UNSAFE.search('filetype:pdf "cv" Jeddah') and UNSAFE.search('"السيرة الذاتية" جدة')


def test_google_search_run(db):
    from app.agents import google_search
    from app.models import Company, DiscoveryQuery, Job
    c = _cand(db)
    r = google_search.run(db, c, c.profile, max_queries=2)
    assert r["provider"] == "searxng" and r["queries"] == 2 and r["boards"] >= 1
    assert db.execute(select(Company).where(Company.ats_provider == "greenhouse", Company.ats_token == "careem")).first()
    li = db.execute(select(Job).where(Job.url.like("%linkedin.com%"))).scalar_one()
    assert li.apply_mode == "external_only" and li.company_name == "Almarai" and li.title == "Accountant"
    assert not db.execute(select(Job).where(Job.url.like("%bayt.com%"))).first()   # list pages ignored
    ar = db.execute(select(Job).where(Job.title == "محاسب عام")).scalar_one()
    assert ar.city == "Jeddah" and ar.source == "search"
    assert len(db.execute(select(DiscoveryQuery)).scalars().all()) == 2


def test_google_search_skipped_without_provider(db, setenv):
    setenv(SEARXNG_URL="")
    from app.agents import google_search
    c = _cand(db)
    assert google_search.run(db, c, c.profile)["reason"] == "no_search_provider"


def test_search_quota(db):
    from app.agents import google_search
    from app.quotas import save_operator_config
    save_operator_config(db, {"quotas": {"search_queries": 1}})
    c = _cand(db)
    r = google_search.run(db, c, c.profile, max_queries=5)
    assert r["queries"] == 1 and r["quota_hit"]


def test_overpass_failover_parks_dead_mirror_and_caches(db, setenv):
    """Jeddah employer search: a dead first mirror must not empty the search; the next mirror answers,
    the dead one is parked for later selectors, and a repeat search is served from cache."""
    setenv(OVERPASS_URL="https://overpass-api.de/api/interpreter,https://mirror.test/api/interpreter")
    from app import http
    from app.integrations import maps
    t = http.fixture_transport()
    t.overrides[:] = [{"method": "POST", "match": r"overpass-api\.de", "status": 502, "body": "bad gateway"},
                      {"method": "POST", "match": r"mirror\.test", "file": "overpass-jeddah.json"}]
    found = maps.overpass_employers(21.4858, 39.1925, 25, 40)
    assert len(found) == 3 and found[0]["website"]
    dead = [c for c in t.calls if "overpass-api.de" in c]
    assert len(dead) == 1                       # parked after the first failure, not retried per selector
    assert "https://overpass-api.de/api/interpreter" in maps._overpass_down
    n = len(t.calls)
    assert maps.overpass_employers(21.4858, 39.1925, 25, 40) == found
    assert len(t.calls) == n                    # cached


def test_location_intelligence_reports_osm_unavailable(db, setenv):
    from app import http
    from app.agents import location_intelligence
    http.fixture_transport().overrides[:] = [{"method": "POST", "match": r"interpreter", "status": 503, "body": "busy"}]
    c = _cand(db)
    r = location_intelligence.run(db, c, c.profile)
    assert r["found"] == 0 and r["reason"] == "osm_unavailable"
