// Wazifati AI – toolbar popup: one-tap "Fill this page" (cloud-prepared application when connected, else the local
// profile), plus shortcuts to the side panel and Options. Opening the popup grants activeTab for the current tab.
import { t, setLang, getLang, applyI18n, detectLang } from './i18n.js';
import { load, save, getSettings } from './storage.js';
import { fillTab, getActiveTab, originOf } from './fill.js';
import { smartFill, reportSubmitted } from './cloudfill.js';
import { isConnected } from './cloud.js';
import { cloudErrorText } from './cloud-ui.js';
import { markUsed } from './answers.js';

const $ = (s) => document.querySelector(s);
const state = { profile: {}, answers: [], settings: {}, pendingOrigin: null, last: null, cloudOn: false, windowId: null };

function status(msg, kind = '') { const el = $('#ppStatus'); el.textContent = msg || ''; el.classList.toggle('ok', kind === 'ok'); el.classList.toggle('err', kind === 'err'); }
const iso = (x) => `\u2068${x}\u2069`; // bidi isolate: Arabic names/questions inside English text (and vice versa)
const hasProfile = () => !!(state.profile && (state.profile.email || state.profile.name));

function applyTheme() {
  const th = state.settings.theme;
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

function render() {
  applyI18n(document, getLang());
  $('#ppSetup').hidden = hasProfile();
  $('#ppMain').hidden = !hasProfile();
  const first = (state.profile.firstName || (state.profile.name || '').split(/\s+/)[0] || '').trim();
  $('#ppHello').textContent = first ? t('homeHello', { name: iso(first) }) : t('homeHelloAnon');
  $('#ppMode').textContent = state.cloudOn ? t('ppCloudOn') : t('ppCloudOff');
  $('#ppMode').classList.toggle('on', state.cloudOn);
}

/** sidePanel.open must run synchronously inside the click (user gesture), so the window id is looked up at boot. */
function openPanel() {
  const fallback = () => { chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') }); window.close(); };
  try { chrome.sidePanel.open({ windowId: state.windowId }).then(() => window.close(), fallback); } catch (_) { fallback(); }
}

function renderNeeds(qs) {
  const ul = $('#ppNeeds');
  const list = (qs || []).slice(0, 4);
  const li = (text, cls, dir) => { const x = document.createElement('li'); x.textContent = text; if (cls) x.className = cls; if (dir) x.dir = dir; return x; };
  ul.replaceChildren(...(list.length ? [li(t('cfNeedsInfo'), 'needs-h'), ...list.map((q) => li(q, '', 'auto'))] : []));
  ul.hidden = !list.length;
}

async function fill() {
  $('#ppGrant').hidden = true; $('#ppSubmitted').hidden = true; renderNeeds([]);
  const tab = await getActiveTab();
  if (!tab || !tab.id) { status(t('fillNoTab'), 'err'); return; }
  const l = getLang();
  status(state.cloudOn ? t('clConnecting') : '…');
  const res = await smartFill(fillTab, tab, state.profile, state.answers, {
    lang: l, overwrite: state.settings.overwrite, capture: state.settings.captureAnswers || 'ask', toastStep: t('toastStep', {}, l),
    toast: t('toastFilled', {}, l), toastNone: t('fillNone', {}, l), toastBlocked: t('fillBlocked', {}, l),
  });
  if (res.ok) { const used = (res.answersUsed || []).filter((id) => !String(id).startsWith('cloud-')); if (used.length) save({ answers: markUsed(state.answers, used) }); }
  const c = res.cloud || { state: 'off' };
  if (res.alreadySubmitted) return status(t('cfAlready'), 'err');
  if (res.blocked) return status(t('fillBlocked'), 'err');
  if (res.noAccess) { state.pendingOrigin = originOf(tab.url); $('#ppGrant').hidden = !state.pendingOrigin; return status(t('fillNoAccess'), 'err'); }
  if (!res.ok) return status(t('fillNoTab'), 'err');
  if (c.state === 'ready' || c.state === 'needs_info') {
    let msg = t('cfReady', { n: res.filled || 0, cv: res.resumeAttached ? t('cfCv') : '' });
    state.last = { url: tab.url, applicationId: c.applicationId };
    $('#ppSubmitted').hidden = false;
    renderNeeds(c.needsUser);
    return status(msg, 'ok');
  }
  const base = res.filled ? t('fillDone', { n: res.filled }) : t('fillNone');
  if (c.state === 'none') return status(`${base} ${t('cfNone')}`, res.filled ? 'ok' : '');
  if (c.state === 'error') return status(`${base} ${t('cfError')} (${cloudErrorText({ code: c.code })})`, res.filled ? 'ok' : 'err');
  return status(base, res.filled ? 'ok' : '');
}

async function boot() {
  const data = await load(['profile', 'answers']);
  state.settings = await getSettings();
  state.profile = data.profile || {};
  state.answers = data.answers || [];
  state.cloudOn = await isConnected().catch(() => false);
  try { state.windowId = (await chrome.windows.getCurrent()).id; } catch (_) { /* no window */ }
  setLang(state.settings.lang || detectLang(navigator.language));
  applyTheme();
  render();
  $('#ppFill').addEventListener('click', fill);
  $('#ppGrant').addEventListener('click', () => {
    if (!state.pendingOrigin) return;
    chrome.permissions.request({ origins: [state.pendingOrigin] }).then((ok) => { if (ok) fill(); }).catch((e) => status(t('errGeneric', { e: e.message }), 'err'));
  });
  $('#ppSubmitted').addEventListener('click', async () => {
    if (!state.last) return;
    try { await reportSubmitted(state.last.url, state.last.applicationId); status(t('cfSubmittedDone'), 'ok'); $('#ppSubmitted').hidden = true; }
    catch (e) { status(cloudErrorText(e), 'err'); }
  });
  $('#ppPanel').addEventListener('click', openPanel);
  $('#ppSetupBtn').addEventListener('click', openPanel);
  $('#ppOptions').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
  $('#ppLang').addEventListener('click', async () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); state.settings = { ...state.settings, lang: getLang() }; await save({ settings: state.settings }); render(); });
}

boot().catch((e) => { console.error('[Wazifati] popup failed', e); status(`Wazifati AI failed to start: ${e.message}`, 'err'); });
