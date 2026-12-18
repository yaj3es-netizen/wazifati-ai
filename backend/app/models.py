"""Database schema (PostgreSQL + pgvector in production, SQLite in unit tests).

Spec tables: candidates, candidate_facts, resumes, companies, jobs, job_matches, contacts,
contact_evidence, applications, application_answers, documents, outreach, followups,
interviews, agent_runs, permissions. Plus operational tables: connections (encrypted OAuth
tokens), consents (PDPL), usage_counters (quotas), operator_settings (admin overrides),
activity (user-visible feed), discovery_queries (dorking log).

Immutability: applications/application_answers/documents rows of a submitted application are
never updated; `submitted_snapshot` stores the exact payload. Original CV text is never
overwritten - a new CV upload creates a new `resumes` row.
"""
from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import (JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text,
                        UniqueConstraint, Index)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

from .config import get_settings
from .db import Base


def _uuid() -> str:
    return uuid.uuid4().hex


def now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Embedding(TypeDecorator):
    """pgvector `vector(N)` on PostgreSQL, JSON list elsewhere (tests)."""
    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from pgvector.sqlalchemy import Vector
            return dialect.type_descriptor(Vector(get_settings().embedding_dim))
        return dialect.type_descriptor(JSON())

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return [float(x) for x in value]


TS = DateTime(timezone=True)


class Candidate(Base):
    __tablename__ = "candidates"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    updated_at: Mapped[dt.datetime] = mapped_column(TS, default=now, onupdate=now)
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)      # login email (Google)
    display_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    ui_lang: Mapped[str] = mapped_column(String(5), default="ar")
    token_version: Mapped[int] = mapped_column(Integer, default=1)           # bump = revoke sessions
    # location (search centre)
    location_label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    location_city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    location_country: Mapped[str | None] = mapped_column(String(2), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    radius_km: Mapped[int] = mapped_column(Integer, default=25)
    location_source: Mapped[str | None] = mapped_column(String(20), nullable=True)  # places|osm|local|geolocation
    # derived profile (from the latest resume; editable facts live in candidate_facts)
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
    # essentials the CV may lack (asked, never invented)
    nationality: Mapped[str | None] = mapped_column(String(60), nullable=True)
    work_authorization: Mapped[str | None] = mapped_column(String(60), nullable=True)  # citizen|iqama_transferable|needs_sponsorship|gcc_national
    licenses: Mapped[list] = mapped_column(JSON, default=list)
    min_salary_sar: Mapped[int | None] = mapped_column(Integer, nullable=True)
    search_status: Mapped[str] = mapped_column(String(20), default="idle")  # idle|running|active|paused
    search_started_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    last_run_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    whatsapp_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    whatsapp_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_code: Mapped[str | None] = mapped_column(String(12), nullable=True)
    whatsapp_last_inbound_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    pairing_code: Mapped[str | None] = mapped_column(String(12), nullable=True)
    pairing_expires_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    is_guest: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_paused: Mapped[bool] = mapped_column(Boolean, default=False)

    facts = relationship("CandidateFact", back_populates="candidate", cascade="all, delete-orphan")


class CandidateFact(Base):
    """One verifiable statement extracted from the CV, with the evidence line it came from."""
    __tablename__ = "candidate_facts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    resume_id: Mapped[str | None] = mapped_column(ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(30))   # name|email|phone|city|skill|title|degree|employer|years_experience|language|certification|nationality|license|gpa|graduation_year|link
    value: Mapped[str] = mapped_column(Text)
    evidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="cv")  # cv|user|llm
    confidence: Mapped[float] = mapped_column(Float, default=0.8)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    candidate = relationship("Candidate", back_populates="facts")


class Resume(Base):
    __tablename__ = "resumes"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20), default="original")  # original|tailored
    filename: Mapped[str] = mapped_column(String(255))
    mime: Mapped[str] = mapped_column(String(100))
    sha256: Mapped[str] = mapped_column(String(64))
    text: Mapped[str] = mapped_column(Text)            # extracted text (file bytes are not kept: data minimisation)
    lang: Mapped[str] = mapped_column(String(5), default="en")
    parsed: Mapped[dict] = mapped_column(JSON, default=dict)
    parser: Mapped[str] = mapped_column(String(20), default="rules")  # rules|llm
    embedding = mapped_column(Embedding(), nullable=True)
    file_enc: Mapped[str | None] = mapped_column(Text, nullable=True)   # Fernet-encrypted original file (for form uploads); deleted with the account
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Company(Base):
    __tablename__ = "companies"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(255))
    name_key: Mapped[str] = mapped_column(String(255), index=True)   # normalised for dedupe
    domain: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    website: Mapped[str | None] = mapped_column(String(500), nullable=True)
    careers_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    ats_provider: Mapped[str | None] = mapped_column(String(30), nullable=True)
    ats_token: Mapped[str | None] = mapped_column(String(120), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    country: Mapped[str | None] = mapped_column(String(2), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)   # public switchboard only
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source: Mapped[str] = mapped_column(String(30), default="ats")  # ats|places|osm|search|manual
    source_ref: Mapped[str | None] = mapped_column(String(500), nullable=True)
    researched_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    research: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class CandidateCompany(Base):
    """Employers discovered for a candidate (e.g. 'Import from Maps')."""
    __tablename__ = "candidate_companies"
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), primary_key=True)
    distance_km: Mapped[float | None] = mapped_column(Float, nullable=True)
    origin: Mapped[str] = mapped_column(String(30), default="maps")
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (UniqueConstraint("dedupe_key", name="uq_jobs_dedupe"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    dedupe_key: Mapped[str] = mapped_column(String(64))
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    company_name: Mapped[str] = mapped_column(String(255))
    title: Mapped[str] = mapped_column(String(300))
    location: Mapped[str | None] = mapped_column(String(300), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    country: Mapped[str | None] = mapped_column(String(2), nullable=True)
    remote: Mapped[bool] = mapped_column(Boolean, default=False)
    url: Mapped[str] = mapped_column(String(1000))
    apply_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    source: Mapped[str] = mapped_column(String(30))     # greenhouse|lever|ashby|smartrecruiters|workable|workday|search|careers_page
    source_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    salary_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    salary_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    salary_currency: Mapped[str | None] = mapped_column(String(5), nullable=True)
    deadline: Mapped[str | None] = mapped_column(String(40), nullable=True)
    posted_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    recruiter_public: Mapped[dict] = mapped_column(JSON, default=dict)   # only if published on the vacancy
    apply_mode: Mapped[str] = mapped_column(String(20), default="extension")  # extension|email|external_only
    discovered_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    last_seen_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    embedding = mapped_column(Embedding(), nullable=True)


class JobMatch(Base):
    __tablename__ = "job_matches"
    __table_args__ = (UniqueConstraint("candidate_id", "job_id", name="uq_match"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), index=True)
    score: Mapped[int] = mapped_column(Integer)
    breakdown: Mapped[dict] = mapped_column(JSON, default=dict)
    eligibility: Mapped[str] = mapped_column(String(20), default="unknown")  # ok|unknown|fail
    missing: Mapped[list] = mapped_column(JSON, default=list)               # essentials to ask the user
    reasons: Mapped[list] = mapped_column(JSON, default=list)
    stage: Mapped[str] = mapped_column(String(20), default="discovered")    # discovered|qualified|prepared|submitted|interview|rejected|archived
    dismissed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Contact(Base):
    __tablename__ = "contacts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), index=True)
    name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    role: Mapped[str | None] = mapped_column(String(200), nullable=True)   # e.g. "HR / careers inbox"
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    kind: Mapped[str] = mapped_column(String(20), default="generic")      # generic|recruiter|hiring_manager
    verified: Mapped[bool] = mapped_column(Boolean, default=False)        # true = published on an official page / provider-verified
    confidence: Mapped[float] = mapped_column(Float, default=0.5)
    do_not_contact: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class ContactEvidence(Base):
    __tablename__ = "contact_evidence"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"), index=True)
    source_url: Mapped[str] = mapped_column(String(1000))
    source_type: Mapped[str] = mapped_column(String(30))   # official_site|job_post|hunter|apollo|places
    snippet: Mapped[str | None] = mapped_column(Text, nullable=True)
    found_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    verification: Mapped[str | None] = mapped_column(String(40), nullable=True)  # provider status e.g. hunter 'valid'


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("candidate_id", "job_id", name="uq_application"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="prepared")  # needs_info|prepared|approved|submitted|paused|interview|rejected|offer|withdrawn
    route: Mapped[str] = mapped_column(String(20), default="extension")  # extension|email|external_only
    pause_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    lang: Mapped[str] = mapped_column(String(5), default="en")
    claim_check: Mapped[dict] = mapped_column(JSON, default=dict)
    submitted_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    submitted_snapshot: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # immutable record of what was sent
    confirmation: Mapped[str | None] = mapped_column(Text, nullable=True)
    events: Mapped[list] = mapped_column(JSON, default=list)          # status history [{kind, at, detail}]
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    updated_at: Mapped[dt.datetime] = mapped_column(TS, default=now, onupdate=now)


class Submission(Base):
    """Immutable record of what was actually sent to an employer. Insert-only (updates are refused)."""
    __tablename__ = "submissions"
    __table_args__ = (UniqueConstraint("candidate_id", "job_id", name="uq_submission"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    job_id: Mapped[str] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"))
    route: Mapped[str] = mapped_column(String(20))       # email|extension|manual
    snapshot: Mapped[dict] = mapped_column(JSON)
    sha256: Mapped[str] = mapped_column(String(64))
    confirmation: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Pipeline(Base):
    __tablename__ = "pipelines"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="queued")   # queued|running|ok|partial|error
    trigger: Mapped[str] = mapped_column(String(20), default="user")    # user|scheduler|whatsapp
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    started_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    finished_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    heartbeat_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)


class IdempotencyKey(Base):
    __tablename__ = "idempotency_keys"
    __table_args__ = (UniqueConstraint("owner", "endpoint", "key", name="uq_idem"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner: Mapped[str] = mapped_column(String(32))
    endpoint: Mapped[str] = mapped_column(String(80))
    key: Mapped[str] = mapped_column(String(80))
    status_code: Mapped[int] = mapped_column(Integer, default=200)
    response: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class ApplicationAnswer(Base):
    __tablename__ = "application_answers"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    application_id: Mapped[str] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    fact_ids: Mapped[list] = mapped_column(JSON, default=list)   # evidence for the answer
    needs_user: Mapped[bool] = mapped_column(Boolean, default=False)


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[str | None] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=True, index=True)
    kind: Mapped[str] = mapped_column(String(30))   # cover_letter|email_body|tailored_summary
    lang: Mapped[str] = mapped_column(String(5), default="en")
    title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    content: Mapped[str] = mapped_column(Text)
    generator: Mapped[str] = mapped_column(String(20), default="template")  # template|llm
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Outreach(Base):
    __tablename__ = "outreach"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[str | None] = mapped_column(ForeignKey("applications.id", ondelete="SET NULL"), nullable=True)
    contact_id: Mapped[str | None] = mapped_column(ForeignKey("contacts.id", ondelete="SET NULL"), nullable=True)
    channel: Mapped[str] = mapped_column(String(20))   # gmail|whatsapp
    kind: Mapped[str] = mapped_column(String(30), default="application")  # application|followup|digest|approval|reminder|status|welcome
    to_address: Mapped[str] = mapped_column(String(255))
    subject: Mapped[str | None] = mapped_column(String(300), nullable=True)
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending_approval")  # pending_approval|approved|sent|simulated|failed|cancelled|skipped_quota
    provider_id: Mapped[str | None] = mapped_column(String(200), nullable=True)
    thread_id: Mapped[str | None] = mapped_column(String(200), nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    reply_class: Mapped[str | None] = mapped_column(String(20), nullable=True)  # interview|rejection|other
    reply_message_id: Mapped[str | None] = mapped_column(String(200), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(80), nullable=True, unique=True)
    lang: Mapped[str] = mapped_column(String(5), default="en")
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    sent_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)


class Followup(Base):
    __tablename__ = "followups"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[str | None] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=True)
    due_at: Mapped[dt.datetime] = mapped_column(TS)
    kind: Mapped[str] = mapped_column(String(30), default="email_followup")
    done: Mapped[bool] = mapped_column(Boolean, default=False)


class Interview(Base):
    __tablename__ = "interviews"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[str | None] = mapped_column(ForeignKey("applications.id", ondelete="SET NULL"), nullable=True)
    company_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    stage: Mapped[str] = mapped_column(String(40), default="invited")
    scheduled_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="manual")   # gmail|manual|whatsapp
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class AgentRun(Base):
    __tablename__ = "agent_runs"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str | None] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), nullable=True, index=True)
    pipeline_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    agent: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), default="running")   # running|ok|error|skipped
    started_at: Mapped[dt.datetime] = mapped_column(TS, default=now)
    finished_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    stats: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    attempt: Mapped[int] = mapped_column(Integer, default=1)


class Permission(Base):
    """What the agents may do for this user. Defaults are conservative."""
    __tablename__ = "permissions"
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), primary_key=True)
    discovery: Mapped[bool] = mapped_column(Boolean, default=True)
    contact_research: Mapped[bool] = mapped_column(Boolean, default=True)
    prepare_applications: Mapped[bool] = mapped_column(Boolean, default=True)
    email_mode: Mapped[str] = mapped_column(String(20), default="daily_batch")   # off|daily_batch|auto_verified
    whatsapp_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    reply_monitoring: Mapped[bool] = mapped_column(Boolean, default=False)
    emails_per_day: Mapped[int | None] = mapped_column(Integer, nullable=True)   # user may lower the operator cap
    blocked_companies: Mapped[list] = mapped_column(JSON, default=list)
    updated_at: Mapped[dt.datetime] = mapped_column(TS, default=now, onupdate=now)


class Connection(Base):
    __tablename__ = "connections"
    __table_args__ = (UniqueConstraint("candidate_id", "provider", name="uq_connection"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20))   # google
    account_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    scopes: Mapped[list] = mapped_column(JSON, default=list)
    refresh_token_enc: Mapped[str | None] = mapped_column(Text, nullable=True)   # Fernet
    access_token_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    expires_at: Mapped[dt.datetime | None] = mapped_column(TS, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active")
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class Consent(Base):
    __tablename__ = "consents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[str] = mapped_column(String(40))   # cv_processing|location|gmail_send|gmail_read|whatsapp|contact_research
    granted: Mapped[bool] = mapped_column(Boolean, default=True)
    text_version: Mapped[str] = mapped_column(String(20), default="2026-12-v1")
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class UsageCounter(Base):
    __tablename__ = "usage_counters"
    __table_args__ = (UniqueConstraint("candidate_id", "day", "metric", name="uq_usage"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    candidate_id: Mapped[str] = mapped_column(String(32), index=True)   # '_operator' for global counters
    day: Mapped[str] = mapped_column(String(10))
    metric: Mapped[str] = mapped_column(String(40))
    count: Mapped[int] = mapped_column(Integer, default=0)


class OperatorSetting(Base):
    __tablename__ = "operator_settings"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[dt.datetime] = mapped_column(TS, default=now, onupdate=now)


class Activity(Base):
    __tablename__ = "activity"
    __table_args__ = (Index("ix_activity_candidate_created", "candidate_id", "created_at"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(40))
    params: Mapped[dict] = mapped_column(JSON, default=dict)   # rendered client-side in AR/EN
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


class DiscoveryQuery(Base):
    __tablename__ = "discovery_queries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    candidate_id: Mapped[str | None] = mapped_column(ForeignKey("candidates.id", ondelete="CASCADE"), nullable=True)
    provider: Mapped[str] = mapped_column(String(20))
    query: Mapped[str] = mapped_column(Text)
    results: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[dt.datetime] = mapped_column(TS, default=now)


# ---------------------------------------------------------------- immutability guard
from sqlalchemy import event as _event  # noqa: E402


@_event.listens_for(Submission, "before_update")
def _submission_immutable(mapper, connection, target):  # noqa: ANN001
    raise ValueError("submissions are immutable")
