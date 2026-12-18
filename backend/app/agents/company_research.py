"""company_research agent: crawl an employer's OFFICIAL website (robots.txt respected, >=1.5 s per host,
max ~6 pages) to find its careers page, the ATS it uses (cross-reference vacancies), JSON-LD job postings,
and contact details literally published on its own pages. Results feed job_discovery + recruiter_finder."""
from __future__ import annotations

import datetime as dt

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import http
from ..connectors import ats
from ..connectors.gcc import tag_location
from ..models import CandidateCompany, Company, now
from ..quotas import try_consume
from . import pages
from .common import agent_run, upsert_job


def research_company(db: Session, comp: Company, max_pages: int = 6) -> dict:
    if not comp.website:
        return {"skipped": "no_website"}
    site = comp.website if comp.website.startswith("http") else "https://" + comp.website
    visited, found_contacts, jobs_added = [], {"emails": [], "phones": []}, 0
    queue = [site]
    if comp.careers_url:
        queue.insert(0, comp.careers_url)
    careers = comp.careers_url
    while queue and len(visited) < max_pages:
        url = queue.pop(0)
        if url in visited:
            continue
        visited.append(url)
        r = http.get(url, polite=True)
        if r is None or r.status_code != 200 or "html" not in r.headers.get("content-type", "html"):
            continue
        html = r.text
        det = ats.detect_ats(html) or ats.detect_ats(str(r.url))
        if det and not comp.ats_provider:
            comp.ats_provider, comp.ats_token = det
        for jp in pages.job_postings_jsonld(html, str(r.url)):
            if jp.get("title"):
                tag = tag_location(jp.get("location"), jp.get("country"))
                upsert_job(db, {**jp, "source": "careers_page", "company_name": comp.name, "city": tag["city"],
                                "country": tag["country"] or comp.country, "remote": jp.get("remote") or tag["remote"],
                                "source_url": str(r.url)}, comp)
                jobs_added += 1
        c = pages.public_contacts(html, str(r.url))
        for e in c["emails"]:
            e["source_url"] = str(r.url)
            if e["email"] not in {x["email"] for x in found_contacts["emails"]}:
                found_contacts["emails"].append(e)
        for p in c["phones"]:
            p["source_url"] = str(r.url)
            if p["phone"] not in {x["phone"] for x in found_contacts["phones"]}:
                found_contacts["phones"].append(p)
        if len(visited) == 1 or url == careers:
            cl = pages.career_links(html, str(r.url))
            if cl and not careers:
                careers = cl[0]
            for l in cl[:2]:
                d2 = ats.detect_ats(l)
                if d2 and not comp.ats_provider:
                    comp.ats_provider, comp.ats_token = d2
                elif l not in queue:
                    queue.insert(0, l)
            for l in pages.contact_links(html, str(r.url)):
                if l not in queue:
                    queue.append(l)
    comp.careers_url = careers
    comp.researched_at = now()
    comp.research = {**(comp.research or {}), "pages": visited, "contacts": found_contacts,
                     "jobs_from_jsonld": jobs_added, "at": dt.date.today().isoformat()}
    db.flush()
    return {"pages": len(visited), "careers_url": careers, "ats": comp.ats_provider, "emails": len(found_contacts["emails"]),
            "jobs": jobs_added}


def run(db: Session, candidate, pipeline_id: str | None = None, max_companies: int = 10) -> dict:
    with agent_run(db, "company_research", candidate.id, pipeline_id) as rec:
        stale = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=14)
        rows = db.execute(select(Company).join(CandidateCompany, CandidateCompany.company_id == Company.id)
                          .where(CandidateCompany.candidate_id == candidate.id, Company.website.is_not(None))
                          .order_by(CandidateCompany.distance_km.asc().nulls_last())).scalars().all()
        todo = [c for c in rows if c.researched_at is None or (c.researched_at.replace(tzinfo=c.researched_at.tzinfo or dt.timezone.utc) < stale)]
        stats = {"companies": 0, "careers_pages": 0, "ats_found": 0, "emails": 0, "jobs": 0}
        for comp in todo[:max_companies]:
            if not try_consume(db, candidate.id, "company_crawls"):
                stats["quota_hit"] = True
                break
            res = research_company(db, comp)
            stats["companies"] += 1
            stats["careers_pages"] += 1 if res.get("careers_url") else 0
            stats["ats_found"] += 1 if res.get("ats") else 0
            stats["emails"] += res.get("emails", 0)
            stats["jobs"] += res.get("jobs", 0)
        rec.stats = stats
        return stats
