"""Location services.

Google Places API (New) when GOOGLE_MAPS_API_KEY is set:
  - Autocomplete (New)  POST places.googleapis.com/v1/places:autocomplete   (Essentials, 10k free/month)
  - Place Details       GET  places.googleapis.com/v1/places/{id}          (field mask location,formattedAddress -> Essentials)
  - Text Search (New)   POST places.googleapis.com/v1/places:searchText    (Pro fields: displayName, websiteUri is Enterprise)
  - Nearby Search (New) POST places.googleapis.com/v1/places:searchNearby
Free fallback (no key):
  - Offline GCC city/district list for type-ahead (Nominatim forbids autocomplete).
  - Nominatim /search on explicit submit, /reverse for browser geolocation (max 1 req/s, cached).
  - Overpass API for offices/companies around a point.
"""
from __future__ import annotations

import time
from functools import lru_cache

from .. import http
from ..config import get_settings
from ..connectors.gcc import all_cities, places as gcc_places
from ..textutil import haversine_km, norm

PLACES = "https://places.googleapis.com/v1"


def _gheaders(mask: str) -> dict:
    return {"X-Goog-Api-Key": get_settings().google_maps_api_key, "X-Goog-FieldMask": mask}


# ------------------------------------------------------------------ autocomplete / resolve
def local_suggest(q: str, limit: int = 8) -> list[dict]:
    qn = norm(q)
    if not qn:
        return []
    out = []
    for c in all_cities():
        names = [c["en"], c["ar"], *c.get("aliases", [])]
        if any(norm(n).startswith(qn) or qn in norm(n) for n in names):
            out.append({"id": f"local:city:{c['id']}", "label_en": f"{c['en']}", "label_ar": c["ar"], "lat": c["lat"],
                        "lon": c["lon"], "cc": c["cc"], "city": c["en"], "source": "local"})
    for d in gcc_places()["districts"]:
        city = next(c for c in all_cities() if c["id"] == d["city"])
        if qn in norm(d["en"]) or qn in norm(d["ar"]):
            out.append({"id": f"local:district:{d['city']}:{d['en']}", "label_en": f"{d['en']}, {city['en']}",
                        "label_ar": f"{d['ar']}، {city['ar']}", "lat": d["lat"], "lon": d["lon"], "cc": city["cc"],
                        "city": city["en"], "source": "local"})
    return out[:limit]


def google_autocomplete(q: str, lang: str = "ar", session: str | None = None) -> list[dict]:
    body = {"input": q, "languageCode": lang, "includedRegionCodes": ["sa", "ae", "qa", "kw", "bh", "om"]}
    if session:
        body["sessionToken"] = session
    r = http.post(f"{PLACES}/places:autocomplete", json=body, headers=_gheaders(
        "suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat"))
    if r is None or r.status_code != 200:
        return []
    out = []
    for s in r.json().get("suggestions", []):
        p = s.get("placePrediction") or {}
        txt = (p.get("text") or {}).get("text", "")
        out.append({"id": f"google:{p.get('placeId')}", "label_en": txt, "label_ar": txt, "source": "google"})
    return out


def google_place(place_id: str, lang: str = "ar", session: str | None = None) -> dict | None:
    url = f"{PLACES}/places/{place_id}?languageCode={lang}" + (f"&sessionToken={session}" if session else "")
    r = http.get(url, headers=_gheaders("id,formattedAddress,location,addressComponents"))
    if r is None or r.status_code != 200:
        return None
    d = r.json()
    cc, city = None, None
    for c in d.get("addressComponents", []):
        if "country" in c.get("types", []):
            cc = (c.get("shortText") or "").lower()
        if "locality" in c.get("types", []):
            city = c.get("longText")
    loc = d.get("location") or {}
    return {"label": d.get("formattedAddress"), "lat": loc.get("latitude"), "lon": loc.get("longitude"), "cc": cc,
            "city": city, "source": "places"}


_nom_cache: dict[str, object] = {}


def _nominatim(path: str, params: dict):
    s = get_settings()
    key = path + repr(sorted(params.items()))
    if key in _nom_cache:
        return _nom_cache[key]
    params = {**params, "format": "jsonv2", "accept-language": "ar,en"}
    if s.osm_contact_email:
        params["email"] = s.osm_contact_email
    r = http.get(f"{s.nominatim_url}{path}", params=params, min_interval=1.1)   # policy: max 1 req/s
    data = r.json() if (r is not None and r.status_code == 200) else None
    _nom_cache[key] = data
    return data


def nominatim_search(q: str) -> list[dict]:
    d = _nominatim("/search", {"q": q, "countrycodes": "sa,ae,qa,kw,bh,om", "limit": 5, "addressdetails": 1}) or []
    out = []
    for x in d:
        a = x.get("address") or {}
        out.append({"id": f"osm:{x.get('osm_type')}:{x.get('osm_id')}", "label_en": x.get("display_name"), "label_ar": x.get("display_name"),
                    "lat": float(x["lat"]), "lon": float(x["lon"]), "cc": (a.get("country_code") or "").lower(),
                    "city": a.get("city") or a.get("town") or a.get("state"), "source": "osm"})
    return out


def reverse(lat: float, lon: float) -> dict:
    """Name the user's GPS position. Nearest known city first (offline), Nominatim only to refine."""
    best = min(all_cities(), key=lambda c: haversine_km(lat, lon, c["lat"], c["lon"]))
    res = {"label": f"{best['ar']} / {best['en']}", "lat": lat, "lon": lon, "cc": best["cc"], "city": best["en"], "source": "geolocation"}
    if get_settings().google_maps_api_key:
        return res   # Geocoding is a separate SKU; the nearest-city label is enough for search
    d = _nominatim("/reverse", {"lat": f"{lat:.4f}", "lon": f"{lon:.4f}", "zoom": 14, "addressdetails": 1})
    if isinstance(d, dict) and d.get("display_name"):
        a = d.get("address") or {}
        res["label"] = d["display_name"]
        res["city"] = a.get("city") or a.get("town") or res["city"]
        res["cc"] = (a.get("country_code") or res["cc"]).lower()
    return res


def suggest(q: str, lang: str = "ar", session: str | None = None) -> list[dict]:
    if get_settings().google_maps_api_key:
        g = google_autocomplete(q, lang, session)
        if g:
            return g
    return local_suggest(q)


def resolve(choice_id: str, text: str | None = None, lang: str = "ar", session: str | None = None) -> dict | None:
    if choice_id.startswith("google:"):
        return google_place(choice_id[7:], lang, session)
    if choice_id.startswith("local:"):
        for s in local_suggest(text or choice_id.split(":")[-1], 50):
            if s["id"] == choice_id:
                return {"label": s["label_ar"] if lang == "ar" else s["label_en"], "lat": s["lat"], "lon": s["lon"],
                        "cc": s["cc"], "city": s["city"], "source": "local"}
        _, kind, *rest = choice_id.split(":")
        c = next((c for c in all_cities() if c["id"] == rest[0]), None)
        if c:
            return {"label": c["ar"] if lang == "ar" else c["en"], "lat": c["lat"], "lon": c["lon"], "cc": c["cc"], "city": c["en"], "source": "local"}
    if text:
        res = nominatim_search(text)
        if res:
            x = res[0]
            return {"label": x["label_en"], "lat": x["lat"], "lon": x["lon"], "cc": x["cc"], "city": x["city"], "source": "osm"}
    return None


# ------------------------------------------------------------------ employers near a point
BUSINESS_QUERIES = ["company headquarters", "corporate office", "شركة", "مكتب شركة", "hospital", "bank", "factory", "مستشفى", "بنك", "مصنع"]


def google_employers(lat: float, lon: float, radius_km: int, queries: list[str] | None = None, max_results: int = 40) -> list[dict]:
    """Text Search (New) with a location bias. websiteUri/phone are Enterprise-tier fields: requested so
    the cross-reference to careers pages works; the operator controls volume through the maps quota."""
    mask = "places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.nationalPhoneNumber,places.primaryType"
    out, seen = [], set()
    for q in (queries or BUSINESS_QUERIES[:4]):
        body = {"textQuery": q, "pageSize": 20, "locationBias": {"circle": {"center": {"latitude": lat, "longitude": lon},
                                                                             "radius": float(min(radius_km, 50) * 1000)}}}
        r = http.post(f"{PLACES}/places:searchText", json=body, headers=_gheaders(mask))
        if r is None or r.status_code != 200:
            continue
        for p in r.json().get("places", []):
            if p.get("id") in seen:
                continue
            seen.add(p.get("id"))
            loc = p.get("location") or {}
            out.append({"name": (p.get("displayName") or {}).get("text"), "address": p.get("formattedAddress"),
                        "lat": loc.get("latitude"), "lon": loc.get("longitude"), "website": p.get("websiteUri"),
                        "phone": p.get("nationalPhoneNumber"), "category": p.get("primaryType"), "source": "places",
                        "source_ref": f"https://www.google.com/maps/place/?q=place_id:{p.get('id')}"})
        if len(out) >= max_results:
            break
    return out[:max_results]


OVERPASS_SELECTORS = ['["office"]["name"]', '["amenity"~"^(hospital|bank|university|college|clinic)$"]["name"]',
                      '["industrial"]["name"]', '["shop"="mall"]["name"]']


_overpass_down: dict[str, float] = {}      # endpoint -> monotonic time until which it is skipped
_overpass_cache: dict[tuple, tuple[float, list]] = {}
OVERPASS_COOLDOWN_S = 600
OVERPASS_CACHE_S = 6 * 3600


def _overpass_endpoints() -> list[str]:
    """Configured mirrors, healthy ones first (a mirror that just failed is tried last, never dropped)."""
    eps = [u.strip() for u in get_settings().overpass_url.split(",") if u.strip()]
    now = time.monotonic()
    return sorted(eps, key=lambda u: 1 if _overpass_down.get(u, 0) > now else 0)


def _overpass(q: str) -> list | None:
    """One query against the configured mirrors (public mirrors are often down, slow or rate-limited).
    A failing mirror is parked for OVERPASS_COOLDOWN_S so the next selector does not wait on it again
    (the Jeddah search used to spend 10 s per selector on a dead first mirror and give up empty)."""
    for attempt in range(2):
        for endpoint in _overpass_endpoints():
            r = http.post(endpoint, data={"data": q}, min_interval=1.0, timeout=35)
            ok = r is not None and r.status_code == 200
            d = None
            if ok:
                try:
                    d = r.json()
                except ValueError:     # some mirrors answer errors / rate limits with an HTML page
                    ok = False
            if ok and not d.get("elements") and d.get("remark") and ("timed out" in str(d["remark"]) or "error" in str(d["remark"]).lower()):
                ok = False
            if not ok:
                _overpass_down[endpoint] = time.monotonic() + OVERPASS_COOLDOWN_S
                continue
            _overpass_down.pop(endpoint, None)
            return d.get("elements", [])
        if attempt == 0 and not get_settings().http_fixtures_dir:
            time.sleep(2)
    return None


def overpass_employers(lat: float, lon: float, radius_km: int, max_results: int = 60) -> list[dict]:
    """Offices, companies, hospitals, banks, industrial sites with a name (+ website when tagged).
    Small per-category queries (a single union over 25 km times out on public mirrors)."""
    rad = int(min(radius_km, 15) * 1000)
    key = (round(lat, 2), round(lon, 2), rad, max_results)
    hit = _overpass_cache.get(key)
    if hit and hit[0] > time.monotonic():
        return list(hit[1])
    els, seen = [], set()
    for sel in OVERPASS_SELECTORS:
        q = f"[out:json][timeout:25];nwr(around:{rad},{lat},{lon}){sel};out center tags {max_results * 2};"
        got = _overpass(q)
        for e in got or []:
            k = (e.get("type"), e.get("id"))
            if k not in seen:
                seen.add(k)
                els.append(e)
        if len(els) >= max_results * 2:
            break
    out = []
    for e in els:
        t = e.get("tags") or {}
        la = e.get("lat") or (e.get("center") or {}).get("lat")
        lo = e.get("lon") or (e.get("center") or {}).get("lon")
        name = t.get("name:en") or t.get("name") or t.get("name:ar")
        if not name or la is None:
            continue
        out.append({"name": name, "name_ar": t.get("name:ar"), "address": t.get("addr:street"), "lat": la, "lon": lo,
                    "website": t.get("website") or t.get("contact:website"), "phone": t.get("phone") or t.get("contact:phone"),
                    "email": t.get("email") or t.get("contact:email"),
                    "category": t.get("office") or t.get("amenity") or t.get("industrial") or t.get("shop"), "source": "osm",
                    "source_ref": f"https://www.openstreetmap.org/{e.get('type')}/{e.get('id')}"})
    # prefer entries with a website (they can be cross-referenced with careers pages)
    out.sort(key=lambda x: (0 if x.get("website") else 1, haversine_km(lat, lon, x["lat"], x["lon"])))
    out = out[:max_results]
    if out:
        _overpass_cache[key] = (time.monotonic() + OVERPASS_CACHE_S, out)
    return out
