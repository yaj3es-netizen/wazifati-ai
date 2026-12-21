// Wazifati AI – service worker: side panel, keyboard autofill, "fill each step", answer capture, follow-up reminders,
// new-job alerts for saved searches, "Save job to Wazifati" from any page, and sending through WhatsApp Web / Gmail
// after the user confirmed each message in the side panel.
import { fillTab, unwatchTab } from './js/fill.js';
import { t, detectLang, setGender } from './js/i18n.js';
import { effectiveGender } from './js/gender.js';
import { getSettings, load, save, migrateStorage } from './js/storage.js';
import { dueFollowUps, addJob, jobTitle } from './js/tracker.js';
import { upsertAnswer, markUsed } from './js/answers.js';
import { runSearch } from './js/search.js';
import { extractJobFromPage } from './js/insights.js';
import { cityById, displayLocation } from './js/places.js';
import { waStatus, waSend, waShowLink, gmailStatus, gmailSend, runDorks, waitComplete } from './js/send.js';
import { scrapeGoogleResults, googleUrl } from './js/sources.js';
import { scrapeTanqeebInPage, scrapeBaytInPage, scrapeNaukrigulfInPage } from './js/local/local.js';

const CHECK_ALARM = 'wazifati-followup-check';
const ALERT_ALARM = 'wazifati-alerts';
const LEGACY_NUDGE = 'wazifati-daily-nudge';
const SEEN_CAP = 2000;
/** A chrome.* call whose failure must not become an "Uncaught (in promise)" error in the service worker. */
const quiet = (p) => (p && typeof p.catch === 'function' ? p.catch(() => {}) : p);
const noLastError = () => void chrome.runtime.lastError;
/** An async event listener whose failure is logged once instead of surfacing as an unhandled rejection. */
const safe = (fn) => (...a) => { Promise.resolve().then(() => fn(...a)).catch((e) => console.warn('[Wazifati]', e && e.message)); };

/** The UI language; also sets the gender Arabic notifications and toasts are written for (neutral when unknown). */
async function lang() {
  const s = await getSettings();
  try { const { profile } = await load(['profile']); setGender(effectiveGender(profile || {})); } catch (_) { setGender(''); }
  return s.lang || detectLang(self.navigator?.language);
}

async function ensureAlarms() {
  const s = await getSettings();
  const every = Math.max(1, Number(s.alertEvery) || 12) * 60;
  const a = await chrome.alarms.get(ALERT_ALARM);
  if (!a || a.periodInMinutes !== every) await quiet(chrome.alarms.create(ALERT_ALARM, { periodInMinutes: every, delayInMinutes: a ? every : 30 }));
  if (!(await chrome.alarms.get(CHECK_ALARM))) await quiet(chrome.alarms.create(CHECK_ALARM, { periodInMinutes: 60, delayInMinutes: 1 }));
  chrome.alarms.clear(LEGACY_NUDGE).catch(() => {});
}

/** Chrome drops alarms on update; legacy Fursa alarms are removed and per-job follow-ups re-created. */
async function migrateAlarms() {
  const all = await chrome.alarms.getAll();
  for (const a of all.filter((x) => x.name.startsWith('fursa-'))) await chrome.alarms.clear(a.name);
  const { tracker = [] } = await load(['tracker']);
  let n = 0;
  for (const j of tracker) {
    const when = j.followUpAt ? new Date(j.followUpAt).getTime() : 0;
    if (when > Date.now() && !j.notifiedAt && !j.followUpDone) { await quiet(chrome.alarms.create(`wazifati-follow-${j.id}`, { when })); n++; }
  }
  return n;
}

function setupMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'wazifati-save-page', title: chrome.i18n.getMessage('ctxSave') || 'Save job to Wazifati AI', contexts: ['page', 'frame', 'selection'] }, noLastError);
    chrome.contextMenus.create({ id: 'wazifati-save-link', title: chrome.i18n.getMessage('ctxSaveLink') || 'Save linked job to Wazifati AI', contexts: ['link'] }, noLastError);
  });
}

chrome.runtime.onInstalled.addListener(safe(async (details) => {
  try { await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }); } catch (_) { /* older Chrome */ }
  try { await migrateStorage(); await migrateAlarms(); } catch (e) { console.warn('[Wazifati] migration failed', e && e.message); }
  setupMenus();
  await ensureAlarms().catch(() => {});
  if (details.reason === 'install') await quiet(chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') }));
}));
chrome.runtime.onStartup.addListener(() => { quiet(ensureAlarms()); setupMenus(); });

// ---------------- Filling ----------------
async function autoStepTabs() {
  try { return (await chrome.storage.session.get('autoStepTabs')).autoStepTabs || {}; } catch (_) { return {}; }
}
async function setAutoStep(tabId, on) {
  const m = await autoStepTabs();
  if (on) m[tabId] = Date.now(); else delete m[tabId];
  await chrome.storage.session.set({ autoStepTabs: m });
}

async function fillOpts(extra = {}) {
  const l = await lang();
  const s = await getSettings();
  const { profile, answers = [] } = await load(['profile', 'answers']);
  return {
    profile: profile || {},
    opts: { lang: l, overwrite: s.overwrite, answers, capture: s.captureAnswers || 'ask', toast: t('toastFilled', {}, l), toastNone: t('fillNone', {}, l), toastBlocked: t('fillBlocked', {}, l), toastStep: t('toastStep', {}, l), ...extra },
  };
}

async function noteAnswersUsed(ids) {
  if (!ids || !ids.length) return;
  const { answers = [] } = await load(['answers']);
  await save({ answers: markUsed(answers, ids) });
}

async function fillAndReport(tab, extra) {
  const { profile, opts } = await fillOpts(extra);
  const res = await fillTab(tab, profile, opts);
  if (res.ok) quiet(noteAnswersUsed(res.answersUsed));
  return res;
}

// Keyboard shortcut: fills the current tab. Never submits.
chrome.commands.onCommand.addListener(safe(async (command, tab) => {
  if (command !== 'fill-form') return;
  const target = tab && tab.id ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []))[0];
  if (!target) return;
  const steps = !!(await autoStepTabs())[target.id];
  const res = await fillAndReport(target, { watch: steps }).catch((e) => ({ ok: false, error: e && e.message }));
  chrome.runtime.sendMessage({ type: 'fill-result', result: res }).catch(() => {});
}));

chrome.tabs.onUpdated.addListener(safe(async (tabId, info, tab) => {
  if (info.status !== 'complete') return;
  const m = await autoStepTabs();
  if (!m[tabId]) return;
  const res = await fillAndReport(tab, { watch: true, toast: t('toastStep', {}, await lang()), toastNone: '' }).catch((e) => ({ ok: false, error: e && e.message }));
  chrome.runtime.sendMessage({ type: 'step-result', tabId, result: res }).catch(() => {});
}));
chrome.tabs.onRemoved.addListener((tabId) => { setAutoStep(tabId, false).catch(() => {}); });

// ---------------- Follow-ups ----------------
async function checkFollowUps() {
  const { tracker = [] } = await load(['tracker']);
  const due = dueFollowUps(tracker).filter((j) => !j.notifiedAt);
  if (!due.length) return;
  const l = await lang();
  for (const j of due.slice(0, 3)) {
    quiet(chrome.notifications.create(`wazifati-follow-${j.id}`, {
      type: 'basic', iconUrl: 'icons/icon128.png', priority: 1,
      title: t('notifTitle', {}, l), message: t('notifBody', { role: jobTitle(j, l), company: j.company || '' }, l).replace(/\s+\.$/, '.'),
    }));
  }
  const ids = new Set(due.map((j) => j.id));
  const now = new Date().toISOString();
  await save({ tracker: tracker.map((j) => (ids.has(j.id) ? { ...j, notifiedAt: now } : j)) });
}

// ---------------- New-job alerts (saved searches) ----------------
async function boardsList() {
  const [starter, data] = await Promise.all([fetch(chrome.runtime.getURL('data/boards.json')).then((r) => r.json()), load(['customBoards', 'removedBoards'])]);
  const removed = new Set(data.removedBoards || []);
  return [...starter.boards.filter((b) => !removed.has(`${b.provider}:${b.token}`)), ...(data.customBoards || [])];
}

/** Check every saved search; notify about jobs not seen before. Returns { checked, fresh }. */
async function runAlerts({ force = false } = {}) {
  const s = await getSettings();
  const data = await load(['alerts', 'search', 'keywords', 'profile', 'onboardingDone', 'alertNew']);
  if (!force && (s.dailyNudge === false || !data.onboardingDone)) return { skipped: 'off', checked: 0, fresh: 0 };
  const keywords = (data.keywords || []).filter((k) => k.on);
  if (!keywords.length) return { skipped: 'no-keywords', checked: 0, fresh: 0 };
  let alerts = Array.isArray(data.alerts) ? data.alerts : [];
  if (!alerts.length && data.search?.cityId) alerts = [{ id: 'main', implicit: true, ...data.search, seen: data.search.seen || [] }];
  if (!alerts.length) return { skipped: 'no-search', checked: 0, fresh: 0 };
  const boards = await boardsList();
  const l = await lang();
  let total = 0;
  const newIds = new Set(data.alertNew || []);
  for (const a of alerts) {
    // alerts use the saved sources but never the web-search window, and never open a tab (localWarmup: null)
    const r = await runSearch({ localWarmup: null, telegramChannels: s.telegramChannels || null, boards, cityId: a.cityId, nearby: !!a.nearby, remote: a.remote !== false, remoteScope: a.remoteScope || 'any', days: Math.min(Number(a.days) || 15, 15), keywords, skills: data.profile?.skills || [], exclude: a.exclude || [], level: a.level || 'any', sources: { ...(a.sources || {}), web: false } });
    const seen = new Set(a.seen || []);
    const fresh = r.ranked.filter((j) => !seen.has(j.id || j.url));
    a.seen = [...new Set([...r.ranked.map((j) => j.id || j.url), ...(a.seen || [])])].slice(0, SEEN_CAP);
    a.lastRunAt = new Date().toISOString();
    a.lastCount = r.ranked.length;
    if (fresh.length && (a.seen.length > fresh.length || force)) {
      total += fresh.length;
      fresh.forEach((j) => newIds.add(j.id || j.url));
      const where = a.cityId ? cityById(a.cityId)?.[l === 'ar' ? 'ar' : 'en'] || '' : t('remoteWord', {}, l);
      quiet(chrome.notifications.create(`wazifati-alert-${a.id}`, {
        type: 'basic', iconUrl: 'icons/icon128.png', priority: 1,
        title: t('alertNotifTitle', { n: fresh.length, place: where }, l),
        message: fresh.slice(0, 3).map((j) => `${j.title}${j.company ? `, ${j.company}` : ''} · ${displayLocation(j.location, l)}`).join('\n'),
      }));
    }
  }
  if (alerts.length === 1 && alerts[0].implicit) await save({ search: { ...data.search, seen: alerts[0].seen } });
  else await save({ alerts });
  await save({ alertNew: [...newIds].slice(0, 300), lastAlertRun: { at: new Date().toISOString(), fresh: total } });
  return { checked: alerts.length, fresh: total };
}

// ---------------- Local sources: one inactive-tab warm-up (Tanqeeb, Naukrigulf, Bayt) ----------------
// A cookie-carrying fetch that still gets the site's bot check asks for this once per source per search. It never creates
// a window and never takes focus: an inactive, muted tab at the end of the user's last-focused normal window loads the
// list, the site's own script sets its cookie, the in-page scrape returns the jobs, and the tab is always closed.
const SCRAPERS = { tanqeeb: scrapeTanqeebInPage, bayt: scrapeBaytInPage, naukrigulf: scrapeNaukrigulfInPage };
const WARM_MIN_GAP = 30 * 60e3; // at most one warm-up per source per 30 min
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const WARM_HOSTS = /^https:\/\/(?:saudi\.tanqeeb\.com|www\.bayt\.com|www\.naukrigulf\.com)\//;

async function warmupTab(url, kind) {
  if (!WARM_HOSTS.test(String(url || '')) || !(kind in SCRAPERS)) return { ok: false, skipped: 'not-allowed' };
  const { sourceState = {} } = await chrome.storage.local.get('sourceState');
  const st = sourceState[kind] || {};
  if (Date.now() - (st.warmedAt || 0) < WARM_MIN_GAP) return { ok: false, skipped: 'recent' };
  const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  if (!win || win.id === undefined) return { ok: false, skipped: 'no-window' }; // never create a window just for this
  const tab = await chrome.tabs.create({ windowId: win.id, url, active: false, index: 9999, pinned: false });
  let res = null; let errorPage = false;
  try {
    await chrome.tabs.update(tab.id, { muted: true, autoDiscardable: false }).catch(() => {});
    await waitComplete(tab.id, 20000);
    // the WAF script solves itself and reloads; give it up to 8 s to land on the real list. Naukrigulf draws its cards
    // with its own script after a search call, so it gets up to 16 s and stops as soon as the page says it is done.
    const polls = kind === 'naukrigulf' ? 16 : 8;
    for (let i = 0; i < polls; i++) {
      await pause(1000);
      if (!SCRAPERS[kind]) continue;
      try { [{ result: res }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: SCRAPERS[kind] }); } catch (_) { res = null; errorPage = true; continue; }
      errorPage = false;
      if (res && !res.challenge && ((res.items && res.items.length) || res.done)) break;
    }
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); } // always closed, also on errors
  const fresh = (await chrome.storage.local.get('sourceState')).sourceState || {};
  fresh[kind] = { ...(fresh[kind] || {}), warmedAt: Date.now(), lastStatus: res && res.items && res.items.length ? 'dom' : res && res.challenge ? 'challenge' : errorPage ? 'no-page' : 'warmed' };
  await chrome.storage.local.set({ sourceState: fresh });
  return { ok: true, items: (res && !res.challenge && res.items) || [], challenge: !!(res && res.challenge) };
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_ALARM || alarm.name.startsWith('wazifati-follow-')) checkFollowUps().catch((e) => console.warn('[Wazifati] follow-ups failed', e && e.message));
  else if (alarm.name === ALERT_ALARM) runAlerts().catch((e) => console.warn('[Wazifati] alerts failed', e && e.message));
});

async function openPanel(view) {
  try {
    const [w] = await chrome.windows.getAll({ windowTypes: ['normal'] });
    if (w) { await chrome.sidePanel.open({ windowId: w.id }); return; }
  } catch (_) { /* not from a user gesture: fall back to a tab */ }
  await quiet(chrome.tabs.create({ url: chrome.runtime.getURL(`sidepanel.html${view ? `?view=${view}` : ''}`) }));
}

chrome.notifications.onClicked.addListener(safe(async (id) => {
  quiet(chrome.notifications.clear(id));
  if (id.startsWith('wazifati-alert-') || id === 'wazifati-nudge') { openPanel('jobs'); return; }
  if (id.startsWith('wazifati-saved-')) { openPanel('tracker'); return; }
  if (!id.startsWith('wazifati-follow-')) return;
  const jobId = id.replace('wazifati-follow-', '');
  const { tracker = [] } = await load(['tracker']);
  const job = tracker.find((j) => j.id === jobId);
  if (job && /^https?:\/\//i.test(job.url || '')) await quiet(chrome.tabs.create({ url: job.url }));
}));

// ---------------- Save job from any page ----------------
async function saveFromTab(tab, linkUrl) {
  const l = await lang();
  let job = null;
  if (linkUrl) job = { title: '', url: linkUrl, source: 'page' };
  else {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJobFromPage });
      job = r && r.result;
    } catch (_) { job = null; }
    if (!job) job = { title: (tab.title || '').split(/\s[|–-]\s/)[0], url: tab.url, source: 'page' };
  }
  if (!job.title) job.title = linkUrl ? new URL(linkUrl).pathname.split('/').filter(Boolean).pop()?.replace(/[-_]/g, ' ') || linkUrl : tab.title || '';
  const { tracker = [] } = await load(['tracker']);
  const r = addJob(tracker, { ...job, source: 'page' });
  if (r.added) await save({ tracker: r.list });
  quiet(chrome.notifications.create(`wazifati-saved-${Date.now()}`, { type: 'basic', iconUrl: 'icons/icon128.png', title: r.added ? t('savedNotif', {}, l) : t('trDuplicate', {}, l), message: [job.title, job.company].filter(Boolean).join(', ') || job.url }));
  return { ok: true, added: r.added, job };
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'wazifati-save-page' && tab) saveFromTab(tab).catch(() => {});
  if (info.menuItemId === 'wazifati-save-link' && info.linkUrl) saveFromTab(tab, info.linkUrl).catch(() => {});
});

// ---------------- Messages ----------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object' || sender.id !== chrome.runtime.id) return false;
  const reply = (p) => { p.then(sendResponse).catch((e) => sendResponse({ ok: false, error: e && e.message })); return true; };
  switch (msg.type) {
    case 'schedule-followup': {
      const when = new Date(msg.when).getTime();
      if (msg.id && when > Date.now()) quiet(chrome.alarms.create(`wazifati-follow-${msg.id}`, { when }));
      sendResponse({ ok: true });
      return false;
    }
    case 'check-followups': return reply(checkFollowUps().then(() => ({ ok: true })));
    case 'wazifati-save-answer':
      return reply(load(['answers']).then(async ({ answers = [] }) => {
        const r = upsertAnswer(answers, { q: msg.q, a: msg.a, source: 'captured' });
        if (r.item) await save({ answers: r.list });
        return { ok: !!r.item };
      }));
    case 'wazifati-step-filled':
      chrome.runtime.sendMessage({ type: 'step-result', tabId: sender.tab?.id, result: { ok: true, filled: msg.filled } }).catch(() => {});
      return reply(noteAnswersUsed(msg.answersUsed).then(() => ({ ok: true })));
    case 'autostep-set':
      return reply((async () => {
        await setAutoStep(msg.tabId, !!msg.on);
        if (!msg.on) { await unwatchTab(msg.tabId); return { ok: true, on: false }; }
        const tab = await chrome.tabs.get(msg.tabId).catch(() => ({ id: msg.tabId }));
        const res = await fillAndReport(tab, { watch: true });
        if (!res.ok) await setAutoStep(msg.tabId, false);
        return { ...res, on: !!res.ok };
      })());
    case 'autostep-get': return reply(autoStepTabs().then((m) => ({ on: !!m[msg.tabId] })));
    case 'run-alerts':
    case 'run-nudge': return reply(runAlerts({ force: !!msg.force }).then((r) => ({ ok: true, ...r, count: r.fresh })));
    case 'alarms-refresh': return reply(ensureAlarms().then(() => ({ ok: true })));
    case 'save-tab': return reply(chrome.tabs.get(msg.tabId).then((tab) => saveFromTab(tab)));
    case 'wa-status': return reply(waStatus({ open: !!msg.open }));
    case 'wa-link': return reply(waShowLink());
    case 'wa-send': return reply(waSend({ phone: msg.phone, text: msg.text }));
    case 'gmail-status': return reply(gmailStatus());
    case 'gmail-send':
      return reply((async () => {
        let attachment = null;
        if (msg.attach) { const { cvFile } = await load(['cvFile']); if (cvFile && cvFile.base64) attachment = cvFile; }
        const r = await gmailSend({ to: msg.to, subject: msg.subject, body: msg.body, attachment });
        return { ...r, attached: !!attachment };
      })());
    case 'local-warmup': return reply(warmupTab(msg.url, msg.kind));
    case 'web-search': return reply(runDorks(msg.queries || [], scrapeGoogleResults, { urlFor: googleUrl, gapMs: Number.isFinite(msg.gapMs) ? msg.gapMs : 1500 }).then((runs) => ({ ok: true, runs })));
    default: return false;
  }
});
