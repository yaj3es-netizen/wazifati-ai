// Test fixtures for the contract mock (mock/server.mjs). TEST-ONLY data; shapes follow docs/API.md.
const hex = (n) => n.toString(16).padStart(32, "0");
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
const day = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);

const companies = [
  { name: "Salla", web: "https://salla.com", careers: "https://salla.com/careers", ats: "workable", city: "Jeddah" },
  { name: "Tamara", web: "https://tamara.co", careers: "https://tamara.co/careers", ats: "lever", city: "Riyadh" },
  { name: "Foodics", web: "https://foodics.com", careers: "https://foodics.com/careers", ats: "greenhouse", city: "Riyadh" },
  { name: "Lean Technologies", web: "https://leantech.me", careers: "https://leantech.me/careers", ats: "ashby", city: "Riyadh" },
  { name: "Red Sea Global", web: "https://redseaglobal.com", careers: "https://redseaglobal.com/en/careers", ats: "workday", city: "Jeddah" },
  { name: "Jahez", web: "https://jahez.net", careers: "https://jahez.net/careers", ats: "smartrecruiters", city: "Riyadh" },
];

const titles = [
  ["Senior Backend Engineer", 0, 91, "prepared"], ["مهندس برمجيات - واجهات خلفية", 4, 88, "prepared"], ["Data Analyst", 1, 84, "prepared"],
  ["Platform Engineer (Python)", 3, 79, "qualified"], ["مطور تطبيقات ويب", 0, 76, "submitted"], ["Machine Learning Engineer", 2, 72, "qualified"],
  ["DevOps Engineer", 5, 68, "interview"], ["Software Engineer, Payments", 1, 64, "qualified"], ["Business Intelligence Developer", 4, 58, "discovered"],
  ["QA Automation Engineer", 2, 55, "discovered"], ["Technical Support Specialist", 5, 49, "discovered"], ["Cloud Solutions Architect", 3, 46, "discovered"],
];

const jobs = titles.map(([title, ci, score, stage], i) => {
  const c = companies[ci];
  const jid = hex(0xa0 + i);
  const remote = i === 5 || i === 9;
  const extOnly = i === 10;
  return {
    job: {
      id: jid, title, company_name: c.name, company_id: hex(0x10 + ci), location: `${c.city}, Saudi Arabia`, city: c.city, country: "sa", remote,
      url: `${c.careers}/jobs/${1000 + i}`, apply_url: `${c.careers}/jobs/${1000 + i}/apply`, source: extOnly ? "search" : c.ats,
      apply_mode: extOnly ? "external_only" : i % 4 === 1 ? "email" : "extension", posted_at: day(i + 1), deadline: i === 0 ? day(-14) : null,
      salary: i === 2 ? { min: 14000, max: 18000, currency: "SAR" } : { min: null, max: null, currency: null }, discovered_at: ago(i * 3 + 1),
    },
    match: {
      score, stage, eligibility: i % 3 === 0 ? "unknown" : "ok", missing: i % 3 === 0 ? ["work_authorization"] : [],
      breakdown: {
        skills: { score: Math.round(score * 0.3), max: 30, detail: "8/10 skills: python, sql, fastapi, postgresql, docker…" },
        experience: { score: Math.round(score * 0.2), max: 20, detail: "5 years vs 4+ required" },
        title: { score: Math.round(score * 0.15), max: 15, detail: "Close to 'Backend Developer'" },
        location: { score: c.city === "Jeddah" ? 10 : 6, max: 10, detail: c.city === "Jeddah" ? "within 4 km" : "Riyadh · relocation" },
        salary: { score: i === 2 ? 9 : 5, max: 10, detail: i === 2 ? "within your range" : "not published" },
        education: { score: 8, max: 10, detail: "BSc Computer Science" },
        eligibility: { score: i % 3 === 0 ? 3 : 5, max: 5, detail: i % 3 === 0 ? "unknown: sponsorship" : "Saudi national" },
      },
      reasons: ["Strong skills overlap: Python, SQL, FastAPI", "Experience level matches the role", "Close to your selected area"],
      method: "embeddings", dismissed: false,
    },
    description: `${c.name} is hiring a ${title} in ${c.city}.\n\nResponsibilities\n• Design and build reliable services\n• Work with product and data teams\n\nRequirements\n• 4+ years of professional experience\n• Python and SQL`,
    company: { id: hex(0x10 + ci), name: c.name, website: c.web, careers_url: c.careers, ats_provider: c.ats, city: c.city, phone: ci === 0 ? "+966 12 000 0000" : null },
  };
});

const contacts = [
  { id: hex(0xc1), company_id: hex(0x10), company_name: "Salla", name: null, role: "HR / careers inbox", email: "careers@salla.example", phone: null, kind: "generic", verified: true, confidence: 0.95, do_not_contact: false,
    evidence: [{ source_url: "https://salla.com/careers", source_type: "official_site", snippet: "Send your CV to careers@salla.example", verification: null, found_at: ago(30) }] },
  { id: hex(0xc2), company_id: hex(0x11), company_name: "Tamara", name: "Nora Al-Qahtani", role: "Talent Acquisition Manager", email: "talent@tamara.example", phone: null, kind: "recruiter", verified: true, confidence: 0.9, do_not_contact: false,
    evidence: [{ source_url: "https://tamara.co/careers/jobs/1001", source_type: "job_post", snippet: "Questions? Contact talent@tamara.example", verification: null, found_at: ago(20) }] },
  { id: hex(0xc3), company_id: hex(0x14), company_name: "Red Sea Global", name: null, role: "Recruitment team", email: "recruitment@rsg.example", phone: "+966 12 000 0001", kind: "generic", verified: true, confidence: 0.85, do_not_contact: false,
    evidence: [{ source_url: "https://redseaglobal.com/en/contact", source_type: "official_site", snippet: "Recruitment: recruitment@rsg.example", verification: "valid", found_at: ago(50) }] },
  { id: hex(0xc4), company_id: hex(0x12), company_name: "Foodics", name: null, role: "People team", email: "people@foodics.example", phone: null, kind: "generic", verified: false, confidence: 0.55, do_not_contact: false,
    evidence: [{ source_url: "https://foodics.com/about", source_type: "official_site", snippet: "Join our people team", verification: "accept_all", found_at: ago(70) }] },
];

const activity = [
  ["jobs_matched", { qualified: 7, top_score: 91, top_title: "Senior Backend Engineer" }, 0.3],
  ["approval_needed", { count: 3 }, 0.5], ["applications_prepared", { count: 3, needs_info: 1 }, 0.6], ["contacts_found", { verified: 3 }, 0.8],
  ["jobs_discovered", { new: 18, gcc: 4 }, 1.2], ["search_results", { queries: 12, jobs: 9 }, 1.3], ["companies_researched", { companies: 22, careers_pages: 11 }, 1.6],
  ["employers_found", { added: 40, source: "osm" }, 2], ["search_started", { pipeline_id: hex(0x99) }, 2.1], ["location_set", { label: "جدة / Jeddah" }, 30], ["cv_parsed", { lang: "ar", skills: 14, titles: 3 }, 30.2],
].map(([kind, params, h], i) => ({ id: 900 - i, kind, params, created_at: ago(h) }));

const questions = [
  { key: "work_authorization", type: "choice", required: true, question_ar: "ما وضعك النظامي للعمل في السعودية؟", question_en: "What is your work authorisation in Saudi Arabia?",
    options: [{ value: "citizen", ar: "مواطن سعودي", en: "Saudi national" }, { value: "gcc_national", ar: "مواطن خليجي", en: "GCC national" },
      { value: "iqama_transferable", ar: "مقيم بإقامة قابلة للنقل", en: "Resident, transferable Iqama" }, { value: "needs_sponsorship", ar: "أحتاج إلى كفالة/تأشيرة", en: "Need visa sponsorship" }] },
  { key: "min_salary_sar", type: "number", required: false, question_ar: "ما الحد الأدنى للراتب الشهري المقبول (ريال)؟", question_en: "Minimum acceptable monthly salary (SAR)?" },
];

const profile = {
  name: "Sara Al-Harbi", email: "sara@example.com", phone: "+966512345678", city: "Jeddah", nationality: null, degree: "BSc Computer Science", degree_level: "bachelor",
  graduation_year: 2019, gpa: null, skills: ["python", "sql", "fastapi", "postgresql", "docker", "aws", "react", "typescript", "git", "linux", "redis", "pandas", "rest", "ci/cd"],
  titles: ["Backend Engineer", "Software Engineer", "مهندس برمجيات"], families: ["software"], employers: ["Unifonic", "Mozn"], languages: ["Arabic", "English"],
  certifications: ["AWS Certified Developer"], licenses: [], years_experience: 5, summary: null, lang: "ar",
};

const places = [
  { id: "local:city:jeddah", label_en: "Jeddah", label_ar: "جدة", source: "local", lat: 21.4858, lon: 39.1925 },
  { id: "local:district:jeddah-rawdah", label_en: "Al Rawdah, Jeddah", label_ar: "الروضة، جدة", source: "local", lat: 21.5636, lon: 39.1561 },
  { id: "local:city:riyadh", label_en: "Riyadh", label_ar: "الرياض", source: "local", lat: 24.7136, lon: 46.6753 },
  { id: "local:district:riyadh-olaya", label_en: "Al Olaya, Riyadh", label_ar: "العليا، الرياض", source: "local", lat: 24.6908, lon: 46.6853 },
  { id: "local:city:dammam", label_en: "Dammam", label_ar: "الدمام", source: "local", lat: 26.4207, lon: 50.0888 },
  { id: "local:city:khobar", label_en: "Al Khobar", label_ar: "الخبر", source: "local", lat: 26.2172, lon: 50.1971 },
];

const portalLinks = [
  { site: "LinkedIn", url: "https://www.linkedin.com/jobs/search/?keywords=Backend%20Engineer&location=Jeddah" },
  { site: "Bayt", url: "https://www.bayt.com/en/saudi-arabia/jobs/backend-engineer-jobs-in-jeddah/" },
  { site: "GulfTalent", url: "https://www.gulftalent.com/saudi-arabia/jobs/title/backend-engineer" },
  { site: "Jadarat", url: "https://jadarat.sa/" },
];

const employers = companies.map((c, i) => ({ id: hex(0x10 + i), name: c.name, website: c.web, careers_url: c.careers, ats_provider: c.ats, category: "technology", phone: null, distance_km: 2 + i * 3, source: "osm", source_ref: `node/${1000 + i}`, researched_at: ago(i + 1) }));

const admin = {
  config: {
    quotas: { pipeline_runs: 3, emails: 20, whatsapp: 5, llm_calls: 60, maps_calls: 20, search_queries: 20, company_crawls: 25 },
    features: { discovery: true, google_search: true, location_intelligence: true, company_research: true, recruiter_finder: true, application_writer: true, gmail_send: true, gmail_readonly: false, whatsapp: true, llm: true, embeddings: true, hunter: false, apollo: false },
    tunables: { match_threshold: 55, max_prepared_per_run: 10, search_radius_km: 25, auto_send_verified_recruiters: false, scheduler_interval_minutes: 360 },
    keys: { google_oauth: true, google_maps: false, search_provider: "searxng", whatsapp: true, llm: "gemini", hunter: false, apollo: false },
  },
  usage: { day: day(0), totals: { pipeline_runs: 9, emails: 14, whatsapp: 6, llm_calls: 132, maps_calls: 4, search_queries: 48, company_crawls: 61 }, users: [] },
  users: [
    { id: hex(0xe1), email: "sara@example.com", created_at: ago(48), search_status: "active", last_run_at: ago(1), applications: 3 },
    { id: hex(0xe2), email: null, created_at: ago(20), search_status: "idle", last_run_at: null, applications: 0 },
    { id: hex(0xe3), email: "khalid@example.com", created_at: ago(90), search_status: "paused", last_run_at: ago(30), applications: 7 },
  ],
  runs: [{ id: hex(0xf1), candidate_id: hex(0xe1), pipeline_id: hex(0x99), agent: "google_search", status: "error", stats: {}, error: "SearXNG returned HTTP 429 (rate limited)", attempt: 3, started_at: ago(5), finished_at: ago(5) }],
};

let appSeq = 0x500;
function makeApplication(j, status) {
  const aid = hex(appSeq++);
  return {
    id: aid, job: j.job, status, route: j.job.apply_mode, lang: "ar", pause_reason: status === "needs_info" ? "missing_info" : null,
    cover_letter: { id: hex(appSeq++), lang: "ar", title: `خطاب تقديم — ${j.job.title}`, content: `السادة فريق التوظيف في ${j.job.company_name}،\n\nيسعدني التقدم لوظيفة ${j.job.title}. لدي خمس سنوات من الخبرة في تطوير الأنظمة الخلفية باستخدام Python وFastAPI وPostgreSQL.\n\nمع خالص التحية،\nسارة الحربي`, generator: "llm" },
    answers: [
      { id: hex(appSeq++), question: "Years of professional experience?", answer: "5", needs_user: false, fact_ids: [hex(0x700)] },
      { id: hex(appSeq++), question: "What is your notice period?", answer: status === "needs_info" ? null : "30 days", needs_user: status === "needs_info", fact_ids: [] },
    ],
    claim_check: { ok: true, checked: 14, unsupported: [], removed: status === "needs_info" ? ["10 years of Kubernetes"] : [] },
    submitted_at: status === "submitted" || status === "interview" ? ago(26) : null, confirmation: null, created_at: ago(30),
  };
}

export const fixtures = { jobs, contacts, activity, questions, profile, places, portalLinks, employers, admin, makeApplication };
