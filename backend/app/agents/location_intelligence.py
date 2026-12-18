"""location_intelligence agent: employers with offices/branches around the user's location.

Google Places Text Search (operator key) or OpenStreetMap Overpass (free). Every employer found is a
*lead*, not a vacancy: company_research cross-references it with its own careers page / ATS board.
"Import from Maps" in the dashboard calls the same function on demand."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..integrations import maps
from ..models import CandidateCompany
from ..quotas import try_consume
from ..textutil import haversine_km
from .common import agent_run, upsert_company

FAMILY_QUERIES = {
    "finance": ["accounting firm", "bank", "شركة محاسبة"], "tech": ["software company", "IT company", "شركة تقنية"],
    "health": ["hospital", "medical center", "مستشفى"], "engineering": ["engineering company", "contracting company", "شركة مقاولات"],
    "hospitality": ["hotel", "فندق"], "retail": ["shopping mall", "retail company"], "logistics": ["logistics company", "warehouse"],
    "education": ["school", "university", "مدرسة"],
}


def queries_for(profile: dict) -> list[str]:
    fam = " ".join(profile.get("families") or [])
    qs = []
    for key, words in FAMILY_QUERIES.items():
        if key in fam or (key == "tech" and any(x in fam for x in ("software", "data", "cyber", "cloud", "frontend", "backend")))\
                or (key == "finance" and any(x in fam for x in ("accountant", "auditor", "banking", "financial", "tax")))\
                or (key == "health" and any(x in fam for x in ("nurse", "doctor", "pharmacist", "lab", "allied")))\
                or (key == "engineering" and "engineer" in fam):
            qs += words
    return (qs or ["company headquarters", "شركة"])[:4]


def run(db: Session, candidate, profile: dict, pipeline_id: str | None = None, max_results: int = 40) -> dict:
    with agent_run(db, "location_intelligence", candidate.id, pipeline_id) as rec:
        if candidate.lat is None:
            rec.status, rec.stats = "skipped", {"reason": "no_location"}
            return rec.stats
        radius = candidate.radius_km or get_settings().search_radius_km
        if get_settings().google_maps_api_key and try_consume(db, candidate.id, "maps_calls", 2):
            found, source = maps.google_employers(candidate.lat, candidate.lon, radius, queries_for(profile), max_results), "places"
        else:
            found, source = maps.overpass_employers(candidate.lat, candidate.lon, radius, max_results), "osm"
        added = 0
        for e in found:
            if not e.get("name"):
                continue
            comp = upsert_company(db, e["name"], website=e.get("website"), source=source, lat=e.get("lat"), lon=e.get("lon"),
                                  phone=e.get("phone"), category=e.get("category"), source_ref=e.get("source_ref"),
                                  city=candidate.location_city, country=candidate.location_country)
            if e.get("email"):
                comp.research = {**(comp.research or {}), "osm_email": e["email"]}
            link = db.get(CandidateCompany, (candidate.id, comp.id))
            if not link:
                dist = haversine_km(candidate.lat, candidate.lon, e["lat"], e["lon"]) if e.get("lat") else None
                db.add(CandidateCompany(candidate_id=candidate.id, company_id=comp.id, distance_km=dist, origin=source))
                added += 1
        db.flush()
        rec.stats = {"source": source, "found": len(found), "added": added,
                     "with_website": sum(1 for e in found if e.get("website"))}
        if not found and source == "osm":
            rec.stats["reason"] = "osm_unavailable"   # every Overpass mirror failed: the dashboard says "try again later"
        return rec.stats


def employers_for(db: Session, candidate_id: str, limit: int = 100):
    from ..models import Company
    rows = db.execute(select(Company, CandidateCompany.distance_km).join(CandidateCompany, CandidateCompany.company_id == Company.id)
                      .where(CandidateCompany.candidate_id == candidate_id).order_by(CandidateCompany.distance_km.asc().nulls_last())
                      .limit(limit)).all()
    return rows
