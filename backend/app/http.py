"""Outbound HTTP: one client, polite crawling (robots.txt, per-host delay, identifying UA) and a
fixture mode (HTTP_FIXTURES_DIR) that replays recorded responses so tests never touch the network."""
from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.robotparser
from urllib.parse import urlparse

import httpx

from .config import get_settings

_lock = threading.Lock()
_last_hit: dict[str, float] = {}
_robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
_client: httpx.Client | None = None
_fixture_routes: list[dict] | None = None


class FixtureTransport(httpx.BaseTransport):
    """Matches requests against <dir>/index.json: [{"method":"GET","match":"regex","file":"x.json","status":200}]."""

    def __init__(self, root: str):
        self.root = root
        with open(os.path.join(root, "index.json"), encoding="utf-8") as fh:
            self.routes = json.load(fh)
        self.calls: list[str] = []
        self.requests: list[httpx.Request] = []
        self.overrides: list[dict] = []     # tests: routes consulted before index.json

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.calls.append(f"{request.method} {url}")
        request.read()
        self.requests.append(request)
        for r in self.overrides + self.routes:
            if r.get("method", "GET") != request.method:
                continue
            if re.search(r["match"], url):
                status = r.get("status", 200)
                body = b""
                if r.get("file"):
                    with open(os.path.join(self.root, r["file"]), "rb") as fh:
                        body = fh.read()
                elif "body" in r:
                    body = json.dumps(r["body"]).encode() if not isinstance(r["body"], str) else r["body"].encode()
                ctype = r.get("content_type") or ("application/json" if (r.get("file", "").endswith(".json") or isinstance(r.get("body"), (dict, list))) else "text/html; charset=utf-8")
                return httpx.Response(status, content=body, headers={"content-type": ctype}, request=request)
        return httpx.Response(404, content=b"no fixture", request=request)


def client() -> httpx.Client:
    global _client
    if _client is None:
        s = get_settings()
        kw = dict(timeout=httpx.Timeout(20.0, connect=10.0), follow_redirects=True,
                  headers={"User-Agent": s.user_agent, "Accept-Language": "ar,en;q=0.8"})
        if s.http_fixtures_dir:
            kw["transport"] = FixtureTransport(s.http_fixtures_dir)
        _client = httpx.Client(**kw)
    return _client


def reset_client() -> None:
    global _client
    if _client is not None:
        _client.close()
    _client = None
    _robots.clear()
    _last_hit.clear()


def fixture_transport() -> FixtureTransport | None:
    t = getattr(client(), "_transport", None)
    return t if isinstance(t, FixtureTransport) else None


def fixture_calls() -> list[str]:
    t = fixture_transport()
    return t.calls if t else []


def _throttle(host: str, min_interval: float) -> None:
    if get_settings().http_fixtures_dir:
        return
    with _lock:
        wait = _last_hit.get(host, 0) + min_interval - time.monotonic()
        _last_hit[host] = time.monotonic() + max(wait, 0)
    if wait > 0:
        time.sleep(wait)


def allowed_by_robots(url: str) -> bool:
    p = urlparse(url)
    base = f"{p.scheme}://{p.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            r = client().get(base + "/robots.txt", timeout=10)
            if r.status_code >= 400:
                _robots[base] = None          # no robots.txt => allowed
            else:
                rp.parse(r.text.splitlines())
                _robots[base] = rp
        except httpx.HTTPError:
            _robots[base] = None
    rp = _robots[base]
    return True if rp is None else rp.can_fetch(get_settings().user_agent, url)


def get(url: str, *, polite: bool = False, min_interval: float = 0.0, **kw) -> httpx.Response | None:
    """GET with optional robots.txt check + per-host delay. Returns None when disallowed or on network error."""
    host = urlparse(url).netloc
    if polite:
        if not allowed_by_robots(url):
            return None
        min_interval = max(min_interval, 1.5)
    if min_interval:
        _throttle(host, min_interval)
    try:
        return client().get(url, **kw)
    except httpx.HTTPError:
        return None


def post(url: str, *, min_interval: float = 0.0, **kw) -> httpx.Response | None:
    if min_interval:
        _throttle(urlparse(url).netloc, min_interval)
    try:
        return client().post(url, **kw)
    except httpx.HTTPError:
        return None


def get_json(url: str, **kw):
    r = get(url, **kw)
    if r is None or r.status_code != 200:
        return None
    try:
        return r.json()
    except ValueError:
        return None
