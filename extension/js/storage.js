// Wazifati AI – chrome.storage.local wrapper. All user data lives here, on the user's device (local-first, no server).
import { migrateAiSettings } from './ai.js';

export const DEFAULT_SETTINGS = {
  lang: '', // '' = follow browser language
  theme: 'system',
  dailyGoal: 5,
  reminderDays: 7,
  overwrite: false,
  ai: { enabled: false, baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' }, // v1.0 (migrated into aiProviders)
  aiChrome: true, // Chrome built-in AI (on-device) when available
  aiProviders: [], // [{id, enabled, apiKey, model, baseUrl}] tried in this order after Chrome AI
  aiKey: null, // { key, provider, model, baseUrl, label, checkedAt } – the one API key field (provider auto-detected)
  myWhatsapp: '',
  dailyNudge: true, // new-job alerts on/off
  alertEvery: 12, // hours between alert checks
  captureAnswers: 'ask', // 'ask' | 'auto' | 'off'
  telegramChannels: null, // null = the built-in channel list (js/local/telegram.js); or [{ id, hint }]
  localWarmup: true, // Tanqeeb / Naukrigulf / Bayt: may load the list once in an inactive tab to pass the site's check
};

export const KEYS = ['profile', 'keywords', 'locations', 'tracker', 'settings', 'customBoards', 'removedBoards', 'jobsCache', 'onboardingDone', 'templates', 'answers', 'seenJobIds', 'search', 'alerts', 'tourDone', 'sourceState', 'localCache'];

/** The job search the side panel and the alerts use. */
export const DEFAULT_SEARCH = { cityId: '', nearby: false, remote: true, remoteScope: 'any', days: 15, level: '', exclude: [],
  sources: { boards: true, linkedin: true, remoteApis: true, web: true, mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false } }; // Bayt is opt-in
/** The local sources (Makkah, Jeddah, Taif) and their defaults; added to older saved searches without touching the user's choices. */
export const LOCAL_SOURCE_DEFAULTS = { mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false };

/** Backup files we accept: Wazifati AI v2 and Fursa v1.x (same data model – Fursa is now part of Wazifati AI). */
export const BACKUP_APPS = ['wazifati', 'fursa'];
export const SCHEMA_VERSION = 4;

const area = () => (globalThis.chrome && chrome.storage && chrome.storage.local) || null;

export async function load(keys = KEYS) {
  const a = area();
  if (!a) return {};
  return a.get(keys);
}

export async function save(obj) {
  const a = area();
  if (!a) return;
  await a.set(obj);
}

export async function getSettings() {
  const { settings } = await load(['settings']);
  return migrateAiSettings({ ...DEFAULT_SETTINGS, ...(settings || {}), ai: { ...DEFAULT_SETTINGS.ai, ...((settings || {}).ai || {}) }, aiProviders: (settings || {}).aiProviders });
}

export async function clearAll() {
  const a = area();
  if (a) await a.clear();
}

/** Full backup (API key excluded unless includeSecrets). */
export async function exportAll({ includeSecrets = false } = {}) {
  const data = await load(KEYS);
  delete data.jobsCache;
  delete data.seenJobIds;
  delete data.sourceState; // per-site fetch state and cached local listings: rebuilt by the next search
  delete data.localCache;
  if (data.search) data.search = { ...data.search, seen: undefined };
  if (Array.isArray(data.alerts)) data.alerts = data.alerts.map((a) => ({ ...a, seen: [] }));
  if (data.settings && !includeSecrets) {
    data.settings = { ...data.settings, ai: { ...(data.settings.ai || {}), apiKey: '' }, aiKey: null, aiProviders: (data.settings.aiProviders || []).map((p) => ({ ...p, apiKey: '' })) };
  }
  return { app: 'wazifati', version: 2, exportedAt: new Date().toISOString(), data };
}

export async function importAll(backup) {
  if (!backup || !BACKUP_APPS.includes(backup.app) || typeof backup.data !== 'object' || !backup.data) throw new Error('Not a Wazifati AI (or Fursa) backup file');
  const clean = {};
  for (const k of KEYS) if (k in backup.data && !['jobsCache', 'seenJobIds', 'sourceState', 'localCache'].includes(k)) clean[k] = backup.data[k];
  await save({ ...clean, schemaVersion: 0 }); // re-run the migration on the restored data (Fursa v1.x backups included)
  await migrateStorage();
  return Object.keys(clean).length;
}

/**
 * One-time storage migration (runs on install/update and on every boot – it is idempotent).
 * Fursa v1.x stored the same keys (profile, tracker, answers, keywords, locations, settings…), so an in-place update keeps
 * everything; this persists the v1.0 → v1.1 AI-settings migration, fills defaults, drops unknown legacy fields and stamps
 * schemaVersion 2. Data restored from a Fursa backup file goes through importAll() and then through this migration too.
 */
// Cover letters the old CV import stored automatically (frozen in the gender known at parse time). Only the old
// template produced these exact phrases, so a match means the user never edited it: drop it and let the template be
// rendered when it is used.
const OLD_AUTO_COVER = /(درست .{1,80}، وأعمل بمهارات مثل .{1,120} تتوافق مع متطلبات الوظيفة\.)|(I studied .{1,80}, and I work with .{1,120}, which fits what the role asks for\.)/;

/** Small profile fixes that are safe to run on every boot: ISO timestamps, no frozen auto cover letter. */
export function normalizeProfile(p) {
  if (!p || typeof p !== 'object') return { profile: p, changed: false };
  const out = { ...p };
  let changed = false;
  if (out.cvParsedAt !== undefined && out.cvParsedAt !== '') {
    const d = new Date(typeof out.cvParsedAt === 'number' || /^\d+$/.test(String(out.cvParsedAt)) ? Number(out.cvParsedAt) : out.cvParsedAt);
    const iso = Number.isNaN(d.getTime()) ? '' : d.toISOString();
    if (iso !== out.cvParsedAt) { out.cvParsedAt = iso; changed = true; }
  }
  if (typeof out.coverLetter === 'string' && OLD_AUTO_COVER.test(out.coverLetter)) { out.coverLetter = ''; changed = true; }
  return { profile: out, changed };
}

export async function migrateStorage() {
  const a = area();
  if (!a) return { migrated: false };
  const cur = await a.get(['schemaVersion', 'settings', 'tracker', 'answers', 'profile', 'locations', 'search', 'alerts']);
  const np = normalizeProfile(cur.profile);
  if (np.changed) await a.set({ profile: np.profile });
  if ((cur.schemaVersion || 0) >= SCHEMA_VERSION) return { migrated: false };
  const patch = { schemaVersion: SCHEMA_VERSION };
  const hadData = !!(cur.profile || cur.tracker || cur.answers || cur.settings);
  if (cur.settings) {
    const s = migrateAiSettings({ ...DEFAULT_SETTINGS, ...cur.settings, ai: { ...DEFAULT_SETTINGS.ai, ...(cur.settings.ai || {}) }, aiProviders: cur.settings.aiProviders });
    patch.settings = s;
  }
  if (Array.isArray(cur.tracker)) patch.tracker = cur.tracker.filter((j) => j && typeof j === 'object' && j.id);
  if (Array.isArray(cur.answers)) patch.answers = cur.answers.filter((x) => x && typeof x === 'object' && x.q);
  if (cur.locations && !Array.isArray(cur.locations)) patch.locations = ['saudi', 'remote'];
  // v2.x → v2.2: one city instead of a location list (legacy ids "mecca"/"medina" → "makkah"/"madinah").
  if (!cur.search) {
    const legacy = { mecca: 'makkah', medina: 'madinah' };
    const first = (Array.isArray(cur.locations) ? cur.locations : []).find((id) => !['saudi', 'remote', 'uae', 'qatar', 'kuwait_country', 'bahrain', 'oman'].includes(id));
    patch.search = { ...DEFAULT_SEARCH, cityId: legacy[first] || first || '' };
  }
  // v2.2 → v2.2.1: the local sources join the saved search (and saved alerts) without overwriting the user's choices
  const withLocal = (x) => (x && typeof x === 'object' ? { ...x, sources: { ...DEFAULT_SEARCH.sources, ...LOCAL_SOURCE_DEFAULTS, ...(x.sources || {}) } } : x);
  if (cur.search && typeof cur.search === 'object') patch.search = withLocal(cur.search);
  if (Array.isArray(cur.alerts)) patch.alerts = cur.alerts.map(withLocal);
  if (patch.settings) delete patch.settings.simpleMode;
  if (hadData && (cur.schemaVersion || 0) < 2) patch.migratedFrom = { from: '1.x', at: new Date().toISOString() };
  await a.set(patch);
  return { migrated: hadData };
}
