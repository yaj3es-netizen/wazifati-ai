// Thin, typed client for the FastAPI backend (contract: docs/API.md). Same-origin /api, cookie session.
import type {
  ActivityItem, AdminConfig, AdminUsage, AdminUser, AgentRun, Application, ApprovalItem, ApprovalsList, ApproveResult,
  Consent, Contact, CvUploadResult, Employer, GmailStatus, ImportResult, JobDetail, JobListItem, Lang, Location, Me,
  Paged, Permissions, PipelineSummary, Profile, PublicConfig, Question, SearchStatus, Stats, Suggestion, WhatsappOptin, WhatsappStatus,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public body?: unknown) {
    super(message);
    this.name = "ApiError";
  }
}

const BASE = "/api";

type Opts = { method?: string; body?: unknown; form?: FormData; idempotencyKey?: string; signal?: AbortSignal };

export async function request<T>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET");
  const headers: Record<string, string> = { Accept: "application/json" };
  // CSRF: cookie-authenticated mutations must carry this header (API.md › Conventions).
  if (method !== "GET") headers["X-Requested-With"] = "wazifati";
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers, body, credentials: "same-origin", signal: opts.signal, cache: "no-store" });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network", "Network error");
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? `http_${res.status}`, err?.message ?? res.statusText, data);
  }
  return data as T;
}

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const qs = (p: Record<string, string | number | boolean | undefined | null>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
};

export const api = {
  config: () => request<PublicConfig>("/config"),
  me: () => request<Me>("/me"),
  updateMe: (patch: Partial<Pick<Me, "ui_lang" | "display_name">>) => request<Me>("/me", { method: "PATCH", body: patch }),
  guest: (lang: Lang) => request<{ token: string; candidate: Me }>("/auth/guest", { body: { lang } }),
  logout: (all_devices = false) => request<{ ok: boolean }>("/auth/logout", { body: { all_devices } }),
  googleStartUrl: (want: "login" | "gmail" | "gmail_read", next: string) => `${BASE}/auth/google/start${qs({ want, next })}`,
  pairExtension: () => request<{ code: string; expires_at: string }>("/auth/extension/pair", { body: {} }),

  uploadCv: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<CvUploadResult>("/onboarding/cv", { form });
  },
  questions: () => request<{ questions: Question[] }>("/onboarding/questions"),
  answer: (answers: Record<string, string | number>) => request<{ missing: string[]; questions: Question[] }>("/onboarding/answers", { body: { answers } }),
  profile: () => request<{ profile: Profile; facts: { id: string; kind: string; value: string; evidence: string | null; source: string; confidence: number }[]; resume: { id: string; filename: string; lang: string; created_at: string; parser: string } | null }>("/profile"),

  autocomplete: (q: string, lang: Lang, session: string, signal?: AbortSignal) =>
    request<{ suggestions: Suggestion[] }>(`/location/autocomplete${qs({ q, lang, session })}`, { signal }),
  setLocation: (b: { choice_id?: string; text?: string; radius_km?: number; session?: string }) => request<{ location: Location }>("/location", { body: b }),
  geolocate: (lat: number, lon: number, radius_km?: number) => request<{ location: Location }>("/location/geolocate", { body: { lat, lon, radius_km } }),

  startSearch: () => request<{ pipeline_id: string; status: string; search_status: string }>("/search/start", { body: {}, idempotencyKey: newKey() }),
  pauseSearch: () => request<{ search_status: string }>("/search/pause", { body: {} }),
  resumeSearch: () => request<{ search_status: string }>("/search/resume", { body: {} }),
  searchStatus: () => request<SearchStatus>("/search/status"),

  stats: () => request<Stats>("/dashboard/stats"),
  pipeline: () => request<PipelineSummary>("/dashboard/pipeline"),
  activity: (limit = 30, before_id?: number) => request<{ items: ActivityItem[] }>(`/dashboard/activity${qs({ limit, before_id })}`),

  jobs: (p: { stage?: string; min_score?: number; q?: string; remote?: boolean; limit?: number; offset?: number; sort?: "score" | "recent" }) =>
    request<Paged<JobListItem>>(`/jobs${qs(p)}`),
  job: (id: string) => request<JobDetail>(`/jobs/${encodeURIComponent(id)}`),
  dismissJob: (id: string) => request<{ ok: boolean }>(`/jobs/${encodeURIComponent(id)}/dismiss`, { body: {} }),
  prepareJob: (id: string, lang?: Lang) => request<{ application: Application }>(`/jobs/${encodeURIComponent(id)}/prepare`, { body: lang ? { lang } : {} }),
  portalLinks: () => request<{ links: { site: string; url: string }[] }>("/jobs/portal-links"),
  employers: (limit = 100) => request<{ items: Employer[] }>(`/employers${qs({ limit })}`),
  importEmployers: (radius_km?: number) => request<ImportResult>("/employers/import", { body: radius_km ? { radius_km } : {} }),

  approvals: () => request<ApprovalsList>("/approvals"),
  approve: (ids: string[] | "all") =>
    request<ApproveResult>("/approvals/approve", { body: ids === "all" ? { all: true } : { ids }, idempotencyKey: newKey() }),
  editApproval: (id: string, patch: { subject?: string; body?: string }) => request<ApprovalItem>(`/approvals/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }),
  rejectApproval: (id: string) => request<{ ok: boolean }>(`/approvals/${encodeURIComponent(id)}/reject`, { body: {} }),

  applications: (status?: string) => request<Paged<Application>>(`/applications${qs({ status })}`),
  answerApplication: (id: string, answers: { id: string; answer: string }[]) => request<Application>(`/applications/${encodeURIComponent(id)}/answers`, { body: { answers } }),
  setApplicationStatus: (id: string, status: string, note?: string) => request<Application>(`/applications/${encodeURIComponent(id)}/status`, { body: { status, note } }),
  markSubmitted: (id: string, confirmation?: string) => request<Application>(`/applications/${encodeURIComponent(id)}/submitted`, { body: { confirmation: confirmation ?? "", route: "manual" } }),

  contacts: (p: { verified?: boolean; limit?: number; offset?: number } = {}) => request<Paged<Contact>>(`/contacts${qs(p)}`),
  doNotContact: (id: string) => request<{ ok: boolean }>(`/contacts/${encodeURIComponent(id)}/do-not-contact`, { body: {} }),

  permissions: () => request<Permissions>("/settings/permissions"),
  setPermissions: (p: Partial<Permissions>) => request<Permissions>("/settings/permissions", { method: "PUT", body: p }),
  gmail: () => request<GmailStatus>("/gmail/status"),
  gmailDisconnect: () => request<{ ok: boolean }>("/gmail/disconnect", { body: {} }),
  whatsapp: () => request<WhatsappStatus>("/whatsapp/status"),
  whatsappOptin: () => request<WhatsappOptin>("/whatsapp/optin", { body: {} }),
  whatsappDisconnect: () => request<{ ok: boolean }>("/whatsapp/disconnect", { body: {} }),

  consents: () => request<{ items: Consent[] }>("/privacy/consents"),
  setConsent: (purpose: string, granted: boolean) => request<Consent>("/privacy/consents", { body: { purpose, granted } }),
  exportUrl: `${BASE}/privacy/export`,
  deleteMe: () => request<{ deleted: boolean }>("/privacy/me", { method: "DELETE", body: { confirm: "DELETE" } }),

  adminConfig: () => request<AdminConfig>("/admin/config"),
  adminPatch: (patch: Partial<AdminConfig>) => request<AdminConfig>("/admin/config", { method: "PATCH", body: patch }),
  adminUsage: (day?: string) => request<AdminUsage>(`/admin/usage${qs({ day })}`),
  adminUsers: (limit = 50, offset = 0) => request<Paged<AdminUser>>(`/admin/users${qs({ limit, offset })}`),
  adminRuns: (status?: string, limit = 50) => request<{ items: AgentRun[] }>(`/admin/agent-runs${qs({ status, limit })}`),
  adminPauseUser: (id: string) => request<{ search_status: string }>(`/admin/users/${encodeURIComponent(id)}/pause`, { body: {} }),
};

/** Full page load (drops every in-memory cache), used after sign-out and account deletion. */
export function hardNavigate(path: string) {
  window.location.replace(new URL(path, window.location.origin).toString());
}
