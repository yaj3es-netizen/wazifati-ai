"""google_search agent (GCC dorking discovery).

Builds SAFE Arabic/English search-operator queries from the candidate's titles + city, runs them through the
configured provider (Google CSE for legacy customers, self-hosted SearXNG, or Brave), and keeps only public job
pages / official careers pages. It never searches for CVs, credentials, personal data or exposed files."""
from __future__ import annotations

import re

from sqlalchemy.orm import Session

from .. import http
from ..connectors import ats
from ..connectors.gcc import BLOCKED_AUTOMATION_HOSTS, tag_location
from ..integrations import search as search_api
from ..models import DiscoveryQuery
from ..quotas import try_consume
from ..textutil import domain_of
from . import pages
from .common import agent_run, upsert_company, upsert_job

# Anything that smells like hunting for people's data instead of vacancies is refused.
UNSAFE = re.compile(r"filetype:|ext:|inurl:(cv|resume|admin|login|wp-)|intitle:\"?index of|password|passwd|credentials|\.sql\b|\.env\b|"
                    r"\bcv\b|resume|سيرة ذاتية|السيرة الذاتية|رقم الهوية|national id|iqama number|leak|dump", re.I)

EN_TEMPLATES = [
    'site:boards.greenhouse.io "{country}" {title}',
    'site:jobs.lever.co "{country}" {title}',
    'site:jobs.ashbyhq.com "{city}" {title}',
    'site:apply.workable.com "{city}" {title}',
    'site:myworkdayjobs.com "{city}" {title}',
    'intitle:careers "{city}" "{title}" apply',
    '"{title}" "{city}" hiring "apply now"',
    '"Talent Acquisition" "{city}" careers {title}',
]
AR_TEMPLATES = [
    '"وظائف شاغرة" "{city_ar}" {title_ar}',
    '"{title_ar}" "{city_ar}" "قدم الآن"',
    '"فرص وظيفية" "{city_ar}" التوظيف {title_ar}',
    'site:*.sa/careers "وظائف" {title_ar}',
]
JOBISH = re.compile(r"job|career|vacanc|position|opening|hiring|apply|وظيف|وظائف|شاغر|توظيف|فرصة", re.I)
COUNTRY_EN = {"sa": "Saudi Arabia", "ae": "United Arab Emirates", "qa": "Qatar", "kw": "Kuwait", "bh": "Bahrain", "om": "Oman"}


def build_queries(titles_en: list[str], titles_ar: list[str], city_en: str, city_ar: str, cc: str, limit: int = 8) -> list[str]:
    country = COUNTRY_EN.get(cc or "sa", "Saudi Arabia")
    qs = []
    t_en = (titles_en or ["jobs"])[:2]
    t_ar = (titles_ar or ["وظائف"])[:1]
    for i, tpl in enumerate(EN_TEMPLATES):
        qs.append(tpl.format(country=country, city=city_en, title=t_en[i % len(t_en)]))
    for tpl in AR_TEMPLATES:
        qs.append(tpl.format(city_ar=city_ar or city_en, title_ar=t_ar[0]))
    safe = [q for q in qs if not UNSAFE.search(q)]
    # interleave EN/AR so a small quota still covers both languages
    en, ar = safe[: len(EN_TEMPLATES)], safe[len(EN_TEMPLATES):]
    mixed = [x for pair in zip(en, ar + [None] * len(en)) for x in pair if x]
    return mixed[:limit]


def blocked(url: str) -> bool:
    d = domain_of(url) or ""
    return any(d == h or d.endswith("." + h) for h in BLOCKED_AUTOMATION_HOSTS)


def handle_result(db: Session, r: dict, fetch_pages: bool) -> dict:
    url, title, snippet = r.get("url") or "", r.get("title") or "", r.get("snippet") or ""
    if not url.startswith("http"):
        return {"skipped": "bad_url"}
    det = ats.detect_ats(url)
    if det:   # cross-reference: register the employer's public ATS board for job_discovery
        prov, tok = det
        name = tok.split("|")[0].replace("-", " ").title()
        upsert_company(db, name, source="search", ats_provider=prov, ats_token=tok, source_ref=url)
        return {"ats_board": f"{prov}:{tok}"}
    if blocked(url):
        # only single postings (numeric id in the path), never list/search pages; stored as link-only
        if JOBISH.search(title) and re.search(r"\d{5,}", url.split("?")[0]):
            tag = tag_location(f"{title} {snippet}")
            site = next(h for h in BLOCKED_AUTOMATION_HOSTS if (domain_of(url) or "").endswith(h)).split(".")[0].title()
            clean = re.sub(r"\s*[|\-–]\s*(linkedin|indeed|bayt|gulftalent|naukrigulf|jadarat|glassdoor)[^|]*$", "", title, flags=re.I).strip()
            m = re.match(r"(.+?) hiring (.+?)(?: in (.+))?$", clean, re.I)
            company, jtitle = (m.group(1), m.group(2)) if m else (f"{site} listing", clean.split(" - ")[0])
            j = {"source": "search", "company_name": company[:120], "title": jtitle[:200],
                 "location": tag.get("city") or "", "url": url, "city": tag["city"], "country": tag["country"], "remote": tag["remote"],
                 "apply_mode": "external_only", "source_url": url}
            upsert_job(db, j)
            return {"job": "external_only"}
        return {"skipped": "blocked_site"}
    if not JOBISH.search(f"{title} {url}"):
        return {"skipped": "not_job"}
    if fetch_pages:
        resp = http.get(url, polite=True)
        if resp is not None and resp.status_code == 200 and "html" in resp.headers.get("content-type", ""):
            found = pages.job_postings_jsonld(resp.text, url)
            n = 0
            for jp in found:
                if not jp.get("title"):
                    continue
                tag = tag_location(jp.get("location"), jp.get("country"))
                comp_name = jp.get("company_name") or domain_of(url)
                comp = upsert_company(db, comp_name, website=jp.get("company_url") or f"https://{domain_of(url)}", source="search")
                upsert_job(db, {**jp, "source": "search", "company_name": comp_name, "city": tag["city"], "country": tag["country"],
                                "remote": jp.get("remote") or tag["remote"], "apply_mode": "extension", "source_url": url}, comp)
                n += 1
            if n:
                return {"jobs": n}
            # a careers page without structured data: remember it on the company for company_research
            comp = upsert_company(db, domain_of(url), website=f"https://{domain_of(url)}", source="search")
            if pages.CAREER_WORDS.search(url) and not comp.careers_url:
                comp.careers_url = url
            return {"careers_page": url}
    return {"skipped": "no_fetch"}


def run(db: Session, candidate, profile: dict, pipeline_id: str | None = None, max_queries: int = 6, fetch_pages: bool = True) -> dict:
    with agent_run(db, "google_search", candidate.id, pipeline_id) as rec:
        prov = search_api.provider_name()
        if not prov:
            rec.status = "skipped"
            rec.stats = {"reason": "no_search_provider"}
            return rec.stats
        from ..connectors.gcc import detect_city
        city = detect_city(candidate.location_city or candidate.location_label or "") or {}
        titles = profile.get("titles") or []
        t_en = [t for t in titles if not re.search(r"[\u0600-\u06FF]", t)] + (profile.get("titles_derived") or [])
        t_ar = [t for t in titles if re.search(r"[\u0600-\u06FF]", t)]
        qs = build_queries(t_en, t_ar, city.get("en") or candidate.location_city or "Riyadh", city.get("ar") or "", candidate.location_country or "sa", max_queries)
        stats = {"provider": prov, "queries": 0, "results": 0, "jobs": 0, "boards": 0, "careers_pages": 0}
        for q in qs:
            if not try_consume(db, candidate.id, "search_queries"):
                stats["quota_hit"] = True
                break
            res = search_api.search(q, 10)
            db.add(DiscoveryQuery(candidate_id=candidate.id, provider=prov, query=q, results=len(res)))
            stats["queries"] += 1
            stats["results"] += len(res)
            for r in res:
                out = handle_result(db, r, fetch_pages)
                stats["jobs"] += out.get("jobs", 0) + (1 if out.get("job") else 0)
                stats["boards"] += 1 if out.get("ats_board") else 0
                stats["careers_pages"] += 1 if out.get("careers_page") else 0
        rec.stats = stats
        return stats
