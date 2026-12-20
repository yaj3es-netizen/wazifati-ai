// Wazifati – inject the autofill script into a tab on demand (side panel button, keyboard shortcut, or a tab the user put in
// "Auto-fill each step" mode). Never submits, never clicks Next.
import { isBlockedUrl } from './urls.js';
import { defaultCoverLetter } from './outreach.js';

export const ATS_ORIGINS = ['https://*.greenhouse.io/*', 'https://jobs.lever.co/*', 'https://*.myworkdayjobs.com/*', 'https://*.smartrecruiters.com/*'];
export const FORM_ORIGINS = ['https://docs.google.com/forms/*', 'https://forms.office.com/*', 'https://forms.microsoft.com/*', 'https://forms.cloud.microsoft/*'];
const FILES = ['content/textmatch.js', 'content/autofill.js'];

/** The page the user is looking at. Skips Wazifati's own pages (the panel can also be open as a tab or window). */
export async function getActiveTab() {
  const own = chrome.runtime.getURL('');
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab && !(tab.url || '').startsWith(own)) return tab;
  const tabs = await chrome.tabs.query({ active: true, windowType: 'normal' });
  return tabs.find((x) => !(x.url || '').startsWith(own)) || null;
}

/** Profile as sent to the page (adds a default cover letter if none). */
export function profileForFill(profile, lang) {
  const p = { ...(profile || {}) };
  if (!p.coverLetter) p.coverLetter = defaultCoverLetter(p, lang);
  return p;
}

function usable(tab) {
  if (!tab || !tab.id) return 'no-tab';
  if (tab.url && isBlockedUrl(tab.url) && /^https?:/.test(tab.url)) return 'blocked';
  if (tab.url && !/^https?:/.test(tab.url) && !/^file:/.test(tab.url)) return 'no-tab';
  return '';
}

/** Inject the scripts into every frame we may access; returns the executeScript target or throws. */
async function inject(tabId) {
  const target = { tabId, allFrames: true };
  try {
    await chrome.scripting.executeScript({ target, files: FILES });
  } catch (e) {
    await chrome.scripting.executeScript({ target: { tabId }, files: FILES });
    target.allFrames = false;
  }
  return target;
}

/**
 * Fill the given tab. Returns {ok, filled, blocked, noAccess, platform, answersUsed, error}.
 * opts: {lang, overwrite, toast, toastNone, toastBlocked, answers, capture, watch, toastStep}
 */
export async function fillTab(tab, profile, { lang = 'en', overwrite = false, toast, toastNone, toastBlocked, answers = [], capture = 'off', watch = false, toastStep } = {}) {
  const bad = usable(tab);
  if (bad === 'no-tab') return { ok: false, error: 'no-tab' };
  if (bad === 'blocked') return { ok: false, blocked: true };
  let target;
  try { target = await inject(tab.id); } catch (e2) { return { ok: false, noAccess: true, error: e2.message }; }
  const p = profileForFill(profile, lang);
  let results = [];
  try {
    // Fill every accessible frame silently, then show ONE summary toast in the top frame (forms often live in iframes).
    results = await chrome.scripting.executeScript({
      target,
      func: async (prof, opts) => {
        if (!globalThis.__wazifatiAutofill) return null;
        const r = await globalThis.__wazifatiAutofill(prof, opts);
        if (opts.watch && globalThis.__wazifatiWatch) globalThis.__wazifatiWatch(prof, opts);
        return r;
      },
      args: [p, { lang, overwrite, silent: true, answers, capture, watch, toastStep, descendFrames: !target.allFrames }],
    });
  } catch (e) {
    return { ok: false, noAccess: true, error: e.message };
  }
  const rs = results.map((r) => r.result).filter(Boolean);
  const blocked = rs.some((r) => r.blocked);
  const filled = rs.reduce((a, r) => a + (r.filled || 0), 0);
  const answersUsed = rs.flatMap((r) => r.answersUsed || []);
  const platform = (rs.find((r) => r.filled) || rs[0] || {}).platform || 'generic';
  const msg = blocked ? toastBlocked : filled ? (toast || '{n} fields filled – please review and submit.').replace('{n}', String(filled)) : toastNone;
  if (msg) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (m, l) => globalThis.__wazifatiToast && globalThis.__wazifatiToast(m, l), args: [msg, lang] });
    } catch (_) { /* toast is best-effort */ }
  }
  if (blocked) return { ok: false, blocked: true };
  return { ok: true, filled, platform, answersUsed, frames: rs.length };
}

/** Stop the step watcher in a tab (best effort; the tab may be gone). */
export async function unwatchTab(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => globalThis.__wazifatiUnwatch && globalThis.__wazifatiUnwatch() });
    return true;
  } catch (_) { return false; }
}

/** Unfilled open-ended questions in the tab: [{frameId, id, q}] */
export async function openQuestions(tab, limit = 5) {
  const bad = usable(tab);
  if (bad) return { ok: false, blocked: bad === 'blocked', error: bad };
  let target;
  try { target = await inject(tab.id); } catch (e) { return { ok: false, noAccess: true, error: e.message }; }
  try {
    const res = await chrome.scripting.executeScript({ target, func: (n) => (globalThis.__wazifatiOpenQuestions ? globalThis.__wazifatiOpenQuestions(n) : []), args: [limit] });
    const qs = res.flatMap((r) => (r.result || []).map((x) => ({ ...x, frameId: r.frameId })));
    return { ok: true, questions: qs.slice(0, limit) };
  } catch (e) { return { ok: false, noAccess: true, error: e.message }; }
}

/** Put an AI draft (highlighted amber, for review) into one question field. */
export async function putDraft(tabId, frameId, id, text, lang = 'en') {
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId || 0] }, func: (i, t, l) => globalThis.__wazifatiPutDraft && globalThis.__wazifatiPutDraft(i, t, l), args: [id, text, lang] });
    return !!(r && r.result);
  } catch (_) { return false; }
}

export function originOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? `${u.origin}/*` : null; } catch (_) { return null; }
}
