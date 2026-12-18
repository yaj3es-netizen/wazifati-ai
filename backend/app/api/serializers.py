"""JSON shapes documented in docs/API.md."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..agents import cv_parser
from ..agents.application_writer import latest_letter
from ..models import (Application, ApplicationAnswer, Candidate, Company, Contact, ContactEvidence, Job, JobMatch, Resume)


def iso(d):
    return d.isoformat() if d else None


def location_out(c: Candidate) -> dict | None:
    if c.lat is None:
        return None
    return {"label": c.location_label, "city": c.location_city, "country": c.location_country, "lat": c.lat, "lon": c.lon,
            "radius_km": c.radius_km, "source": c.location_source}


def job_out(j: Job, full: bool = False) -> dict:
    d = {"id": j.id, "title": j.title, "company_name": j.company_name, "company_id": j.company_id, "location": j.location,
         "city": j.city, "country": j.country, "remote": j.remote, "url": j.url, "apply_url": j.apply_url, "source": j.source,
         "apply_mode": j.apply_mode, "posted_at": j.posted_at, "deadline": j.deadline,
         "salary": {"min": j.salary_min, "max": j.salary_max, "currency": j.salary_currency}, "discovered_at": iso(j.discovered_at)}
    if full:
        d["description"] = j.description
        d["recruiter_public"] = j.recruiter_public or {}
        d["source_url"] = j.source_url
    return d


def match_out(m: JobMatch | None) -> dict | None:
    if m is None:
        return None
    b = dict(m.breakdown or {})
    method = b.pop("method", None)
    b.pop("matched_skills", None)
    return {"score": m.score, "stage": m.stage, "eligibility": m.eligibility, "missing": m.missing or [], "breakdown": b,
            "reasons": m.reasons or [], "method": method, "dismissed": m.dismissed}


def application_out(db: Session, a: Application, job: Job | None = None) -> dict:
    job = job or db.get(Job, a.job_id)
    letter = latest_letter(db, a.id)
    answers = db.execute(select(ApplicationAnswer).where(ApplicationAnswer.application_id == a.id)).scalars().all()
    return {"id": a.id, "job": job_out(job), "status": a.status, "route": a.route, "lang": a.lang, "pause_reason": a.pause_reason,
            "cover_letter": ({"id": letter.id, "lang": letter.lang, "title": letter.title, "content": letter.content,
                              "generator": letter.generator} if letter else None),
            "answers": [{"id": x.id, "question": x.question, "answer": x.answer, "needs_user": x.needs_user, "fact_ids": x.fact_ids or []}
                        for x in answers],
            "claim_check": a.claim_check or {}, "submitted_at": iso(a.submitted_at), "confirmation": a.confirmation,
            "created_at": iso(a.created_at)}


def contact_out(db: Session, c: Contact) -> dict:
    comp = db.get(Company, c.company_id)
    ev = db.execute(select(ContactEvidence).where(ContactEvidence.contact_id == c.id)).scalars().all()
    return {"id": c.id, "company_id": c.company_id, "company_name": comp.name if comp else None, "name": c.name, "role": c.role,
            "email": c.email, "phone": c.phone, "kind": c.kind, "verified": c.verified, "confidence": c.confidence,
            "do_not_contact": c.do_not_contact,
            "evidence": [{"source_url": e.source_url, "source_type": e.source_type, "snippet": e.snippet, "verification": e.verification,
                          "found_at": iso(e.found_at)} for e in ev]}


def company_out(c: Company | None) -> dict | None:
    if c is None:
        return None
    return {"id": c.id, "name": c.name, "website": c.website, "careers_url": c.careers_url, "ats_provider": c.ats_provider,
            "city": c.city, "phone": c.phone}


def missing_for(c: Candidate) -> list[str]:
    prof = dict(c.profile or {})
    prof["licenses"] = list(prof.get("licenses") or []) + list(c.licenses or [])
    miss = cv_parser.missing_essentials(prof, c.nationality, c.work_authorization)
    if prof.get("families_license_declined"):
        miss = [m for m in miss if m != "professional_license"]
    return miss


def onboarding_state(db: Session, c: Candidate) -> dict:
    has_cv = db.execute(select(Resume.id).where(Resume.candidate_id == c.id)).first() is not None
    missing = missing_for(c) if has_cv else []
    return {"has_cv": has_cv, "has_location": c.lat is not None, "missing": missing, "can_start": has_cv and c.lat is not None}


def me_out(db: Session, c: Candidate, admin: bool = False) -> dict:
    from ..agents import gmail_agent
    g = gmail_agent.status(db, c)
    return {"id": c.id, "email": c.email, "display_name": c.display_name, "ui_lang": c.ui_lang, "is_admin": admin, "is_guest": c.is_guest,
            "location": location_out(c), "search_status": c.search_status, "last_run_at": iso(c.last_run_at),
            "gmail": {"connected": g["connected"], "email": g["email"], "can_send": g["can_send"], "can_read": g["can_read"]},
            "whatsapp": {"connected": bool(c.whatsapp_verified), "number": c.whatsapp_number},
            "onboarding": onboarding_state(db, c)}
