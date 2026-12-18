"""Onboarding: one CV, one location, and only the essential facts the CV lacks."""
from __future__ import annotations

import base64

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..agents import application_writer, cv_parser
from ..config import get_settings
from ..connectors.gcc import detect_city
from ..db import get_db
from ..integrations import maps
from ..models import Application, CandidateFact, Consent, Job, JobMatch, Resume
from ..quotas import log_activity
from ..security import encrypt
from ..textutil import norm
from .deps import ApiError, current_user
from .serializers import location_out, missing_for, onboarding_state

router = APIRouter(tags=["onboarding"])

QUESTIONS = {
    "nationality": {"key": "nationality", "type": "text", "required": True, "question_ar": "ما جنسيتك؟", "question_en": "What is your nationality?",
                    "options": []},
    "work_authorization": {"key": "work_authorization", "type": "choice", "required": True,
                           "question_ar": "ما وضعك النظامي للعمل في السعودية؟", "question_en": "What is your work authorisation in Saudi Arabia?",
                           "options": [{"value": "citizen", "ar": "مواطن سعودي", "en": "Saudi national"},
                                       {"value": "gcc_national", "ar": "مواطن خليجي", "en": "GCC national"},
                                       {"value": "iqama_transferable", "ar": "مقيم بإقامة قابلة للنقل", "en": "Resident, transferable Iqama"},
                                       {"value": "needs_sponsorship", "ar": "أحتاج إلى كفالة/تأشيرة", "en": "Need visa sponsorship"}]},
    "professional_license": {"key": "professional_license", "type": "text", "required": True,
                             "question_ar": "مهنتك تتطلب ترخيصاً مهنياً (مثل هيئة التخصصات الصحية أو هيئة المهندسين). ما رقم/نوع ترخيصك؟ اكتب «لا يوجد» إن لم يكن لديك.",
                             "question_en": "Your profession needs a professional licence (e.g. SCFHS, Saudi Council of Engineers). Which licence do you hold? Write \"none\" if you have none.",
                             "options": []},
    "min_salary_sar": {"key": "min_salary_sar", "type": "number", "required": False, "question_ar": "ما أقل راتب شهري تقبله (ريال)؟ (اختياري)",
                       "question_en": "Lowest monthly salary you would accept (SAR)? (optional)", "options": []},
}
SAUDI = {"saudi", "saudi arabian", "سعودي", "سعوديه", "سعودية", "السعودية", "ksa"}
GCC = {"emirati", "uae", "اماراتي", "إماراتي", "qatari", "قطري", "kuwaiti", "كويتي", "bahraini", "بحريني", "omani", "عماني", "عُماني"}


def questions_for(me) -> list[dict]:
    keys = missing_for(me)
    out = [QUESTIONS[k] for k in keys if k in QUESTIONS]
    if me.min_salary_sar is None:
        out.append(QUESTIONS["min_salary_sar"])
    return out


def derive_work_auth(nationality: str | None) -> str | None:
    n = norm(nationality or "")
    if not n:
        return None
    if n in {norm(x) for x in SAUDI}:
        return "citizen"
    if n in {norm(x) for x in GCC}:
        return "gcc_national"
    return None


def _set_fact(db: Session, cand_id: str, kind: str, value: str) -> None:
    db.execute(delete(CandidateFact).where(CandidateFact.candidate_id == cand_id, CandidateFact.kind == kind, CandidateFact.source == "user"))
    db.add(CandidateFact(candidate_id=cand_id, kind=kind, value=value, evidence="stated by the user in onboarding", source="user", confidence=1.0))


@router.post("/onboarding/cv")
async def upload_cv(file: UploadFile = File(...), me=Depends(current_user), db: Session = Depends(get_db)):
    s = get_settings()
    data = await file.read()
    if len(data) > s.upload_max_mb * 1024 * 1024:
        raise ApiError(413, "file_too_large", f"Max {s.upload_max_mb} MB")
    name = (file.filename or "cv").strip()[:200]
    low = name.lower()
    if not (low.endswith((".pdf", ".docx", ".txt")) or data[:4] == b"%PDF" or data[:2] == b"PK"):
        raise ApiError(422, "unsupported_file", "Upload a PDF, DOCX or TXT CV")
    try:
        res = cv_parser.run(name, data)
    except ValueError as e:
        raise ApiError(422, "cv_text_too_short" if "short" in str(e) else "unsupported_file", "Could not read text from this CV") from e
    except Exception as e:  # noqa: BLE001 - corrupt files
        raise ApiError(422, "unsupported_file", "Could not read this file") from e
    mime = file.content_type or ("application/pdf" if low.endswith(".pdf") else "application/octet-stream")
    resume = Resume(candidate_id=me.id, kind="original", filename=name, mime=mime, sha256=res["sha256"], text=res["text"],
                    lang=res["lang"], parsed=res["profile"], parser=res["parser"], file_enc=encrypt(base64.b64encode(data).decode()))
    db.add(resume)
    db.flush()
    # facts from older CVs are replaced; facts the user stated stay
    db.execute(delete(CandidateFact).where(CandidateFact.candidate_id == me.id, CandidateFact.source.in_(["cv", "llm"])))
    for f in res["facts"]:
        db.add(CandidateFact(candidate_id=me.id, resume_id=resume.id, kind=f["kind"], value=f["value"][:2000], evidence=f["evidence"],
                             source="cv", confidence=f["confidence"]))
    prof = res["profile"]
    me.profile = prof
    me.display_name = me.display_name or prof.get("name") or None
    if prof.get("nationality") and not me.nationality:
        me.nationality = prof["nationality"][:60]
    if not me.work_authorization:
        me.work_authorization = derive_work_auth(me.nationality)
    if prof.get("licenses") and not me.licenses:
        me.licenses = prof["licenses"]
    if me.lat is None and prof.get("city"):   # CV city becomes the default search centre (user can change it)
        c = detect_city(prof["city"])
        if c:
            me.location_label, me.location_city, me.location_country = f"{c['ar']} / {c['en']}", c["en"], c["cc"]
            me.lat, me.lon, me.location_source = c["lat"], c["lon"], "cv"
    db.add(Consent(candidate_id=me.id, purpose="cv_processing", granted=True))
    log_activity(db, me.id, "cv_parsed", lang=res["lang"], skills=len(prof.get("skills") or []), titles=len(prof.get("titles") or []))
    db.commit()
    return {"resume_id": resume.id, "lang": res["lang"], "parser": res["parser"], "profile": prof, "facts_count": len(res["facts"]),
            "missing": questions_for(me), "location": location_out(me)}


@router.get("/onboarding/state")
def state(me=Depends(current_user), db: Session = Depends(get_db)):
    return {**onboarding_state(db, me), "questions": questions_for(me)}


@router.get("/onboarding/questions")
def questions(me=Depends(current_user)):
    return {"questions": questions_for(me)}


@router.post("/onboarding/answers")
def answers(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    ans = (body or {}).get("answers")
    if not isinstance(ans, dict):
        raise ApiError(422, "validation_error", "answers must be an object", fields=["answers"])
    if "nationality" in ans and str(ans["nationality"]).strip():
        me.nationality = str(ans["nationality"]).strip()[:60]
        _set_fact(db, me.id, "nationality", me.nationality)
        if not me.work_authorization and derive_work_auth(me.nationality):
            me.work_authorization = derive_work_auth(me.nationality)
    if "work_authorization" in ans:
        v = ans["work_authorization"]
        if v not in ("citizen", "gcc_national", "iqama_transferable", "needs_sponsorship"):
            raise ApiError(422, "validation_error", "invalid work_authorization", fields=["work_authorization"])
        me.work_authorization = v
        _set_fact(db, me.id, "work_authorization", v)
    if "professional_license" in ans:
        v = str(ans["professional_license"] or "").strip()
        if v and norm(v) not in ("none", "no", "لا يوجد", "لا"):
            me.licenses = [v[:120]]
            _set_fact(db, me.id, "license", v[:120])
        else:
            me.licenses = []
            prof = dict(me.profile or {})
            prof["families_license_declined"] = True
            me.profile = prof
    if "min_salary_sar" in ans:
        try:
            v = int(ans["min_salary_sar"]) if ans["min_salary_sar"] not in (None, "") else None
        except (TypeError, ValueError):
            raise ApiError(422, "validation_error", "min_salary_sar must be a number", fields=["min_salary_sar"]) from None
        me.min_salary_sar = v
        if v:
            _set_fact(db, me.id, "min_salary", str(v))
    db.flush()
    # re-prepare applications that were waiting on these facts
    from ..agents import job_matching
    waiting = db.execute(select(Application, Job).join(Job, Job.id == Application.job_id)
                         .where(Application.candidate_id == me.id, Application.status == "needs_info")).all()
    if waiting:
        job_matching.run(db, me, job_ids=[j.id for _, j in waiting])
        ledger = application_writer.load_ledger(db, me)
        for a, j in waiting:
            m = db.execute(select(JobMatch).where(JobMatch.candidate_id == me.id, JobMatch.job_id == j.id)).scalar_one_or_none()
            application_writer.prepare(db, me, j, m, lang=a.lang, ledger=ledger)
    db.commit()
    return {"missing": missing_for(me), "questions": questions_for(me)}


@router.get("/profile")
def profile(me=Depends(current_user), db: Session = Depends(get_db)):
    facts = db.execute(select(CandidateFact).where(CandidateFact.candidate_id == me.id).order_by(CandidateFact.kind)).scalars().all()
    r = db.execute(select(Resume).where(Resume.candidate_id == me.id).order_by(Resume.created_at.desc())).scalars().first()
    return {"profile": me.profile or {},
            "facts": [{"id": f.id, "kind": f.kind, "value": f.value, "evidence": f.evidence, "source": f.source, "confidence": f.confidence} for f in facts],
            "resume": ({"id": r.id, "filename": r.filename, "lang": r.lang, "created_at": r.created_at.isoformat(), "parser": r.parser} if r else None)}


@router.delete("/profile/facts/{fact_id}")
def delete_fact(fact_id: str, me=Depends(current_user), db: Session = Depends(get_db)):
    f = db.get(CandidateFact, fact_id)
    if f is None or f.candidate_id != me.id:
        raise ApiError(404, "not_found")
    prof = dict(me.profile or {})
    key = {"skill": "skills", "title": "titles", "employer": "employers", "language": "languages", "certification": "certifications",
           "license": "licenses"}.get(f.kind)
    if key and isinstance(prof.get(key), list):
        prof[key] = [x for x in prof[key] if norm(x) != norm(f.value)]
        me.profile = prof
    db.delete(f)
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ location
def _apply_location(db: Session, me, loc: dict, radius_km) -> dict:
    me.location_label = (loc.get("label") or loc.get("city") or "")[:255]
    me.location_city = (loc.get("city") or (detect_city(loc.get("label") or "") or {}).get("en"))
    me.location_country = (loc.get("cc") or "sa")[:2]
    me.lat, me.lon, me.location_source = loc["lat"], loc["lon"], loc.get("source")
    if radius_km is not None:
        try:
            me.radius_km = max(1, min(int(radius_km), 200))
        except (TypeError, ValueError):
            raise ApiError(422, "validation_error", "radius_km must be a number", fields=["radius_km"]) from None
    db.add(Consent(candidate_id=me.id, purpose="location", granted=True))
    log_activity(db, me.id, "location_set", label=me.location_label)
    db.commit()
    return {"location": location_out(me)}


@router.get("/location/autocomplete")
def autocomplete(q: str = "", lang: str = "ar", session: str | None = None, me=Depends(current_user), db: Session = Depends(get_db)):
    from ..quotas import try_consume
    if len(q.strip()) < 2:
        return {"suggestions": []}
    if get_settings().google_maps_api_key and try_consume(db, me.id, "maps_calls"):
        db.commit()
        return {"suggestions": maps.suggest(q, lang, session)}
    return {"suggestions": maps.local_suggest(q)}


@router.post("/location")
def set_location(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    choice, text = (body or {}).get("choice_id"), (body or {}).get("text")
    if not choice and not text:
        raise ApiError(422, "validation_error", "choice_id or text required", fields=["choice_id", "text"])
    loc = maps.resolve(choice or "", text, me.ui_lang or "ar", (body or {}).get("session")) if choice else None
    if loc is None and text:
        sug = maps.local_suggest(text, 1)
        loc = maps.resolve(sug[0]["id"], text, me.ui_lang or "ar") if sug else maps.resolve("", text, me.ui_lang or "ar")
    if not loc or loc.get("lat") is None:
        raise ApiError(422, "location_not_found", "Location not found")
    return _apply_location(db, me, loc, (body or {}).get("radius_km"))


@router.post("/location/geolocate")
def geolocate(body: dict, me=Depends(current_user), db: Session = Depends(get_db)):
    try:
        lat, lon = float(body["lat"]), float(body["lon"])
    except (KeyError, TypeError, ValueError):
        raise ApiError(422, "validation_error", "lat and lon required", fields=["lat", "lon"]) from None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ApiError(422, "validation_error", "lat/lon out of range")
    return _apply_location(db, me, maps.reverse(lat, lon), body.get("radius_km"))
