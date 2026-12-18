"""FastAPI application: `uvicorn app.main:app`. All routes under /api (see docs/API.md)."""
from __future__ import annotations

import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .api import actions, auth, onboarding, search, system
from .api.deps import ApiError
from .config import get_settings
from .logging_setup import request_id, setup_logging

log = logging.getLogger("wazifati.api")


def _err(status: int, code: str, message: str, **extra) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message, **extra}}, status_code=status)


def create_app() -> FastAPI:
    setup_logging()
    s = get_settings()
    if s.secret_key == "change-me-dev-only" or len(s.secret_key) < 32:
        log.warning("SECRET_KEY is weak or default: set a long random value in .env")
    if not s.fernet_key:
        log.warning("FERNET_KEY not set: tokens/CVs are encrypted with a key derived from SECRET_KEY; set FERNET_KEY in production")
    app = FastAPI(title="Wazifati AI API", version=s.app_version, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
    origins = [o.strip() for o in s.cors_origins.split(",") if o.strip()]
    if origins:
        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_origin_regex=r"chrome-extension://.*",
                           allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
    else:   # the extension calls the API with a Bearer token from its own origin
        app.add_middleware(CORSMiddleware, allow_origin_regex=r"chrome-extension://.*", allow_credentials=False,
                           allow_methods=["*"], allow_headers=["*"])

    @app.middleware("http")
    async def access_log(request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        token = request_id.set(rid)
        t0 = time.perf_counter()
        try:
            resp = await call_next(request)
        except Exception:
            log.exception("unhandled", extra={"path": request.url.path})
            resp = _err(500, "internal_error", "Something went wrong; it has been logged")
        finally:
            request_id.reset(token)
        resp.headers["X-Request-ID"] = rid
        if not request.url.path.startswith("/api/health"):
            log.info("request", extra={"method": request.method, "path": request.url.path, "status": resp.status_code,
                                       "ms": round((time.perf_counter() - t0) * 1000, 1), "request_id": rid})
        return resp

    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError):
        return _err(e.status, e.code, e.message, **e.extra)

    @app.exception_handler(RequestValidationError)
    async def validation(_: Request, e: RequestValidationError):
        fields = [".".join(str(x) for x in err.get("loc", [])[1:]) for err in e.errors()]
        return _err(422, "validation_error", "Invalid request", fields=fields)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, e: StarletteHTTPException):
        code = {401: "unauthorized", 403: "forbidden", 404: "not_found", 405: "method_not_allowed"}.get(e.status_code, "http_error")
        return _err(e.status_code, code, str(e.detail))

    for r in (system.router, auth.router, auth.me_router, onboarding.router, search.router, actions.router):
        app.include_router(r, prefix="/api")
    return app


app = create_app()
