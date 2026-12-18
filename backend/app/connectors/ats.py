"""Public ATS job-board APIs (no auth). Each fetcher returns normalised job dicts.

Greenhouse  GET boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true   (developers.greenhouse.io/job-board.html)
Lever       GET api.lever.co/v0/postings/{site}?mode=json                     (github.com/lever/postings-api)
Ashby       GET api.ashbyhq.com/posting-api/job-board/{board}                 (developers.ashbyhq.com - public posting API)
SmartRecr.  GET api.smartrecruiters.com/v1/companies/{id}/postings             (developers.smartrecruiters.com/docs/posting-api)
Workable    GET apply.workable.com/api/v1/widget/accounts/{account}            (public careers widget feed)
Workday     POST {host}/wday/cxs/{tenant}/{site}/jobs  - undocumented, best effort, may break without notice.
"""
from __future__ import annotations

import html
import re

from .. import http
from .gcc import tag_location

ATS_HOST_PATTERNS = {
    "greenhouse": re.compile(r"(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io/(?:embed/job_board\?for=)?([A-Za-z0-9_-]+)"),
    "lever": re.compile(r"jobs\.(?:eu\.)?lever\.co/([A-Za-z0-9_.-]+)"),
    "ashby": re.compile(r"jobs\.ashbyhq\.com/([A-Za-z0-9_.%-]+)"),
    "smartrecruiters": re.compile(r"(?:careers|jobs)\.smartrecruiters\.com/([A-Za-z0-9_-]+)"),
    "workable": re.compile(r"apply\.workable\.com/([A-Za-z0-9_-]+)"),
    "workday": re.compile(r"([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com/(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_-]+)"),
}


def detect_ats(url: str) -> tuple[str, str] | None:
    for prov, pat in ATS_HOST_PATTERNS.items():
        m = pat.search(url or "")
        if m:
            if prov == "workday":
                return prov, f"{m.group(1)}|{m.group(2)}|{m.group(3)}"
            tok = m.group(1)
            if tok.lower() in ("jobs", "j", "embed", "api", "v1", "en", "careers"):
                continue
            return prov, tok
    return None


def _strip_html(s: str | None) -> str:
    s = html.unescape(s or "")
    s = re.sub(r"<(br|/p|/li|/h\d)[^>]*>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"[ \t]+", " ", re.sub(r"\n\s*\n+", "\n", s)).strip()


def _job(provider, company, title, location, url, apply_url=None, description=None, posted=None, country=None,
         salary=None, remote=None, raw_id=None) -> dict:
    tag = tag_location(location, country)
    if remote:
        tag["remote"] = True
    title = re.sub(r"&amp;?", "&", html.unescape(title or "")).strip()
    return {"source": provider, "company_name": company, "title": title, "location": location,
            "url": url, "apply_url": apply_url or url, "description": (description or "")[:20000], "posted_at": posted,
            "city": tag["city"], "country": tag["country"], "remote": tag["remote"], "lat": tag["lat"], "lon": tag["lon"],
            "salary": salary, "raw_id": str(raw_id) if raw_id is not None else None}


def greenhouse(token: str, company: str | None = None) -> list[dict]:
    d = http.get_json(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true", min_interval=0.3)
    out = []
    for j in (d or {}).get("jobs", []):
        out.append(_job("greenhouse", j.get("company_name") or company or token, j.get("title"),
                        (j.get("location") or {}).get("name"), j.get("absolute_url"),
                        description=_strip_html(j.get("content")), posted=j.get("first_published") or j.get("updated_at"),
                        raw_id=j.get("id")))
    return out


def lever(site: str, company: str | None = None) -> list[dict]:
    d = http.get_json(f"https://api.lever.co/v0/postings/{site}?mode=json", min_interval=0.5)
    out = []
    for j in d or []:
        cat = j.get("categories") or {}
        loc = cat.get("location") or ", ".join(cat.get("allLocations") or [])
        sal = j.get("salaryRange") or None
        out.append(_job("lever", company or site, j.get("text"), loc, j.get("hostedUrl"), j.get("applyUrl"),
                        j.get("descriptionPlain"), posted=j.get("createdAt"), country=j.get("country"),
                        remote=(j.get("workplaceType") == "remote"), salary=sal, raw_id=j.get("id")))
    return out


def ashby(board: str, company: str | None = None) -> list[dict]:
    d = http.get_json(f"https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true", min_interval=0.3)
    out = []
    for j in (d or {}).get("jobs", []):
        if j.get("isListed") is False:
            continue
        addr = ((j.get("address") or {}).get("postalAddress") or {})
        locs = [j.get("location") or ""] + [s.get("location", "") for s in j.get("secondaryLocations") or []]
        out.append(_job("ashby", company or board, j.get("title"), " / ".join(x for x in locs if x), j.get("jobUrl"),
                        j.get("applyUrl"), j.get("descriptionPlain"), posted=j.get("publishedAt"),
                        country=addr.get("addressCountry"), remote=j.get("isRemote"), raw_id=j.get("id")))
    return out


def smartrecruiters(company_id: str, company: str | None = None, country: str | None = None, pages: int = 2) -> list[dict]:
    out = []
    for p in range(pages):
        url = f"https://api.smartrecruiters.com/v1/companies/{company_id}/postings?limit=100&offset={p * 100}"
        if country:
            url += f"&country={country}"
        d = http.get_json(url, min_interval=0.6)
        content = (d or {}).get("content", [])
        for j in content:
            loc = j.get("location") or {}
            loc_txt = ", ".join(x for x in [loc.get("city"), loc.get("region"), loc.get("country", "").upper()] if x)
            out.append(_job("smartrecruiters", (j.get("company") or {}).get("name") or company or company_id, j.get("name"),
                            loc.get("fullLocation") or loc_txt,
                            f"https://jobs.smartrecruiters.com/{company_id}/{j.get('id')}",
                            posted=j.get("releasedDate"), country=loc.get("country"), remote=loc.get("remote"), raw_id=j.get("id")))
        if len(content) < 100:
            break
    return out


def workable(account: str, company: str | None = None) -> list[dict]:
    d = http.get_json(f"https://apply.workable.com/api/v1/widget/accounts/{account}", min_interval=0.5)
    out = []
    for j in (d or {}).get("jobs", []):
        loc = ", ".join(x for x in [j.get("city"), j.get("state"), j.get("country")] if x)
        cc = None
        for l in j.get("locations") or []:
            cc = (l.get("countryCode") or "").lower() or cc
        desc = " · ".join(x for x in [j.get("department"), j.get("function"), j.get("experience"), j.get("education"), j.get("employment_type")] if x)
        out.append(_job("workable", (d or {}).get("name") or company or account, j.get("title"), loc, j.get("url"),
                        j.get("application_url"), desc, posted=j.get("published_on"), country=cc,
                        remote=j.get("telecommuting"), raw_id=j.get("shortcode")))
    return out


def workday(spec: str, company: str | None = None, search: str = "", limit: int = 40) -> list[dict]:
    """spec = 'tenant|wdN|site'. Undocumented endpoint; failures are swallowed."""
    try:
        tenant, wd, site = spec.split("|")
    except ValueError:
        return []
    host = f"https://{tenant}.{wd}.myworkdayjobs.com"
    out = []
    for offset in range(0, limit, 20):
        r = http.post(f"{host}/wday/cxs/{tenant}/{site}/jobs", min_interval=1.0,
                      json={"appliedFacets": {}, "limit": 20, "offset": offset, "searchText": search})
        if r is None or r.status_code != 200:
            break
        try:
            posts = r.json().get("jobPostings", [])
        except ValueError:
            break
        for j in posts:
            path = j.get("externalPath", "")
            out.append(_job("workday", company or tenant, j.get("title"), j.get("locationsText"),
                            f"{host}/{site}{path}", posted=j.get("postedOn"), raw_id=path))
        if len(posts) < 20:
            break
    return out


FETCHERS = {"greenhouse": greenhouse, "lever": lever, "ashby": ashby, "smartrecruiters": smartrecruiters,
            "workable": workable, "workday": workday}


def fetch_board(provider: str, token: str, company: str | None = None, **kw) -> list[dict]:
    f = FETCHERS.get(provider)
    if not f:
        return []
    try:
        return f(token, company, **kw) if kw else f(token, company)
    except Exception:   # one broken board must never stop discovery
        return []
