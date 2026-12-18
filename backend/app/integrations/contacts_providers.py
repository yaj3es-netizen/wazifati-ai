"""Optional paid/free-credit contact providers, keyed by the operator.

Hunter Domain Search  GET api.hunter.io/v2/domain-search?domain=&department=hr   (Free plan: 50 credits/month shared by search (1 credit per email found) and verification (0.5); API access included - verified 2026-12-18 help.hunter.io)
Apollo People Search  POST api.apollo.io/api/v1/mixed_people/api_search          (search does not return emails; enrichment costs credits)
Only emails the provider marks as verified/valid are stored as `verified`; nothing is guessed from patterns."""
from __future__ import annotations

from .. import http
from ..config import get_settings


def hunter_domain(domain: str, limit: int = 10) -> list[dict]:
    s = get_settings()
    if not s.hunter_api_key:
        return []
    d = http.get_json("https://api.hunter.io/v2/domain-search",
                      params={"domain": domain, "department": "hr", "limit": limit, "api_key": s.hunter_api_key})
    out = []
    for e in ((d or {}).get("data") or {}).get("emails", []):
        ver = (e.get("verification") or {}).get("status")
        srcs = e.get("sources") or []
        out.append({"email": e.get("value"), "name": " ".join(x for x in [e.get("first_name"), e.get("last_name")] if x) or None,
                    "role": e.get("position"), "confidence": (e.get("confidence") or 0) / 100.0, "verification": ver,
                    "verified": ver == "valid" and bool(srcs), "source_url": (srcs[0].get("uri") if srcs else f"https://hunter.io/search/{domain}"),
                    "source_type": "hunter", "type": e.get("type")})
    return out


def apollo_people(domain: str, limit: int = 5) -> list[dict]:
    s = get_settings()
    if not s.apollo_api_key:
        return []
    r = http.post("https://api.apollo.io/api/v1/mixed_people/api_search",
                  headers={"x-api-key": s.apollo_api_key, "Content-Type": "application/json"},
                  json={"q_organization_domains_list": [domain], "per_page": limit,
                        "person_titles": ["talent acquisition", "recruiter", "recruitment manager", "hr business partner", "head of talent"]})
    if r is None or r.status_code != 200:
        return []
    out = []
    for p in (r.json() or {}).get("people", []):
        out.append({"name": p.get("name") or p.get("first_name"), "role": p.get("title"), "email": None, "verified": False,
                    "confidence": 0.4, "source_url": f"https://app.apollo.io/#/people/{p.get('id')}", "source_type": "apollo"})
    return out
