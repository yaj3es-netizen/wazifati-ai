// Wazifati AI – chrome.storage.local wrapper. All user data lives here, on the user's device.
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
  myWhatsapp: '',
  simpleMode: true,
  dailyNudge: true,
  captureAnswers: 'ask', // 'ask' | 'auto' | 'off'
};

export const KEYS = ['profile', 'keywords', 'locations', 'tracker', 'settings', 'customBoards', 'removedBoards', 'jobsCache', 'onboardingDone', 'templates', 'answers', 'seenJobIds'];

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
  if (data.settings && !includeSecrets) {
    data.settings = { ...data.settings, ai: { ...(data.settings.ai || {}), apiKey: '' }, aiProviders: (data.settings.aiProviders || []).map((p) => ({ ...p, apiKey: '' })) };
  }
  return { app: 'wazifati', version: 1, exportedAt: new Date().toISOString(), data };
}

export async function importAll(backup) {
  // Fursa (the open-source predecessor) backups use the same data layout and are accepted too.
  if (!backup || !['wazifati', 'fursa'].includes(backup.app) || typeof backup.data !== 'object') throw new Error('Not a Wazifati AI backup file');
  const clean = {};
  for (const k of KEYS) if (k in backup.data && k !== 'jobsCache' && k !== 'seenJobIds') clean[k] = backup.data[k];
  await save(clean);
  return Object.keys(clean).length;
}
