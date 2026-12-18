"""recruiter_finder agent: turn published contact details into `contacts` + `contact_evidence`.

Order of trust: (1) contact published on the vacancy itself, (2) HR/careers address on the employer's own site,
(3) Hunter/Apollo results the provider marks verified (operator keys). A contact is `verified` only when it was
literally found on an official page or is provider-verified. Emails are NEVER constructed from name patterns."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..integrations import contacts_providers as providers
from ..models import CandidateCompany, Company, Contact, ContactEvidence
from .common import agent_run


def _add(db: Session, comp: Company, *, email=None, phone=None, name=None, role=None, kind="generic", verified=False,
         confidence=0.5, source_url: str, source_type: str, snippet=None, verification=None) -> Contact | None:
    if not (email or phone):
        return None
    q = select(Contact).where(Contact.company_id == comp.id)
    q = q.where(Contact.email == email) if email else q.where(Contact.phone == phone)
    c = db.execute(q).scalars().first()
    if c is None:
        c = Contact(company_id=comp.id, email=email, phone=phone, name=name, role=role, kind=kind, verified=verified, confidence=confidence)
        db.add(c)
        db.flush()
    else:
        c.verified = c.verified or verified
        c.confidence = max(c.confidence, confidence)
    if not db.execute(select(ContactEvidence).where(ContactEvidence.contact_id == c.id, ContactEvidence.source_url == source_url)).first():
        db.add(ContactEvidence(contact_id=c.id, source_url=source_url, source_type=source_type, snippet=snippet, verification=verification))
    return c


def from_research(db: Session, comp: Company) -> int:
    n = 0
    data = (comp.research or {}).get("contacts") or {}
    for e in data.get("emails", []):
        if e["kind"] == "other" or not e.get("same_domain", True):
            continue   # personal-looking or third-party addresses are not used for outreach
        _add(db, comp, email=e["email"], kind="recruiter" if e["kind"] == "recruiter" else "generic",
             role="HR / careers inbox" if e["kind"] == "recruiter" else "General inbox", verified=True,
             confidence=0.9 if e["kind"] == "recruiter" else 0.6, source_url=e["source_url"], source_type="official_site",
             snippet=e.get("label") or None)
        n += 1
    for p in data.get("phones", [])[:2]:
        _add(db, comp, phone=p["phone"], role="Switchboard", kind="generic", verified=True, confidence=0.6,
             source_url=p["source_url"], source_type="official_site")
        n += 1
    osm_email = (comp.research or {}).get("osm_email")
    if osm_email and comp.source_ref:
        _add(db, comp, email=osm_email.lower(), role="Published on OpenStreetMap", kind="generic", verified=False,
             confidence=0.4, source_url=comp.source_ref, source_type="osm")
    return n


def from_providers(db: Session, comp: Company) -> int:
    if not comp.domain:
        return 0
    n = 0
    for r in providers.hunter_domain(comp.domain) + providers.apollo_people(comp.domain):
        if r.get("email") or r.get("name"):
            if not r.get("email"):
                continue   # Apollo search returns people without emails; enrichment is a paid, explicit step
            _add(db, comp, email=r["email"].lower(), name=r.get("name"), role=r.get("role"), kind="recruiter",
                 verified=bool(r.get("verified")), confidence=r.get("confidence", 0.5), source_url=r["source_url"],
                 source_type=r["source_type"], verification=r.get("verification"))
            n += 1
    return n


def run(db: Session, candidate, pipeline_id: str | None = None, use_providers: bool = True) -> dict:
    with agent_run(db, "recruiter_finder", candidate.id, pipeline_id) as rec:
        comps = db.execute(select(Company).join(CandidateCompany, CandidateCompany.company_id == Company.id)
                           .where(CandidateCompany.candidate_id == candidate.id)).scalars().all()
        # employers of matched jobs too
        from ..models import Job, JobMatch
        comps += db.execute(select(Company).join(Job, Job.company_id == Company.id).join(JobMatch, JobMatch.job_id == Job.id)
                            .where(JobMatch.candidate_id == candidate.id, JobMatch.stage != "archived")).scalars().all()
        seen, total = set(), 0
        for comp in comps:
            if comp.id in seen:
                continue
            seen.add(comp.id)
            total += from_research(db, comp)
            if use_providers and comp.domain:
                total += from_providers(db, comp)
        db.flush()
        verified = db.execute(select(Contact).join(Company).where(Company.id.in_(seen), Contact.verified.is_(True))).scalars().all() if seen else []
        rec.stats = {"companies": len(seen), "contacts_added_or_seen": total, "verified": len(verified)}
        return rec.stats
