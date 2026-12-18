"""job_discovery agent: public ATS APIs -> GCC-filtered, deduplicated jobs.

Sources: curated board list (data/boards.json, verified live) + every board detected on employer careers
pages by company_research (companies.ats_provider/ats_token). Only GCC (or remote-from-GCC) postings are kept."""
from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..connectors import ats
from ..connectors.gcc import in_gcc
from ..models import Company
from .common import agent_run, upsert_company, upsert_job

DATA = Path(__file__).resolve().parent.parent / "data"


@lru_cache
def curated_boards() -> list[dict]:
    return json.loads((DATA / "boards.json").read_text(encoding="utf-8"))["boards"]


def boards_for(db: Session, cc: str | None) -> list[dict]:
    boards = [dict(b) for b in curated_boards()]
    for b in boards:
        if b["provider"] == "smartrecruiters" and cc:
            b["kw"] = {"country": cc}
    seen = {(b["provider"], b["token"].lower()) for b in boards}
    for c in db.execute(select(Company).where(Company.ats_provider.is_not(None))).scalars():
        k = (c.ats_provider, (c.ats_token or "").lower())
        if c.ats_token and k not in seen:
            seen.add(k)
            boards.append({"provider": c.ats_provider, "token": c.ats_token, "name": c.name, "region": "discovered"})
    return boards


def fetch_all(boards: list[dict], workers: int = 6) -> list[tuple[dict, list[dict]]]:
    def one(b):
        return b, ats.fetch_board(b["provider"], b["token"], b.get("name"), **b.get("kw", {}))
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(one, boards))


def run(db: Session, candidate_id: str | None, cc: str | None, pipeline_id: str | None = None) -> dict:
    with agent_run(db, "job_discovery", candidate_id, pipeline_id) as rec:
        boards = boards_for(db, cc)
        results = fetch_all(boards)
        total = kept = new = 0
        new_ids = []
        for b, jobs in results:
            total += len(jobs)
            for j in jobs:
                if not j.get("title") or not j.get("url") or not in_gcc(j):
                    continue
                kept += 1
                comp = upsert_company(db, j["company_name"], source="ats", ats_provider=b["provider"], ats_token=b["token"],
                                      city=j.get("city"), country=j.get("country"))
                job, is_new = upsert_job(db, j, comp)
                if is_new:
                    new += 1
                    new_ids.append(job.id)
        rec.stats = {"boards": len(boards), "postings": total, "gcc": kept, "new": new}
        db.flush()
        return {**rec.stats, "new_ids": new_ids}
