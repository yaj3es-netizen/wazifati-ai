"""Operator configuration. Every external service is keyed by an env var the OPERATOR sets once
(see .env.example + SETUP.md). End users never enter keys. A missing key never breaks the app:
the matching feature falls back to a free/open alternative or is switched off."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- core -----------------------------------------------------------------
    app_name: str = "Wazifati AI"
    app_version: str = "0.1.0"
    public_url: str = "http://localhost:8080"          # where the dashboard is served (Caddy)
    api_prefix: str = "/api"
    database_url: str = "postgresql+psycopg://wazifati:wazifati@localhost:5432/wazifati"
    redis_url: str = "redis://localhost:6379/0"
    secret_key: str = "change-me-dev-only"              # JWT signing
    fernet_key: str = ""                               # tokens at rest; generate with Fernet.generate_key()
    allow_guest: bool = True                           # account without Google (CV + location work; Gmail needs Google)
    run_jobs_inline: bool = False                      # tests / no Redis: run pipeline in-process (background thread)
    cookie_secure: bool = False                        # set true behind HTTPS
    log_level: str = "INFO"
    log_json: bool = True
    http_fixtures_dir: str = ""                        # tests: serve recorded HTTP responses, no network
    user_agent: str = "WazifatiAI/0.1 (+https://github.com/yaj3es-netizen/wazifati-ai)"
    admin_emails: str = ""                             # comma-separated Google emails allowed on /admin
    admin_token: str = ""                              # alternative: header X-Admin-Token
    upload_max_mb: int = 8
    cors_origins: str = ""                             # extra origins (dashboard is same-origin by default)

    # --- Google ---------------------------------------------------------------
    google_client_id: str = ""                         # OAuth "Web application" client
    google_client_secret: str = ""
    google_extension_client_id: str = ""               # optional "Chrome Extension" client (getAuthToken)
    gmail_readonly_enabled: bool = False               # restricted scope: needs CASA for production
    google_maps_api_key: str = ""                      # Places API (New) + Geocoding (server key)
    google_cse_api_key: str = ""                       # legacy Custom Search JSON API (existing customers only, ends 2027-01-01)
    google_cse_cx: str = ""

    # --- free/open alternatives ------------------------------------------------
    searxng_url: str = ""                              # self-hosted SearXNG, e.g. http://searxng:8080
    brave_search_api_key: str = ""                     # optional paid/free-credit web search
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    overpass_url: str = "https://overpass-api.de/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter,https://overpass.kumi.systems/api/interpreter"  # comma list = failover
    osm_contact_email: str = ""                        # identifies the app to OSM services (policy)

    # --- WhatsApp Business Cloud API (Meta) -------------------------------------
    whatsapp_token: str = ""                           # system-user permanent token
    whatsapp_phone_number_id: str = ""
    whatsapp_business_number: str = ""                 # E.164 digits, used for wa.me opt-in link, e.g. 9665XXXXXXXX
    whatsapp_verify_token: str = ""                    # webhook verification handshake
    whatsapp_app_secret: str = ""                      # X-Hub-Signature-256 validation
    whatsapp_graph_version: str = "v27.0"                 # latest Graph API (released 2026-11-04), verified 2026-12-18
    whatsapp_template_digest: str = "wazifati_daily_digest"
    whatsapp_template_approval: str = "wazifati_approval_request"
    whatsapp_template_interview: str = "wazifati_interview_reminder"

    # --- contact data providers (optional) ---------------------------------------
    hunter_api_key: str = ""
    apollo_api_key: str = ""

    # --- LLM (OpenAI-compatible; free tiers) -------------------------------------
    gemini_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""
    llm_order: str = "gemini,groq,openrouter"
    gemini_model: str = "gemini-3.5-flash-lite"
    groq_model: str = "openai/gpt-oss-20b"
    openrouter_model: str = "openrouter/free"
    embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = 768

    # --- default per-user limits (operator can override live in /admin) -----------
    quota_pipeline_runs_per_day: int = 3
    quota_emails_per_day: int = 20
    quota_whatsapp_per_day: int = 5
    quota_llm_calls_per_day: int = 60
    quota_maps_calls_per_day: int = 20
    quota_search_queries_per_day: int = 20
    quota_company_crawls_per_day: int = 25
    match_threshold: int = 55
    max_prepared_per_run: int = 10
    search_radius_km: int = 25
    auto_send_verified_recruiters: bool = False         # operator switch; still capped
    scheduler_interval_minutes: int = 360               # cloud re-runs discovery for active users
    step_max_attempts: int = 3                          # pipeline step retries
    retry_backoff_seconds: float = 5.0                  # exponential: 5s, 10s, 20s
    stale_pipeline_minutes: int = 30                    # running pipeline without heartbeat -> re-queued

    @property
    def features(self) -> dict:
        return {
            "google_login": bool(self.google_client_id and self.google_client_secret),
            "guest_login": self.allow_guest,
            "gmail_send": bool(self.google_client_id and self.google_client_secret),
            "gmail_readonly": bool(self.google_client_id and self.gmail_readonly_enabled),
            "google_places": bool(self.google_maps_api_key),
            "google_cse": bool(self.google_cse_api_key and self.google_cse_cx),
            "searxng": bool(self.searxng_url),
            "brave_search": bool(self.brave_search_api_key),
            "whatsapp": bool(self.whatsapp_token and self.whatsapp_phone_number_id),
            "hunter": bool(self.hunter_api_key),
            "apollo": bool(self.apollo_api_key),
            "llm": bool(self.gemini_api_key or self.groq_api_key or self.openrouter_api_key),
            "embeddings": bool(self.gemini_api_key),
            "osm": True,
            "ats_apis": True,
        }

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()


def reset_settings_cache() -> None:
    get_settings.cache_clear()
