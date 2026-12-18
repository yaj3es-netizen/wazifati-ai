// Types mirror wazifati-ai/docs/API.md (v1). Keep in sync with that file.

export type Lang = "ar" | "en";

export interface Location {
  label: string;
  city: string | null;
  country: string | null;
  lat: number | null;
  lon: number | null;
  radius_km: number;
  source: "local" | "places" | "osm" | "geolocation" | string;
}

export interface Job {
  id: string;
  title: string;
  company_name: string;
  company_id: string | null;
  location: string | null;
  city: string | null;
  country: string | null;
  remote: boolean;
  url: string;
  apply_url: string | null;
  source: string;
  apply_mode: "extension" | "email" | "external_only";
  posted_at: string | null;
  deadline: string | null;
  salary: { min: number | null; max: number | null; currency: string | null };
  discovered_at: string;
  description?: string | null;
}

export type Stage = "discovered" | "qualified" | "prepared" | "submitted" | "interview" | "rejected" | "archived";

export interface BreakdownItem { score: number; max: number; detail: string }
export type BreakdownKey = "skills" | "experience" | "title" | "location" | "salary" | "education" | "eligibility";

export interface Match {
  score: number;
  stage: Stage;
  eligibility: "ok" | "unknown" | "fail";
  missing: string[];
  breakdown: Partial<Record<BreakdownKey, BreakdownItem>>;
  reasons: string[];
  method: string;
  dismissed: boolean;
}

export interface Answer { id: string; question: string; answer: string | null; needs_user: boolean; fact_ids: string[] }

export type AppStatus = "needs_info" | "prepared" | "approved" | "submitted" | "paused" | "interview" | "rejected" | "offer" | "withdrawn";

export interface Application {
  id: string;
  job: Job;
  status: AppStatus;
  route: "extension" | "email" | "external_only";
  lang: Lang;
  pause_reason: string | null;
  cover_letter: { id: string; lang: Lang; title: string | null; content: string; generator: string } | null;
  answers: Answer[];
  claim_check: { ok: boolean; checked: number; unsupported: string[]; removed: string[] };
  submitted_at: string | null;
  confirmation: string | null;
  created_at: string;
}

export interface Me {
  id: string;
  email: string | null;
  display_name: string | null;
  ui_lang: Lang;
  is_admin: boolean;
  is_guest: boolean;
  location: Location | null;
  search_status: "idle" | "running" | "active" | "paused";
  last_run_at: string | null;
  gmail: { connected: boolean; email: string | null; can_send: boolean; can_read: boolean };
  whatsapp: { connected: boolean; number: string | null };
  onboarding: { has_cv: boolean; has_location: boolean; missing: string[]; can_start: boolean };
}

export interface PublicConfig {
  app_name: string;
  version: string;
  features: {
    google_login: boolean;
    guest_login: boolean;
    gmail_send: boolean;
    gmail_readonly: boolean;
    google_places: boolean;
    search_provider: string | null;
    whatsapp: boolean;
    hunter: boolean;
    apollo: boolean;
    llm: boolean;
    embeddings: boolean;
    osm: boolean;
    ats_apis: boolean;
  };
  whatsapp_business_number: string | null;
  google_extension_client_id: string | null;
  upload_max_mb: number;
}

export interface QuestionOption { value: string; ar: string; en: string }
export interface Question {
  key: string;
  type: "choice" | "text" | "number";
  required: boolean;
  question_ar: string;
  question_en: string;
  options?: QuestionOption[];
}

export interface Profile {
  name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  nationality: string | null;
  degree: string | null;
  degree_level: string | null;
  graduation_year: string | number | null;
  gpa: string | number | null;
  skills: string[];
  titles: string[];
  families: string[];
  employers: string[];
  languages: string[];
  certifications: string[];
  licenses: string[];
  years_experience: number | null;
  summary: string | null;
  lang: string | null;
}

export interface CvUploadResult {
  resume_id: string;
  lang: string;
  parser: string;
  profile: Profile;
  facts_count: number;
  missing: Question[];
}

export interface Suggestion { id: string; label_en: string; label_ar: string; source: string }

export interface PipelineStep {
  agent: string;
  status: "running" | "ok" | "error" | "skipped" | "queued" | string;
  attempts: number;
  stats: Record<string, unknown>;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface SearchStatus {
  search_status: Me["search_status"];
  last_run_at: string | null;
  pipeline: {
    id: string;
    status: "queued" | "running" | "ok" | "partial" | "error";
    started_at: string | null;
    finished_at: string | null;
    steps: PipelineStep[];
  } | null;
}

export interface Stats {
  jobs_discovered: number;
  jobs_qualified: number;
  applications_prepared: number;
  applications_submitted: number;
  interviews: number;
  verified_contacts: number;
  employers_nearby: number;
  pending_approvals: number;
  emails_sent_today: number;
  email_daily_cap: number;
}

export interface PipelineSummary {
  stages: { key: Stage; count: number }[];
  paused: number;
  needs_info: number;
}

export interface ActivityItem { id: number; kind: string; params: Record<string, unknown>; created_at: string }

export interface Evidence { source_url: string; source_type: string; snippet: string | null; verification: string | null; found_at: string }
export interface Contact {
  id: string;
  company_id: string;
  company_name: string;
  name: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  kind: "generic" | "recruiter" | "hiring_manager";
  verified: boolean;
  confidence: number;
  do_not_contact: boolean;
  evidence: Evidence[];
}

export interface JobListItem { job: Job; match: Match }
export interface JobDetail {
  job: Job;
  match: Match;
  company: { id: string; name: string; website: string | null; careers_url: string | null; ats_provider: string | null; city: string | null; phone: string | null } | null;
  contacts: Contact[];
  application: Application | null;
}

export interface ApprovalItem {
  id: string;
  application_id: string;
  job: Job;
  to: string;
  contact: Contact | null;
  subject: string;
  body: string;
  lang: Lang;
  attachment: string | null;
  created_at: string;
}
export interface ApprovalsList { items: ApprovalItem[]; daily_cap: number; sent_today: number; remaining: number; gmail_connected: boolean }
export interface ApproveResult { sent: number; failed: number; skipped_quota: number; results: { id: string; status: string; error: string | null }[] }

export interface Permissions {
  discovery: boolean;
  contact_research: boolean;
  prepare_applications: boolean;
  email_mode: "off" | "daily_batch" | "auto_verified";
  whatsapp_notifications: boolean;
  reply_monitoring: boolean;
  emails_per_day: number;
  emails_per_day_max: number;
  blocked_companies: string[];
  /** Operator switch `auto_send_verified_recruiters` (backend extra; absent = unknown). */
  auto_send_allowed?: boolean;
}

export interface GmailStatus { connected: boolean; email: string | null; scopes: string[]; can_send: boolean; can_read: boolean; sent_today: number; daily_cap: number; connect_url: string }
export interface WhatsappOptin { code: string; link: string; qr_svg?: string }
export interface WhatsappStatus { configured: boolean; connected: boolean; number: string | null; optin: WhatsappOptin | null }

export interface Consent { purpose: string; granted: boolean; text_version: string; created_at: string }

export interface Employer { id: string; name: string; website: string | null; careers_url: string | null; ats_provider: string | null; category: string | null; phone: string | null; distance_km: number | null; source: string; source_ref: string | null; researched_at: string | null }
export interface ImportResult { source: string; found: number; added: number; with_website: number }

export interface AdminConfig {
  quotas: Record<string, number>;
  features: Record<string, boolean>;
  tunables: Record<string, number | boolean>;
  keys: Record<string, unknown>;
}
export interface AdminUsage { day: string; totals: Record<string, number>; users: { candidate_id: string; email: string | null; metrics: Record<string, number> }[] }
export interface AdminUser { id: string; email: string | null; created_at: string; search_status: string; last_run_at: string | null; applications: number }
export interface AgentRun { id: string; candidate_id: string | null; pipeline_id: string | null; agent: string; status: string; stats: Record<string, unknown>; error: string | null; attempt?: number; started_at: string; finished_at: string | null }

export interface Paged<T> { total: number; items: T[] }
