"""Web search providers for the dorking agent, in order of preference:
1. Google Custom Search JSON API - ONLY for operators who already had access (closed to new customers;
   Google discontinues it on 2027-01-01: developers.google.com/custom-search/v1/overview).
2. Self-hosted SearXNG (open source, AGPL, runs as its own container; we only call its JSON API).
3. Brave Search API (optional key).
Returns [{title, url, snippet}]."""
from __future__ import annotations

import datetime as dt

from .. import http
from ..config import get_settings


def provider_name() -> str | None:
    s = get_settings()
    if s.google_cse_api_key and s.google_cse_cx and dt.date.today() < dt.date(2027, 1, 1):
        return "google_cse"
    if s.searxng_url:
        return "searxng"
    if s.brave_search_api_key:
        return "brave"
    return None


def google_cse(q: str, num: int = 10) -> list[dict]:
    s = get_settings()
    d = http.get_json("https://www.googleapis.com/customsearch/v1",
                      params={"key": s.google_cse_api_key, "cx": s.google_cse_cx, "q": q, "num": min(num, 10), "gl": "sa"})
    return [{"title": i.get("title"), "url": i.get("link"), "snippet": i.get("snippet")} for i in (d or {}).get("items", [])]


def searxng(q: str, num: int = 10) -> list[dict]:
    s = get_settings()
    d = http.get_json(f"{s.searxng_url.rstrip('/')}/search", params={"q": q, "format": "json", "language": "all", "safesearch": 1},
                      min_interval=1.0)
    return [{"title": i.get("title"), "url": i.get("url"), "snippet": i.get("content")} for i in (d or {}).get("results", [])][:num]


def brave(q: str, num: int = 10) -> list[dict]:
    s = get_settings()
    d = http.get_json("https://api.search.brave.com/res/v1/web/search", params={"q": q, "count": num, "country": "SA"},
                      headers={"X-Subscription-Token": s.brave_search_api_key, "Accept": "application/json"}, min_interval=1.1)
    return [{"title": i.get("title"), "url": i.get("url"), "snippet": i.get("description")} for i in ((d or {}).get("web") or {}).get("results", [])]


def search(q: str, num: int = 10) -> list[dict]:
    p = provider_name()
    return {"google_cse": google_cse, "searxng": searxng, "brave": brave}.get(p, lambda *_: [])(q, num) if p else []
