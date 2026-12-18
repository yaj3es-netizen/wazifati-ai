// Wazifati AI – service worker: side panel behaviour, keyboard shortcut autofill, "auto-fill each step" tabs, answer-bank capture,
// follow-up reminders and the optional daily "new jobs" nudge.
import { fillTab, unwatchTab } from './js/fill.js';
import { t, detectLang } from './js/i18n.js';
import { getSettings, load, save, migrateStorage } from './js/storage.js';
import { dueFollowUps } from './js/tracker.js';
import { upsertAnswer, markUsed } from './js/answers.js';
import { NUDGE_ALARM, minutesUntil, computeNudge } from './js/nudge.js';

const CHECK_ALARM = 'wazifati-followup-check';

async function lang() {
  const s = await getSettings();
  return s.lang || detectLang(self.navigator?.language);
}

function ensureAlarms() {
  chrome.alarms.get(CHECK_ALARM, (a) => { if (!a) chrome.alarms.create(CHECK_ALARM, { periodInMinutes: 60, delayInMinutes: 1 }); });
  chrome.alarms.get(NUDGE_ALARM, (a) => { if (!a) chrome.alarms.create(NUDGE_ALARM, { periodInMinutes: 24 * 60, delayInMinutes: minutesUntil(10) }); });
}

/**
 * Chrome drops an extension's alarms when it is updated, and Fursa v1.x used "fursa-*" names: clear any legacy alarm and
 * re-create every pending per-job follow-up from the tracker under the new names (idempotent – same name replaces).
 */
async function migrateAlarms() {
  const all = await chrome.alarms.getAll();
  for (const a of all.filter((x) => x.name.startsWith('fursa-'))) await chrome.alarms.clear(a.name);
  const { tracker = [] } = await load(['tracker']);
  let n = 0;
  for (const j of tracker) {
    const when = j.followUpAt ? new Date(j.followUpAt).getTime() : 0;
    if (when > Date.now() && !j.notifiedAt && !j.followUpDone) { chrome.alarms.create(`wazifati-follow-${j.id}`, { when }); n++; }
  }
  return n;
}

chrome.runtime.onInstalled.addListener(async (details) => {
  try { await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }); } catch (_) { /* older Chrome */ }
  try { await migrateStorage(); await migrateAlarms(); } catch (e) { console.warn('[Wazifati] migration failed', e && e.message); }
  chrome.alarms.create(CHECK_ALARM, { periodInMinutes: 60, delayInMinutes: 1 });
  ensureAlarms();
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
});

chrome.runtime.onStartup.addListener(ensureAlarms);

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
  if (res.ok) noteAnswersUsed(res.answersUsed);
  return res;
}

// Keyboard shortcut (Alt+Shift+F): grants activeTab for the current tab, then fills it. Never submits.
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'fill-form') return;
  const l = await lang();
  const target = tab && tab.id ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  const steps = target ? !!(await autoStepTabs())[target.id] : false;
  const res = await fillAndReport(target, { watch: steps });
  if (!res.ok && (res.noAccess || res.error)) {
    chrome.notifications.create(`wazifati-fill-${Date.now()}`, { type: 'basic', iconUrl: 'icons/icon128.png', title: 'Wazifati AI', message: res.error === 'no-tab' ? t('fillNoTab', {}, l) : t('fillNoAccess', {}, l) });
  }
  chrome.runtime.sendMessage({ type: 'fill-result', result: res }).catch(() => {});
});

// "Auto-fill each step": when a tab in step mode loads a new page (e.g. Google Forms "Next" reloads), fill the new fields.
// Single-page forms are handled inside the page by the watcher. Only that tab; stops when the tab closes or the user turns it off.
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete') return;
  const m = await autoStepTabs();
  if (!m[tabId]) return;
  const res = await fillAndReport(tab, { watch: true, toast: t('toastStep', {}, await lang()), toastNone: '' });
  chrome.runtime.sendMessage({ type: 'step-result', tabId, result: res }).catch(() => {});
});
chrome.tabs.onRemoved.addListener((tabId) => { setAutoStep(tabId, false).catch(() => {}); });

// ---------------- Follow-ups ----------------
async function checkFollowUps() {
  const { tracker = [] } = await load(['tracker']);
  const due = dueFollowUps(tracker).filter((j) => !j.notifiedAt);
  if (!due.length) return;
  const l = await lang();
  for (const j of due.slice(0, 3)) {
    chrome.notifications.create(`wazifati-follow-${j.id}`, {
      type: 'basic', iconUrl: 'icons/icon128.png', priority: 1,
      title: t('notifTitle', {}, l), message: t('notifBody', { role: j.title, company: j.company || '' }, l),
    });
  }
  const ids = new Set(due.map((j) => j.id));
  const now = new Date().toISOString();
  await save({ tracker: tracker.map((j) => (ids.has(j.id) ? { ...j, notifiedAt: now } : j)) });
}

// ---------------- Daily nudge ("3 new jobs match you") ----------------
async function runNudge({ force = false } = {}) {
  const s = await getSettings();
  const data = await load(['keywords', 'locations', 'profile', 'customBoards', 'removedBoards', 'seenJobIds', 'onboardingDone']);
  if (!force && (!s.dailyNudge || !data.onboardingDone)) return { skipped: 'off' };
  const [dict, starter] = await Promise.all([
    fetch(chrome.runtime.getURL('data/keywords.json')).then((r) => r.json()),
    fetch(chrome.runtime.getURL('data/boards.json')).then((r) => r.json()),
  ]);
  const removed = new Set(data.removedBoards || []);
  const boards = [...starter.boards.filter((b) => !removed.has(`${b.provider}:${b.token}`)), ...(data.customBoards || [])];
  const allLocs = [...dict.locations, ...(s.customLocations || [])];
  const locations = (data.locations || ['saudi', 'remote']).map((id) => allLocs.find((l) => l.id === id)).filter(Boolean);
  const r = await computeNudge({ boards, keywords: data.keywords || [], skills: data.profile?.skills || [], locations, seen: data.seenJobIds || [] });
  await save({ seenJobIds: r.seen || data.seenJobIds || [], lastNudge: { at: new Date().toISOString(), count: r.count, skipped: r.skipped || '' } });
  if (r.count > 0) {
    const l = await lang();
    chrome.notifications.create('wazifati-nudge', {
      type: 'basic', iconUrl: 'icons/icon128.png', priority: 1,
      title: t('nudgeTitle', { n: r.count }, l), message: r.top.map((j) => `• ${j.title}${j.company ? ' – ' + j.company : ''}`).join('\n') || t('nudgeBody', {}, l),
    });
  }
  return r;
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_ALARM || alarm.name.startsWith('wazifati-follow-')) checkFollowUps();
  else if (alarm.name === NUDGE_ALARM) runNudge().catch((e) => console.warn('[Wazifati] nudge failed', e && e.message));
});

chrome.notifications.onClicked.addListener(async (id) => {
  if (id === 'wazifati-nudge') {
    chrome.notifications.clear(id);
    try {
      const [w] = await chrome.windows.getAll({ windowTypes: ['normal'] });
      if (w) { await chrome.sidePanel.open({ windowId: w.id }); return; }
    } catch (_) { /* fall back to a tab */ }
    chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html?view=jobs') });
    return;
  }
  if (!id.startsWith('wazifati-follow-')) return;
  const jobId = id.replace('wazifati-follow-', '');
  const { tracker = [] } = await load(['tracker']);
  const job = tracker.find((j) => j.id === jobId);
  if (job && job.url) chrome.tabs.create({ url: job.url });
  chrome.notifications.clear(id);
});

// ---------------- Messages ----------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object' || sender.id !== chrome.runtime.id) return false;
  if (msg.type === 'schedule-followup' && msg.id && msg.when) {
    const when = new Date(msg.when).getTime();
    if (when > Date.now()) chrome.alarms.create(`wazifati-follow-${msg.id}`, { when });
    sendResponse({ ok: true });
  } else if (msg.type === 'check-followups') {
    checkFollowUps().then(() => sendResponse({ ok: true }));
    return true;
  } else if (msg.type === 'wazifati-save-answer') {
    // from the page (content script) after the user agreed, or automatically if the user chose "always save"
    load(['answers']).then(async ({ answers = [] }) => {
      const r = upsertAnswer(answers, { q: msg.q, a: msg.a, source: 'captured' });
      if (r.item) await save({ answers: r.list });
      sendResponse({ ok: !!r.item });
    });
    return true;
  } else if (msg.type === 'wazifati-step-filled') {
    noteAnswersUsed(msg.answersUsed).then(() => sendResponse({ ok: true }));
    chrome.runtime.sendMessage({ type: 'step-result', tabId: sender.tab?.id, result: { ok: true, filled: msg.filled } }).catch(() => {});
    return true;
  } else if (msg.type === 'autostep-set' && msg.tabId) {
    (async () => {
      await setAutoStep(msg.tabId, !!msg.on);
      if (!msg.on) { await unwatchTab(msg.tabId); sendResponse({ ok: true, on: false }); return; }
      const tab = await chrome.tabs.get(msg.tabId).catch(() => ({ id: msg.tabId }));
      const res = await fillAndReport(tab, { watch: true });
      if (!res.ok) await setAutoStep(msg.tabId, false);
      sendResponse({ ...res, on: !!res.ok });
    })();
    return true;
  } else if (msg.type === 'autostep-get' && msg.tabId) {
    autoStepTabs().then((m) => sendResponse({ on: !!m[msg.tabId] }));
    return true;
  } else if (msg.type === 'run-nudge') {
    runNudge({ force: !!msg.force }).then((r) => sendResponse({ ok: true, count: r.count || 0, total: r.total || 0, skipped: r.skipped || '' })).catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  return false;
});
