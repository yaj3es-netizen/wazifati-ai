// Wazifati – OPTIONAL free AI with automatic provider rotation.
import { keyProvider } from './aikey.js';
import { effectiveGender } from './gender.js';
// Order: Chrome built-in AI (Gemini Nano, on-device, no key) -> the user's own free-tier keys (Gemini, Groq, OpenRouter,
// Cerebras, Mistral, any OpenAI-compatible endpoint). No shared keys ship with Wazifati. Output is plain text, never executed.

/** Provider presets. Base URLs / model ids / free status verified 2026-12-17 (see README "Free AI" section for sources). */
export const PROVIDER_PRESETS = [
  { id: 'gemini', label: 'Google AI Studio (Gemini)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite'], keyUrl: 'https://aistudio.google.com/apikey', dailyCap: 200, free: 'free' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-20b', models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'], keyUrl: 'https://console.groq.com/keys', dailyCap: 95, free: 'free', extra: { reasoning_effort: 'low' } },
  { id: 'openrouter', label: 'OpenRouter (:free models)', baseUrl: 'https://openrouter.ai/api/v1', model: 'openrouter/free', models: ['openrouter/free'], keyUrl: 'https://openrouter.ai/settings/keys', dailyCap: 45, free: 'free', headers: { 'X-Title': 'Wazifati' } },
  { id: 'cerebras', label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', model: 'gpt-oss-120b', models: ['gpt-oss-120b', 'qwen-3.8-27b'], keyUrl: 'https://cloud.cerebras.ai/', dailyCap: 200, free: 'trial', extra: { reasoning_effort: 'low' } },
  { id: 'mistral', label: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', models: ['mistral-small-latest'], keyUrl: 'https://console.mistral.ai/api-keys', dailyCap: 200, free: 'paid' },
  { id: 'custom', label: 'OpenAI-compatible', baseUrl: '', model: '', models: [], keyUrl: '', dailyCap: 200, free: 'unknown' },
];
export const CHROME_AI_ID = 'chrome';
export const CHROME_AI_LANGS = ['en', 'ja', 'es', 'de', 'fr']; // Prompt API languages (Arabic not yet supported)

export function presetFor(id) { return PROVIDER_PRESETS.find((p) => p.id === id) || PROVIDER_PRESETS[PROVIDER_PRESETS.length - 1]; }

export function chatUrl(baseUrl) {
  const b = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(b)) throw new Error('Base URL must start with https://');
  return /\/chat\/completions$/.test(b) ? b : `${b}/chat/completions`;
}

export function originPattern(baseUrl) {
  const u = new URL(chatUrl(baseUrl));
  return `${u.origin}/*`;
}

export class AIError extends Error {
  constructor(message, { status = 0, kind = 'error', retryAfter = 0 } = {}) { super(message); this.status = status; this.kind = kind; this.retryAfter = retryAfter; }
}

/** One OpenAI-compatible chat call. cfg: {baseUrl, apiKey, model, extra?, headers?} */
export async function chat(cfg, messages, { temperature = 0.4, maxTokens = 700, fetchImpl = globalThis.fetch, timeoutMs = 45000 } = {}) {
  if (!cfg || !cfg.apiKey || !cfg.baseUrl || !cfg.model) throw new AIError('AI is not configured', { kind: 'config' });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(chatUrl(cfg.baseUrl), {
      method: 'POST',
      signal: ctl.signal,
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}`, ...(cfg.headers || {}) },
      body: JSON.stringify({ model: cfg.model, messages, temperature, max_tokens: maxTokens, ...(cfg.extra || {}) }),
    });
  } catch (e) {
    clearTimeout(timer);
    throw new AIError(e && e.name === 'AbortError' ? 'timeout' : `network: ${e && e.message}`, { kind: e && e.name === 'AbortError' ? 'timeout' : 'network' });
  }
  try {
    const txt = await res.text();
    if (!res.ok) {
      const ra = Number(res.headers && res.headers.get && res.headers.get('retry-after')) || 0;
      const kind = res.status === 429 ? 'rate' : res.status >= 500 ? 'server' : [401, 402, 403].includes(res.status) ? 'auth' : 'bad';
      throw new AIError(`HTTP ${res.status}: ${txt.slice(0, 160)}`, { status: res.status, kind, retryAfter: ra });
    }
    let data;
    try { data = JSON.parse(txt); } catch (_) { throw new AIError('Unexpected response format', { kind: 'bad' }); }
    const out = data.choices?.[0]?.message?.content;
    if (typeof out !== 'string' || !out.trim()) throw new AIError('Empty answer', { kind: 'empty' });
    return out.trim();
  } finally { clearTimeout(timer); }
}

// ---------------- Chrome built-in AI (Prompt API) ----------------
const getLM = (g = globalThis) => (g && g.LanguageModel) || null;
const hasArabic = (s) => /[\u0600-\u06FF]/.test(s || '');

/** 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported-language' | 'missing' */
export async function chromeAiStatus(lang = 'en', LM = getLM()) {
  if (!LM || typeof LM.availability !== 'function') return 'missing';
  if (!CHROME_AI_LANGS.includes(lang)) return 'unsupported-language';
  try { return await LM.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: [lang] }] }); } catch (_) { return 'unavailable'; }
}

async function chromePrompt(LM, { system, user, lang }) {
  const opts = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: [lang] }], initialPrompts: system ? [{ role: 'system', content: system }] : [] };
  const session = await LM.create(opts);
  try {
    const out = await session.prompt(user);
    if (typeof out !== 'string' || !out.trim()) throw new AIError('Empty answer', { kind: 'empty' });
    return out.trim();
  } finally { try { session.destroy && session.destroy(); } catch (_) { /* ignore */ } }
}

// ---------------- Rotation router ----------------
const today = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const COOLDOWN = { rate: 60e3, server: 30e3, timeout: 30e3, network: 30e3, empty: 60e3, bad: 10 * 60e3, auth: 6 * 3600e3, config: 0, error: 30e3 };

export function freshUsage(now = Date.now()) { return { date: today(now), counts: {}, cooldownUntil: {}, lastError: {}, lastOk: {} }; }

function rollUsage(u, now) {
  const x = u && typeof u === 'object' ? { counts: {}, cooldownUntil: {}, lastError: {}, lastOk: {}, ...u } : freshUsage(now);
  if (x.date !== today(now)) { x.date = today(now); x.counts = {}; }
  return x;
}

const memoryStore = () => { let v = null; return { get: async () => v, set: async (x) => { v = x; } }; };
export const chromeUsageStore = {
  get: async () => (globalThis.chrome?.storage?.local ? (await chrome.storage.local.get('aiUsage')).aiUsage : null),
  set: async (v) => { if (globalThis.chrome?.storage?.local) await chrome.storage.local.set({ aiUsage: v }); },
};

/** The providers the user enabled, in order. settings.aiProviders: [{id, enabled, apiKey, model, baseUrl}] */
export function enabledProviders(settings = {}) {
  const list = [];
  const own = keyProvider(settings.aiKey);
  if (own) list.push(own);
  if (settings.aiChrome !== false) list.push({ id: CHROME_AI_ID, label: 'Chrome built-in AI', dailyCap: Infinity });
  for (const p of settings.aiProviders || []) {
    if (!p || !p.enabled || !p.apiKey) continue;
    const pre = presetFor(p.id);
    const baseUrl = p.baseUrl || pre.baseUrl;
    const model = p.model || pre.model;
    if (!baseUrl || !model) continue;
    list.push({ id: p.id, label: pre.label, baseUrl, model, apiKey: p.apiKey, extra: pre.extra, headers: pre.headers, dailyCap: Number(p.dailyCap) || pre.dailyCap });
  }
  return list;
}

/**
 * Create a router that tries providers in order and falls back automatically on 429 / 5xx / timeouts / auth errors.
 * @param {{providers:Array, store?:{get,set}, fetchImpl?:Function, LM?:object, now?:Function, timeoutMs?:number}} o
 */
export function createRouter({ providers = [], store = memoryStore(), fetchImpl = globalThis.fetch, LM = getLM(), now = () => Date.now(), timeoutMs = 30000 } = {}) {
  async function run({ system = '', user, lang = 'en', maxTokens = 400, temperature = 0.4 }) {
    const t = now();
    const usage = rollUsage(await store.get(), t);
    const tried = [];
    const needsArabic = lang === 'ar' || hasArabic(user) || hasArabic(system);
    for (const p of providers) {
      const cd = usage.cooldownUntil[p.id] || 0;
      if (cd > t) { tried.push({ id: p.id, skipped: 'cooldown' }); continue; }
      if ((usage.counts[p.id] || 0) >= (p.dailyCap ?? Infinity)) { tried.push({ id: p.id, skipped: 'daily-limit' }); continue; }
      try {
        let text;
        if (p.id === CHROME_AI_ID) {
          if (needsArabic) { tried.push({ id: p.id, skipped: 'language' }); continue; }
          const st = await chromeAiStatus(lang, LM);
          if (st !== 'available' && st !== 'downloadable' && st !== 'downloading') { tried.push({ id: p.id, skipped: st }); continue; }
          text = await chromePrompt(LM, { system, user, lang });
        } else {
          text = await chat(p, [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: user }], { temperature, maxTokens, fetchImpl, timeoutMs });
        }
        usage.counts[p.id] = (usage.counts[p.id] || 0) + 1;
        usage.lastOk[p.id] = new Date(t).toISOString();
        delete usage.lastError[p.id];
        await store.set(usage);
        return { text, provider: p.id, tried };
      } catch (e) {
        const kind = e instanceof AIError ? e.kind : (e && e.name === 'NotSupportedError' ? 'bad' : 'error');
        const wait = e && e.retryAfter ? Math.min(e.retryAfter * 1000, 3600e3) : COOLDOWN[kind] ?? 30e3;
        if (wait) usage.cooldownUntil[p.id] = t + wait;
        usage.lastError[p.id] = `${kind}: ${String(e && e.message || e).slice(0, 120)}`;
        if (kind === 'rate' || kind === 'server' || kind === 'timeout') usage.counts[p.id] = (usage.counts[p.id] || 0) + 1; // failed calls also use quota
        tried.push({ id: p.id, error: kind });
      }
    }
    await store.set(usage);
    const err = new AIError(providers.length ? 'All AI providers are busy or unavailable right now' : 'No AI provider is set up', { kind: providers.length ? 'exhausted' : 'none' });
    err.tried = tried;
    throw err;
  }
  return { run, providers };
}

// ---------------- Tasks (short prompts, small outputs, to stay inside free limits) ----------------
export function profileBrief(p = {}) {
  return [
    p.name && `Name: ${p.name}`,
    p.degree && `Degree: ${p.degree}`,
    p.university && `University: ${p.university}`,
    p.graduationYear && `Graduation year: ${p.graduationYear}`,
    p.titles?.length && `Titles: ${p.titles.slice(0, 5).join(', ')}`,
    p.skills?.length && `Skills: ${p.skills.slice(0, 20).join(', ')}`,
    p.experience?.length && `Experience: ${p.experience.slice(0, 5).join(' | ')}`,
    p.summary && `Summary: ${String(p.summary).slice(0, 300)}`,
    p.city && `City: ${p.city}`,
  ].filter(Boolean).join('\n').slice(0, 1800);
}

const LANG_NAME = { ar: 'Modern Standard Arabic as written in Saudi Arabia', en: 'English' };
const HONEST = 'Never invent experience, employers, degrees, skills, dates, availability or willingness to relocate that are not in the profile. Plain text only, no markdown, no placeholders, no em-dashes or en-dashes.';
/** House style for everything the AI writes for the user. English only, so English prompts stay pure English
 * (any Arabic script in a prompt makes the router skip Chrome's built-in AI). */
export const STYLE = ' Style: start with the point, not a stock opener (no "I am writing to express my interest", "I hope this finds you well"). No filler or buzzwords (passionate, dynamic, results-driven, team player, fast-paced, leverage, synergy). Short, concrete sentences built from the profile facts, in the plain business register used in Saudi Arabia.';
/** Arabic additions to STYLE: Arabic stock openers and buzzwords, and the Saudi MSA register. Only for Arabic output. */
export const STYLE_AR = ' Arabic: no stock opener (no "يسعدني أن أتقدم", "أتقدم إليكم بطلبي هذا") and no filler (شغوف، ديناميكي، بيئة عمل محفزة). Write natural Saudi business Arabic (MSA, not a literal translation, not Egyptian or Levantine wording).';
/** The style rule for a task language: the Arabic examples are included only when the output is Arabic. */
export function styleRule(lang = 'en') { return lang === 'ar' ? STYLE + STYLE_AR : STYLE; }
/** The writer's gender for the AI: the user's choice or a trusted detection (≥ 0.8); otherwise unknown. */
function writerGender(profile = {}) { return effectiveGender(profile); }
/** Grammatical gender rule for Arabic output: the writer's own gender, neutral wording when it is unknown, never slash forms. */
export function genderRule(profile = {}, lang = 'en') {
  const g = writerGender(profile);
  if (lang !== 'ar') return g ? ` The candidate is ${g === 'f' ? 'a woman' : 'a man'}.` : ' The candidate\'s gender is unknown: do not assume it.';
  if (g === 'f') return ' The writer is a woman: use feminine first-person forms (خريجة، مستعدة، متحمسة، حاصلة على). Never merge both genders with a slash or brackets.';
  if (g === 'm') return ' The writer is a man: use masculine first-person forms (خريج، مستعد، متحمس، حاصل على). Never merge both genders with a slash or brackets.';
  return ' The writer\'s gender is unknown: write gender-neutral Arabic. Avoid first-person adjectives and participles that mark gender (مستعد، خريج، حاصل على); use verbs and nouns instead (تخرجتُ في، أحمل شهادة، يسعدني، لديّ خبرة في). Never default to the masculine and never merge both genders with a slash or brackets.';
}

export const TASKS = {
  answer: (profile, question, lang = 'en', job = {}) => ({
    system: `You help a job seeker in Saudi Arabia or the GCC answer application form questions. ${HONEST}${styleRule(lang)}${genderRule(profile, lang)}`,
    user: `Write a short first-person answer (max 90 words) in ${LANG_NAME[lang] || 'English'} to this application question${job.title ? ` for the role "${job.title}"${job.company ? ` at ${job.company}` : ''}` : ''}.\nQuestion: ${String(question).slice(0, 300)}\n\nCandidate profile:\n${profileBrief(profile)}`,
    lang, maxTokens: 260, temperature: 0.5,
  }),
  coverLetter: (profile, job = {}, lang = 'en') => ({
    system: `You write concise, honest cover letters for job seekers in Saudi Arabia and the GCC. ${HONEST}${styleRule(lang)}${genderRule(profile, lang)}`,
    user: `Write a ${LANG_NAME[lang] || 'English'} cover letter of 120 to 180 words${job.title ? ` for the role "${job.title}"` : ''}${job.company ? ` at "${job.company}"` : ''}${job.location ? ` in ${job.location}` : ''}. If the role or company is not given, do not name one.${profile.name ? ` Sign it with: ${profile.name}.` : ''}\n\nCandidate profile:\n${profileBrief(profile)}`,
    lang, maxTokens: 520, temperature: 0.6,
  }),
  summary: (profile, lang = 'en') => ({
    system: `You rewrite CV summaries. ${HONEST}${styleRule(lang)}${genderRule(profile, lang)}`,
    user: `Rewrite this candidate's CV summary as 2 or 3 plain sentences (max 60 words) in ${LANG_NAME[lang] || 'English'}.\n\n${profileBrief(profile)}`,
    lang, maxTokens: 200, temperature: 0.5,
  }),
  keywords: (profile, existing = []) => ({
    system: 'You help fresh graduates in Saudi Arabia and the GCC search for jobs. Reply ONLY with a JSON array of strings.',
    user: `Suggest 12 job-title search keywords for this candidate: 7 in English and 5 in Arabic, as used by employers in Saudi Arabia (entry-level friendly). Avoid: ${existing.slice(0, 30).join(', ') || 'none'}.\n\n${profileBrief(profile)}`,
    lang: 'en', maxTokens: 260, temperature: 0.5,
  }),
  translate: (text, to = 'en', profile = {}) => ({
    system: `You are a professional Arabic-English translator for job applications. Reply with the translation only. Keep the meaning; write it as a native writer would, not word for word. No em-dashes or en-dashes.${genderRule(profile, to)}`,
    user: `Translate into ${LANG_NAME[to] || 'English'}:\n\n${String(text).slice(0, 2500)}`,
    lang: to, maxTokens: 700, temperature: 0.2,
  }),
  interview: (profile, job = {}, lang = 'en', gaps = []) => ({
    system: `You are an interview coach for job seekers in Saudi Arabia and the GCC. Reply with 6 numbered questions, each followed by one line of advice. Plain text, no em-dashes.${styleRule(lang)}${genderRule(profile, lang)}`,
    user: `Role: "${job.title || ''}" at "${job.company || ''}". Write likely interview questions in ${LANG_NAME[lang] || 'English'}${gaps.length ? `, including ones about: ${gaps.slice(0, 5).join(', ')}` : ''}.\n\nCandidate profile:\n${profileBrief(profile)}${job.description ? `\n\nJob description:\n${String(job.description).slice(0, 1500)}` : ''}`,
    lang, maxTokens: 600, temperature: 0.5,
  }),
  tailor: (profile, job = {}, lang = 'en', gaps = []) => ({
    system: `You tailor CV summaries to a job, honestly. ${HONEST}${styleRule(lang)}${genderRule(profile, lang)}`,
    user: `Rewrite the candidate's summary (max 70 words, ${LANG_NAME[lang] || 'English'}) for the role "${job.title || ''}" at "${job.company || ''}". Use the job's wording where it is true for the candidate. Do not claim these missing skills: ${gaps.slice(0, 8).join(', ') || 'none'}.\n\n${profileBrief(profile)}${job.description ? `\n\nJob description:\n${String(job.description).slice(0, 1500)}` : ''}`,
    lang, maxTokens: 260, temperature: 0.4,
  }),
};

// Back-compat helpers (v1.0 API, one provider config).
export async function aiExpandKeywords(cfg, profile, existing = [], opts) {
  const t = TASKS.keywords(profile, existing);
  return chat(cfg, [{ role: 'system', content: t.system }, { role: 'user', content: t.user }], { temperature: t.temperature, maxTokens: t.maxTokens, ...opts });
}
export async function aiCoverLetter(cfg, profile, job, lang = 'en', opts) {
  const t = TASKS.coverLetter(profile, job, lang);
  return chat(cfg, [{ role: 'system', content: t.system }, { role: 'user', content: t.user }], { temperature: t.temperature, maxTokens: t.maxTokens, ...opts });
}
export async function aiTest(cfg, opts) {
  return chat(cfg, [{ role: 'user', content: 'Reply with the single word: OK' }], { maxTokens: 20, temperature: 0, ...opts });
}

/** Convert a v1.0 single-provider setting into the v1.1 provider list. */
export function migrateAiSettings(s = {}) {
  if (Array.isArray(s.aiProviders)) return s;
  const out = { ...s, aiChrome: s.aiChrome !== false, aiProviders: [] };
  const a = s.ai || {};
  if (a.apiKey) {
    const host = (() => { try { return new URL(a.baseUrl).host; } catch (_) { return ''; } })();
    const pre = PROVIDER_PRESETS.find((p) => p.baseUrl && host && p.baseUrl.includes(host));
    out.aiProviders.push({ id: pre ? pre.id : 'custom', enabled: !!a.enabled, apiKey: a.apiKey, model: a.model || '', baseUrl: pre ? '' : a.baseUrl });
  }
  return out;
}
