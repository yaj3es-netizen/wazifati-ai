"""HTML helpers shared by google_search / company_research: schema.org JobPosting, links, contacts."""
from __future__ import annotations

import json
import re
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from ..textutil import EMAIL_RE, domain_of, normalize_phone

CAREER_WORDS = re.compile(r"career|careers|jobs|join[- ]us|work[- ]with[- ]us|vacanc|recruit|hiring|opportunit|وظائف|التوظيف|الوظائف|انضم|فرص|توظيف", re.I)
CONTACT_WORDS = re.compile(r"contact|about|اتصل|تواصل|من نحن", re.I)
HR_EMAIL_LOCAL = re.compile(r"^(hr|careers?|jobs|recruit(ment|ing)?|talent|hiring|cv|resumes?|employment|people|tawzeef|wazaef|hr\.?\w*)$", re.I)
GENERIC_EMAIL_LOCAL = re.compile(r"^(info|contact|hello|support|admin|office|enquir(y|ies)|inquir(y|ies)|sales)$", re.I)
EMAIL_BAD = re.compile(r"\.(png|jpg|jpeg|gif|webp|svg)$|example\.|sentry|wixpress|@2x", re.I)


def soup(html: str) -> BeautifulSoup:
    return BeautifulSoup(html or "", "html.parser")


def job_postings_jsonld(html: str, page_url: str) -> list[dict]:
    out = []
    s = soup(html)
    for tag in s.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(tag.string or tag.get_text() or "")
        except ValueError:
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for it in items:
            if not isinstance(it, dict) or "JobPosting" not in str(it.get("@type")):
                continue
            org = it.get("hiringOrganization") or {}
            loc = it.get("jobLocation") or {}
            loc = loc[0] if isinstance(loc, list) and loc else loc
            addr = (loc.get("address") if isinstance(loc, dict) else {}) or {}
            if isinstance(addr, str):
                addr = {"addressLocality": addr}
            sal = it.get("baseSalary") or {}
            val = sal.get("value") if isinstance(sal, dict) else {}
            out.append({
                "title": it.get("title"), "company_name": (org.get("name") if isinstance(org, dict) else str(org)) or None,
                "company_url": org.get("sameAs") or org.get("url") if isinstance(org, dict) else None,
                "location": ", ".join(x for x in [addr.get("addressLocality"), addr.get("addressRegion"), str(addr.get("addressCountry") or "")] if x),
                "country": addr.get("addressCountry") if isinstance(addr.get("addressCountry"), str) else None,
                "description": BeautifulSoup(it.get("description") or "", "html.parser").get_text(" ", strip=True)[:20000],
                "deadline": it.get("validThrough"), "posted_at": it.get("datePosted"),
                "url": it.get("url") or page_url, "remote": it.get("jobLocationType") == "TELECOMMUTE",
                "salary": {"min": (val or {}).get("minValue"), "max": (val or {}).get("maxValue"), "currency": sal.get("currency")} if isinstance(val, dict) and val else None,
            })
    return out


def links(html: str, base: str) -> list[tuple[str, str]]:
    out = []
    for a in soup(html).find_all("a", href=True):
        href = a["href"].strip()
        if href.startswith(("mailto:", "tel:", "javascript:", "#")):
            out.append((href, a.get_text(" ", strip=True)))
            continue
        out.append((urljoin(base, href), a.get_text(" ", strip=True)))
    return out


def career_links(html: str, base: str) -> list[str]:
    host = urlparse(base).netloc
    seen, out = set(), []
    for href, text in links(html, base):
        if href.startswith(("mailto:", "tel:")):
            continue
        if CAREER_WORDS.search(href) or CAREER_WORDS.search(text or ""):
            if href not in seen and (urlparse(href).netloc == host or any(x in href for x in ("greenhouse", "lever.co", "ashbyhq", "smartrecruiters", "workable", "myworkdayjobs", "successfactors", "taleo", "icims", "zoho"))):
                seen.add(href)
                out.append(href)
    return out[:8]


def contact_links(html: str, base: str) -> list[str]:
    host = urlparse(base).netloc
    return list(dict.fromkeys(h for h, t in links(html, base)
                              if not h.startswith(("mailto:", "tel:")) and urlparse(h).netloc == host and (CONTACT_WORDS.search(h) or CONTACT_WORDS.search(t or ""))))[:3]


def public_contacts(html: str, page_url: str) -> dict:
    """Emails / phones literally published on the page (mailto:, tel:, visible text). Never constructed."""
    text = soup(html).get_text(" ", strip=True)
    emails, phones = {}, {}
    for href, label in links(html, page_url):
        if href.startswith("mailto:"):
            e = href[7:].split("?")[0].strip().lower()
            if EMAIL_RE.fullmatch(e) and not EMAIL_BAD.search(e):
                emails[e] = label
        elif href.startswith("tel:"):
            p = normalize_phone(href[4:])
            if p:
                phones[p] = label
    for e in EMAIL_RE.findall(text):
        e = e.lower().strip(".")
        if not EMAIL_BAD.search(e):
            emails.setdefault(e, "")
    for m in re.findall(r"(?:\+|00)9\d{2}[\s-]?\d[\d\s-]{6,12}\d|\b9200\d{5}\b|\b8001\d{6}\b|\b05\d[\s-]?\d{3}[\s-]?\d{4}\b", text):
        p = normalize_phone(m) or (m if m.startswith(("9200", "8001")) else None)
        if p:
            phones.setdefault(p, "")
    site_dom = domain_of(page_url) or ""
    res = []
    for e, label in emails.items():
        local, dom = e.split("@", 1)
        kind = "recruiter" if HR_EMAIL_LOCAL.match(local) else "generic" if GENERIC_EMAIL_LOCAL.match(local) else "other"
        same_org = dom == site_dom or dom.endswith("." + site_dom) or site_dom.endswith("." + dom)
        res.append({"email": e, "kind": kind, "same_domain": same_org, "label": label})
    return {"emails": res, "phones": [{"phone": p, "label": l} for p, l in phones.items()]}
