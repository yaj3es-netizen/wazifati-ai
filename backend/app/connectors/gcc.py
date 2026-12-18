"""GCC geography + regional job portals.

Portals whose terms forbid automated access (LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Jadarat)
are DISCOVERY-LINK ONLY: we build a search URL the user opens themselves. Nothing here fetches them."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote, quote_plus

from ..textutil import contains_term, haversine_km, norm

DATA = Path(__file__).resolve().parent.parent / "data"

COUNTRY_TERMS = {
    "sa": ["saudi arabia", "saudi", "ksa", "kingdom of saudi arabia", "السعودية", "المملكة العربية السعودية", "المملكة"],
    "ae": ["united arab emirates", "uae", "الإمارات", "الامارات"],
    "qa": ["qatar", "قطر"],
    "kw": ["kuwait", "الكويت"],
    "bh": ["bahrain", "البحرين"],
    "om": ["oman", "sultanate of oman", "عمان", "سلطنة عمان"],
}
COUNTRY_NAMES = {"sa": "Saudi Arabia", "ae": "United Arab Emirates", "qa": "Qatar", "kw": "Kuwait", "bh": "Bahrain", "om": "Oman"}
REMOTE_RE_TERMS = ["remote", "anywhere", "work from home", "عن بعد", "عن بُعد"]

# Sites whose terms of service ban automation: discovery links only, never fetched or autofilled.
BLOCKED_AUTOMATION_HOSTS = ["linkedin.com", "indeed.com", "bayt.com", "gulftalent.com", "naukrigulf.com", "jadarat.sa",
                            "glassdoor.com", "monster.com", "tanqeeb.com"]


@lru_cache
def places() -> dict:
    return json.loads((DATA / "gcc_places.json").read_text(encoding="utf-8"))


def all_cities() -> list[dict]:
    return places()["cities"]


def city_by_id(cid: str) -> dict | None:
    return next((c for c in all_cities() if c["id"] == cid), None)


def detect_city(text: str | None) -> dict | None:
    hay = norm(text)
    best = None
    for c in all_cities():
        for term in [c["en"], c["ar"], *c.get("aliases", [])]:
            if contains_term(hay, term):
                pos = hay.find(norm(term))
                if best is None or pos < best[1]:
                    best = (c, pos)
    return best[0] if best else None


def detect_country(text: str | None, explicit: str | None = None) -> str | None:
    if explicit:
        e = explicit.strip().lower()
        if e in COUNTRY_NAMES:
            return e
        for cc, terms in COUNTRY_TERMS.items():
            if any(norm(t) == norm(e) for t in terms) or norm(COUNTRY_NAMES[cc]) == norm(e):
                return cc
    hay = norm(text)
    for cc, terms in COUNTRY_TERMS.items():
        if any(contains_term(hay, t) for t in terms):
            return cc
    city = detect_city(text)
    return city["cc"] if city else None


def is_remote(text: str | None) -> bool:
    hay = norm(text)
    return any(contains_term(hay, t) for t in REMOTE_RE_TERMS)


def tag_location(location_text: str | None, country_hint: str | None = None) -> dict:
    city = detect_city(location_text)
    cc = detect_country(location_text, country_hint) or (city["cc"] if city else None)
    return {"city": city["en"] if city else None, "country": cc, "remote": is_remote(location_text),
            "lat": city["lat"] if city else None, "lon": city["lon"] if city else None}


def location_score(job_tag: dict, cand_lat, cand_lon, cand_cc: str | None, radius_km: int) -> tuple[int, str]:
    """0..10 for the 'location compatibility' factor."""
    if job_tag.get("lat") is not None and cand_lat is not None:
        d = haversine_km(cand_lat, cand_lon, job_tag["lat"], job_tag["lon"])
        if d <= radius_km:
            return 10, f"within {int(d)} km"
        if d <= radius_km * 4:
            return 7, f"{int(d)} km away"
        if job_tag.get("country") and job_tag["country"] == cand_cc:
            return 5, "same country"
        return 2, f"{int(d)} km away"
    if job_tag.get("remote"):
        return 8, "remote"
    if job_tag.get("country") and job_tag["country"] == cand_cc:
        return 6, "same country (city not stated)"
    if job_tag.get("country") in COUNTRY_NAMES:
        return 3, "elsewhere in the GCC"
    return 0, "outside the GCC"


def in_gcc(job_tag: dict) -> bool:
    return job_tag.get("country") in COUNTRY_NAMES or (job_tag.get("remote") and job_tag.get("country") in (None, *COUNTRY_NAMES))


def portal_links(keyword: str, city_en: str, city_ar: str, cc: str = "sa") -> list[dict]:
    """User-opened search links for portals we must not automate."""
    k, c = quote_plus(keyword), quote_plus(city_en)
    country = COUNTRY_NAMES.get(cc, "Saudi Arabia")
    bayt_cc = {"sa": "saudi-arabia", "ae": "uae", "qa": "qatar", "kw": "kuwait", "bh": "bahrain", "om": "oman"}.get(cc, "saudi-arabia")
    slug = "-".join(keyword.lower().split())
    return [
        {"site": "LinkedIn", "url": f"https://www.linkedin.com/jobs/search/?keywords={k}&location={quote_plus(city_en + ', ' + country)}"},
        {"site": "Indeed", "url": f"https://{ 'sa' if cc == 'sa' else 'ae' if cc == 'ae' else 'www'}.indeed.com/jobs?q={k}&l={c}"},
        {"site": "Bayt", "url": f"https://www.bayt.com/en/{bayt_cc}/jobs/{quote(slug)}-jobs-in-{quote(city_en.lower().replace(' ', '-'))}/"},
        {"site": "GulfTalent", "url": f"https://www.gulftalent.com/jobs/search?keyword={k}&location={c}"},
        {"site": "Naukrigulf", "url": f"https://www.naukrigulf.com/{quote(slug)}-jobs-in-{quote(city_en.lower().replace(' ', '-'))}"},
        {"site": "Google Jobs", "url": f"https://www.google.com/search?q={quote_plus(keyword + ' ' + city_en)}&ibp=htl;jobs"},
        *([{"site": "Jadarat (جدارات)", "url": "https://jadarat.sa/ExploreJobs", "note": "Nafath sign-in required; search for: " + keyword}] if cc == "sa" else []),
    ]
