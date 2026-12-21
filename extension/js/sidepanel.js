// Wazifati AI – side panel controller.
import { t, setLang, getLang, applyI18n, detectLang, setGender } from './i18n.js';
import { load, save, getSettings, clearAll, exportAll, importAll, migrateStorage, DEFAULT_SETTINGS, DEFAULT_SEARCH } from './storage.js';
import { parseCvText, hasArabic } from './parser.js';
import { extractTextFromFile } from './extract.js';
import { expandKeywords, synonymsFor, toEnglish, parseAiKeywords, norm, scoreFamilies } from './keywords.js';
import { buildSearchUrls, BOARD_LABELS, mailtoUrl, whatsappUrl, isBlockedUrl } from './urls.js';
import { fetchBoard, parseBoardInput, PROVIDERS } from './jobs.js';
import { rankForCity, defaultLevel, sourceBreakdown } from './match.js';
import { runSearch } from './search.js';
import { buildDorks, SOURCE_LABELS, linkedinDescription, htmlText } from './sources.js';
import { CITIES, cityById, cityIdOf, displayLocation, COUNTRY_NAMES } from './places.js';
import { jobTitle, STATUSES, addJob, setStatus, updateJob, removeJob, isTracked, appliedOn, countsByStatus, toCSV, fromCSV, mergeImport, dueFollowUps } from './tracker.js';
import { renderTemplate, jobShareText, dailySummaryText, defaultCoverLetter, recruiterMessage } from './outreach.js';
import { createRouter, enabledProviders, chromeAiStatus, chromeUsageStore, PROVIDER_PRESETS, TASKS, CHROME_AI_ID } from './ai.js';
import { validateKey, detectProvider, maskKey, KEY_PROVIDERS } from './aikey.js';
import { fillTab, getActiveTab, openQuestions, putDraft } from './fill.js';
import { upsertAnswer, removeAnswer, editAnswer, COMMON_QUESTIONS } from './answers.js';
import { buildKit, kitTrackerEntry, kitText, KIT_FOLLOWUP_DAYS } from './kit.js';
import { detectGender, effectiveGender } from './gender.js';
import { keywordGap, interviewQuestions, salaryHint, findDuplicate, extractJobFromPage } from './insights.js';
import { waNumber } from './send.js';
import { icon, ic, STATUS_ICON, sourceMark } from './icons.js';
import { localSummary, LOCAL_CITIES } from './local-search.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Tiny DOM builder – text only (textContent), never innerHTML, so job data cannot inject markup. Empty kids are skipped. */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false && kid !== '') el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false && k !== ''));

/** Icon + short text: <span class="mi"><svg/>text</span>. The icon is decorative; `label` (title) names the field for hover. */
function mi(name, text, label = '', cls = '') {
  if (text === null || text === undefined || String(text).trim() === '') return null;
  return h('span', { class: `mi${cls ? ` ${cls}` : ''}`, title: label || null }, icon(name, 13), h('span', { dir: 'auto', text: String(text) }));
}
function emptyState(ic, text, btn) {
  return h('li', { class: 'empty' }, h('span', { class: 'e-icon' }, icon(ic, 22)), h('span', { text }), btn ? h('button', { type: 'button', class: 'small', text: btn.text, onclick: btn.onclick }) : null);
}

const state = {
  dict: null, starterBoards: [], profile: {}, keywords: [], tracker: [], settings: { ...DEFAULT_SETTINGS }, search: { ...DEFAULT_SEARCH },
  customBoards: [], removedBoards: [], jobsCache: null, results: null, raw: null, onboardingDone: false, tourDone: false, trFilter: 'all', fetching: false, boardCache: new Map(),
  answers: [], alerts: [], alertNew: [], view: 'home', tab: 'jobs', kit: null, aiOk: false, wzFamilies: new Set(), job: null, jobFrom: 'jobs', descCache: new Map(), page: null, trOpen: new Set(),
};

function status(el, msg, kind = '') {
  const node = typeof el === 'string' ? $(el) : el;
  if (!node) return;
  node.textContent = msg || '';
  node.classList.toggle('ok', kind === 'ok');
  node.classList.toggle('err', kind === 'err');
}

/** Inline check for empty required fields (no browser bubbles): marks them, focuses the first and says what is missing. */
function missing(fields, statusSel, msgKey) {
  const empty = fields.filter((f) => f && !String(f.value || '').trim());
  fields.forEach((f) => f && f.toggleAttribute('aria-invalid', empty.includes(f)));
  if (!empty.length) return false;
  empty[0].focus();
  status(statusSel, t(msgKey), 'err');
  const clear = () => { empty.forEach((f) => f.removeAttribute('aria-invalid')); };
  empty.forEach((f) => f.addEventListener('input', clear, { once: true }));
  return true;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

const locale = () => (getLang() === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
const fmtDate = (iso) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }); };
function ago(iso) {
  if (!iso) return '';
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return '';
  const days = Math.floor((Date.now() - d) / 864e5);
  if (days <= 0) return t('today');
  if (days === 1) return getLang() === 'ar' ? t('yesterday') : t('daysAgo', { n: 1 });
  if (days < 30) return t('daysAgo', { n: days });
  return fmtDate(iso);
}

function openTab(url) { if (url) chrome.tabs.create({ url }); }
function openDashboard() { openTab(chrome.runtime.getURL('dashboard.html')); }
/** The gender Arabic copy is written for: the user's choice, or a trusted detection (≥ 0.8); otherwise neutral. */
const gender = () => effectiveGender(state.profile);
/** A job source in the UI language (company/board names stay as they are). */
const LOCAL_LABEL = { mourjan: 'srcMourjan', telegram: 'srcTelegram', tanqeeb: 'srcTanqeeb', naukrigulf: 'srcNaukrigulf', bayt: 'srcBayt' };
const sourceLabel = (s) => (s === 'social' ? t('hiringPost') : s === 'web' ? t('srcLabelWeb') : s === 'manual' ? t('srcLabelManual') : s === 'page' ? t('srcLabelPage') : LOCAL_LABEL[s] ? t(LOCAL_LABEL[s]) : SOURCE_LABELS[s] || s || '');

// ---------------- Sheet (in-panel dialog; replaces alert/confirm and pop-up windows) ----------------
let sheetResolve = null;
function openSheet({ title, body = [], actions = [] }) {
  closeSheet(null);
  fill($('#sheetTitle'), title || '');
  fill($('#sheetBody'), ...body);
  fill($('#sheetActions'), ...actions.map((a) => h('button', { type: 'button', class: `${a.primary ? 'primary' : a.danger ? 'danger-solid' : 'ghost'}${a.small === false ? '' : ''}`, text: a.text, dataset: { act: a.id || '' }, onclick: async (e) => {
    if (a.onclick) { const keep = await a.onclick(e); if (keep === true) return; }
    closeSheet(a.value ?? a.id ?? true);
  } })));
  $('#sheet').hidden = false;
  setTimeout(() => ($('#sheetActions .primary') || $('#sheetActions button'))?.focus(), 30);
  return new Promise((r) => { sheetResolve = r; });
}
function closeSheet(v) {
  if ($('#sheet') && !$('#sheet').hidden) $('#sheet').hidden = true;
  if (sheetResolve) { const r = sheetResolve; sheetResolve = null; r(v); }
}
async function confirmSheet(title, text, okText, danger = false) {
  const v = await openSheet({ title, body: [h('p', { text })], actions: [{ id: 'cancel', text: t('cancel'), value: false }, { id: 'ok', text: okText, primary: !danger, danger, value: true }] });
  return v === true;
}
const sheetLine = (k, v) => h('div', { class: 'kv' }, h('span', { class: 'k', text: k }), h('span', { class: 'v', dir: 'auto', text: v }));

// ---------------- Boot ----------------
async function boot() {
  const [dict, boards] = await Promise.all([
    fetch(chrome.runtime.getURL('data/keywords.json')).then((r) => r.json()),
    fetch(chrome.runtime.getURL('data/boards.json')).then((r) => r.json()),
  ]);
  state.dict = dict;
  state.starterBoards = boards.boards;
  await migrateStorage();
  const data = await load([...['profile', 'keywords', 'tracker', 'customBoards', 'removedBoards', 'jobsCache', 'onboardingDone', 'answers', 'search', 'alerts', 'tourDone', 'alertNew']]);
  state.settings = await getSettings();
  state.profile = data.profile || {};
  state.keywords = data.keywords || [];
  state.tracker = data.tracker || [];
  state.customBoards = data.customBoards || [];
  state.removedBoards = data.removedBoards || [];
  state.jobsCache = data.jobsCache || null;
  state.onboardingDone = !!data.onboardingDone;
  state.tourDone = !!data.tourDone;
  state.answers = data.answers || [];
  state.alerts = data.alerts || [];
  state.alertNew = data.alertNew || [];
  state.search = { ...DEFAULT_SEARCH, ...(data.search || {}), sources: { ...DEFAULT_SEARCH.sources, ...((data.search || {}).sources || {}) } };
  if (!state.search.level && data.onboardingDone) state.search.level = defaultLevel(state.profile);
  setLang(state.settings.lang || detectLang(navigator.language));
  setGender(gender());
  applyTheme();
  wire();
  renderAll();
  const params = new URLSearchParams(location.search);
  if (!state.onboardingDone) { showView('wizard'); wzGo(1); }
  else if (params.get('tab')) switchTab(params.get('tab'));
  else if (params.get('view') === 'jobs') switchTab('jobs');
  else if (params.get('view') === 'tracker') switchTab('tracker');
  else switchTab('home');
  refreshAiOk();
  refreshAutoStep();
  document.body.dataset.ready = '1';
  refreshActiveTab();
  const { outreachRequest } = await load(['outreachRequest']);
  if (outreachRequest && Date.now() - (outreachRequest.at || 0) < 120000 && state.onboardingDone) handleOutreachRequest(outreachRequest);
}

function applyTheme() {
  const th = state.settings.theme;
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const lbl = $('#themeLabel');
  if (lbl) lbl.textContent = t(dark ? 'menuLight' : 'menuDark');
}

async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await save({ settings: state.settings });
}
async function saveSearch(patch = {}) {
  state.search = { ...state.search, ...patch };
  await save({ search: state.search });
}

function renderAll() {
  setGender(gender());
  applyI18n(document, getLang());
  ['#cvStatus', '#kwStatus', '#searchStatus', '#trStatus', '#orStatus', '#stStatus', '#boardStatus', '#aiStatus', '#homeStatus', '#kitStatus', '#ansStatus', '#nudgeStatus', '#wzCvStatus', '#wzStatus3', '#wzGoStatus', '#gapStatus', '#prepStatus'].forEach((s) => status(s, ''));
  $('#versionText').textContent = t('version', { v: chrome.runtime.getManifest().version });
  renderProfile();
  renderKeywords();
  renderFilters();
  renderJobs();
  renderBoards();
  renderAlerts();
  renderTracker();
  renderOutreachJobs();
  renderSettings();
  renderAnswers();
  renderHome();
  wzLabels();
  applyTheme();
  if (state.view === 'job' && state.job) renderJobView();
}

// ---------------- Navigation ----------------
const PARENT_TAB = { keywords: 'jobs', outreach: 'tracker', answers: 'profile' };
function markNav(top) { $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === top))); }

function switchTab(name) {
  if (name === 'home') { showView('home'); return; }
  state.tab = name;
  showView('tab');
  if (name === 'jobs') { renderFilters(); renderJobs(); }
  if (name === 'outreach') { renderOutreachJobs(); if (!$('#orBody').value) regenOutreach(); refreshChannels(); }
  if (name === 'tracker') renderTracker();
  if (name === 'answers') renderAnswers();
  if (name === 'settings') renderSettings();
}

/** Views: 'wizard' (first run), 'home', 'tab' (Search/Tracker/Profile/Settings and sub-pages), 'job', 'kit'. */
function showView(view) {
  if (view !== state.view && (view === 'kit' || view === 'job')) state.prevView = state.view;
  state.view = view;
  closeMenu();
  const focused = view === 'wizard' || view === 'kit' || view === 'job';
  document.body.classList.toggle('wz', view === 'wizard');
  document.body.classList.toggle('nonav', focused);
  $('#wizard').hidden = view !== 'wizard';
  $('#home').hidden = view !== 'home';
  $('#kit').hidden = view !== 'kit';
  $('#jobView').hidden = view !== 'job';
  $$('main > section[role=tabpanel]').forEach((s) => { s.hidden = view !== 'tab' || s.id !== `tab-${state.tab}`; });
  $('.tabs').hidden = focused;
  $('.topbar').hidden = view === 'wizard';
  markNav(view === 'home' ? 'home' : view === 'tab' ? PARENT_TAB[state.tab] || state.tab : '');
  if (view === 'home') { renderHome(); refreshActiveTab(); }
  window.scrollTo(0, 0);
}

function closeMenu() {
  const m = $('#menu');
  if (!m || m.hidden) return;
  m.hidden = true;
  $('#menuBtn').setAttribute('aria-expanded', 'false');
}
function toggleMenu() {
  const m = $('#menu');
  const open = m.hidden;
  m.hidden = !open;
  $('#menuBtn').setAttribute('aria-expanded', String(open));
  if (open) m.querySelector('[role=menuitem]')?.focus();
}

// ---------------- Cities ----------------
const SA_ORDER = ['makkah', 'jeddah', 'riyadh', 'madinah', 'dammam', 'khobar', 'dhahran', 'taif', 'jubail', 'ahsa', 'qatif', 'yanbu', 'abha', 'khamis', 'tabuk', 'neom', 'buraidah', 'unaizah', 'hail', 'jazan', 'najran', 'baha', 'alula', 'rabigh', 'kaec', 'thuwal', 'diriyah', 'kharj', 'arar', 'sakaka'];
const NO_CITY = '-';
/** City picker. With `placeholder`, nothing is chosen until the CV or the user picks a city (no silent Riyadh default). */
function citySelect(sel, value, { placeholder = false } = {}) {
  const ar = getLang() === 'ar';
  const name = (c) => (ar ? c.ar : c.en);
  const sa = SA_ORDER.map(cityById).filter(Boolean);
  const gcc = CITIES.filter((c) => c.cc !== 'sa');
  fill(sel,
    placeholder ? h('option', { value: NO_CITY, text: t('ocPickCity'), disabled: true }) : null,
    h('optgroup', { label: COUNTRY_NAMES.sa[ar ? 'ar' : 'en'] }, ...sa.map((c) => h('option', { value: c.id, text: name(c) }))),
    h('optgroup', { label: t('gccCities') }, ...gcc.map((c) => h('option', { value: c.id, text: `${name(c)}, ${COUNTRY_NAMES[c.cc][ar ? 'ar' : 'en']}` }))),
    h('optgroup', { label: t('ocOther') }, h('option', { value: '', text: t('remoteOnly') })));
  const want = value ?? (placeholder ? NO_CITY : '');
  sel.value = want;
  if (sel.value !== want) sel.value = placeholder ? NO_CITY : '';
}
const lastLabel = (d) => t(`last${[1, 3, 7, 15, 30].includes(Number(d)) ? Number(d) : 15}`);
const cityName = (id) => { const c = cityById(id); return c ? c[getLang() === 'ar' ? 'ar' : 'en'] : t('remoteOnly'); };

// ---------------- First run ----------------
function wzGo(step) {
  state.wzStep = step;
  $$('#wizard [data-step]').forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
  $$('[data-ob-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.obLang === getLang())));
  if (step === 1) citySelect($('#wzLoc'), state.wzLocId ?? (cityIdOf(state.profile.city) || NO_CITY), { placeholder: true });
  if (step === 3) {
    const p = state.profile;
    $('#wzName').value = p.name || ''; $('#wzPhone').value = p.phone || ''; $('#wzEmail').value = p.email || '';
    renderFamilies();
  }
}
function wzLabels() {
  if (state.wzFile) $('#wzCvLabel').textContent = state.wzFile.name;
  if (state.wzStep === 1) citySelect($('#wzLoc'), $('#wzLoc').value || state.wzLocId || NO_CITY, { placeholder: true });
}

const POPULAR = ['accountant', 'data_analyst', 'customer_service', 'sales', 'admin_assistant', 'hr', 'marketing', 'software_engineer', 'it_support', 'civil_engineer', 'nurse', 'teacher', 'business_analyst', 'graphic_design', 'logistics', 'management_trainee'];
function renderFamilies() {
  const ar = getLang() === 'ar';
  const scored = scoreFamilies(state.profile || {}, state.dict).slice(0, 4).map((x) => x.family.id);
  if (!state.wzFamilies.size) scored.slice(0, 2).forEach((id) => state.wzFamilies.add(id));
  const ids = [...new Set([...scored, ...POPULAR])].slice(0, 14);
  fill($('#wzFamilies'), ...ids.map((id) => {
    const f = state.dict.families.find((x) => x.id === id);
    if (!f) return null;
    return h('button', { type: 'button', 'aria-pressed': String(state.wzFamilies.has(id)), dataset: { family: id }, text: ar ? f.ar[0] : f.en[0], onclick: (e) => {
      if (state.wzFamilies.has(id)) state.wzFamilies.delete(id); else state.wzFamilies.add(id);
      e.currentTarget.setAttribute('aria-pressed', String(state.wzFamilies.has(id)));
    } });
  }));
}

async function finishWizard() {
  state.onboardingDone = true;
  await save({ onboardingDone: true });
}

function onWizardCv(file) {
  if (!file) return;
  state.wzFile = file;
  $('#wzCvLabel').textContent = file.name;
  $('#wzDrop').classList.add('done');
  status('#wzGoStatus', '');
  state.wzParse = handleCvFile(file, '#wzCvStatus').then((ok) => {
    if (ok && !state.wzLocTouched) { const id = cityIdOf(state.profile.city); if (id) { $('#wzLoc').value = id; state.wzLocId = id; } }
    if (!ok) { $('#wzDrop').classList.remove('done'); state.wzFile = null; $('#wzCvLabel').textContent = t('ocCvDrop'); }
    return ok;
  });
}

function stage(name, st, note = '') {
  const li = $(`#wzProgress [data-stage="${name}"]`);
  if (!li) return;
  li.dataset.state = st;
  li.querySelector('small').textContent = note;
}

/** The one click: CV → keywords → every source → strict ranking for the chosen city → results (+ short tour). */
async function runOneClick({ fromManual = false } = {}) {
  if (state.ocRunning) return;
  let cityId = fromManual ? (state.wzLocId ?? $('#wzLoc').value) : $('#wzLoc').value;
  if (!fromManual && !state.wzFile && !state.wzParse) { status('#wzGoStatus', t('ocNeedCv'), 'err'); $('#wzDrop').focus(); return; }
  // the CV may still be reading: its city fills the picker when it is done
  if (cityId === NO_CITY && !fromManual && state.wzParse) { await state.wzParse; cityId = $('#wzLoc').value; }
  if (cityId === NO_CITY || cityId === undefined) {
    if (fromManual) wzGo(1);
    status('#wzGoStatus', t('ocNeedCity'), 'err'); $('#wzLoc').focus(); return;
  }
  state.ocRunning = true;
  state.wzLocId = cityId;
  $('#wzRetry').hidden = true; $('#wzBack').hidden = true; status('#wzRunStatus', '');
  ['cv', 'kw', 'fetch', 'rank'].forEach((x) => stage(x, 'pending'));
  wzGo(2);
  try {
    if (fromManual) stage('cv', 'done', t('ocSkipped'));
    else {
      stage('cv', 'active');
      const ok = await state.wzParse;
      if (!ok) { stage('cv', 'error'); throw Object.assign(new Error($('#wzCvStatus').textContent || t('ocCvFail')), { stage: 'cv' }); }
      stage('cv', 'done', [state.profile.name, state.profile.degree].filter(Boolean).join(' · ').slice(0, 80));
    }
    stage('kw', 'active');
    state.keywords.forEach((k) => { k.on = false; });
    const p = state.profile;
    if (fromManual) {
      for (const id of state.wzFamilies) {
        const f = state.dict.families.find((x) => x.id === id);
        [...(f?.en.slice(0, 3) || []), ...(f?.ar.slice(0, 2) || [])].forEach((term) => { if (!addKeyword(term, 'dictionary', true)) { const k = state.keywords.find((x) => norm(x.term) === norm(term)); if (k) k.on = true; } });
      }
    }
    if (p.skills?.length || p.titles?.length || p.degree) {
      const { keywords } = expandKeywords(p, state.dict);
      keywords.forEach((k, i) => { const ex = state.keywords.find((x) => norm(x.term) === norm(k.term)); if (ex) { if (i < 16) ex.on = true; } else addKeyword(k.term, k.source === 'cv' ? 'cv' : k.source, i < 16); });
    }
    if (!activeKeywords().length) { stage('kw', 'error'); throw Object.assign(new Error(t('ocNoKeywords')), { stage: 'kw' }); }
    await saveKeywords();
    const act = activeKeywords();
    stage('kw', 'done', t('ocKwDone', { n: act.length, ex: act.slice(0, 3).map((k) => k.term).join(' · ') }));
    const c = cityById(cityId);
    // first run: the career level comes from the CV (a recent graduate sees entry roles, not senior ones)
    await saveSearch({ cityId: cityId || '', remote: true, level: state.search.levelSetByUser ? state.search.level : defaultLevel(p) });
    if (c && !state.profile.city) await saveProfile({ ...state.profile, city: getLang() === 'ar' ? c.ar : c.en, country: state.profile.country || COUNTRY_NAMES[c.cc].en }, true);
    renderProfile();
    stage('fetch', 'active');
    if (!navigator.onLine) { stage('fetch', 'error'); throw Object.assign(new Error(t('offline')), { stage: 'fetch' }); }
    const r = await doSearch({ onStage: (msg) => stage('fetch', 'active', msg) });
    if (!r || (!r.raw.length && !r.answered)) { stage('fetch', 'error'); throw Object.assign(new Error(t('ocFetchFail')), { stage: 'fetch' }); }
    stage('fetch', 'done', t('ocFetchDone', { n: r.raw.length }));
    stage('rank', 'done', t('results', { n: r.ranked.length }));
    await finishWizard();
    state.ocRunning = false;
    await new Promise((x) => setTimeout(x, 300));
    switchTab('jobs');
    if (!state.tourDone) setTimeout(() => startTour(), 400);
  } catch (e) {
    console.warn('[Wazifati] one-click stopped:', e && e.message);
    status('#wzRunStatus', e.message || String(e), 'err');
    $('#wzRetry').hidden = e.stage === 'cv';
    $('#wzBack').hidden = false;
  } finally {
    state.ocRunning = false;
  }
}

// ---------------- Profile ----------------
const PROFILE_FIELDS = ['name', 'firstName', 'lastName', 'email', 'phone', 'city', 'country', 'nationality', 'idType', 'noticePeriod', 'expectedSalary', 'relocate', 'university', 'degree', 'graduationYear', 'gpa', 'summary', 'coverLetter'];

function renderProfile() {
  const f = $('#profileForm');
  const p = state.profile;
  for (const k of PROFILE_FIELDS) if (f.elements[k]) f.elements[k].value = p[k] ?? '';
  f.elements.linkedin.value = p.links?.linkedin || '';
  f.elements.github.value = p.links?.github || '';
  f.elements.portfolio.value = p.links?.portfolio || '';
  f.elements.skills.value = (p.skills || []).join(', ');
  f.elements.experience.value = (p.experience || []).join('\n');
  f.elements.education.value = (p.education || []).join('\n');
  fill($('#cityList'), ...CITIES.map((c) => h('option', { value: getLang() === 'ar' ? c.ar : c.en })));
  renderCompleteness();
  $('#cvName').textContent = p.cvFileName || t('cvTitle');
  renderGender();
}

function renderGender() {
  const eg = effectiveGender(state.profile);
  const g = state.profile.gender || (eg === 'f' ? 'female' : eg === 'm' ? 'male' : '');
  $$('#genderSeg [data-gender]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gender === g)));
  $('#genderNote').textContent = !state.profile.gender && eg ? t('genderAuto') : '';
}

async function setUserGender(value) {
  await saveProfile({ ...state.profile, gender: value }, true);
  setGender(gender());
  renderAll();
  toast(t('saved'));
}

function readProfileForm() {
  const f = $('#profileForm');
  const p = { ...state.profile };
  for (const k of PROFILE_FIELDS) if (f.elements[k]) p[k] = f.elements[k].value.trim();
  p.expectedSalary = p.expectedSalary ? Number(p.expectedSalary) : '';
  p.links = { linkedin: f.elements.linkedin.value.trim(), github: f.elements.github.value.trim(), portfolio: f.elements.portfolio.value.trim() };
  p.skills = f.elements.skills.value.split(/[,،\n]+/).map((s) => s.trim()).filter(Boolean);
  p.experience = f.elements.experience.value.split('\n').map((s) => s.trim()).filter(Boolean);
  p.education = f.elements.education.value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (p.name && !p.firstName && !p.lastName) { const parts = p.name.split(/\s+/); p.firstName = parts[0]; p.lastName = parts.slice(1).join(' '); }
  return p;
}

function completeness(p) {
  // the cover letter always exists: the template is rendered when no letter of the user's own is saved
  const checks = [p.name, p.email, p.phone, p.city, p.degree, p.graduationYear, (p.skills || []).length, p.links?.linkedin, p.nationality, p.idType, p.noticePeriod, p.expectedSalary, true];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
function renderCompleteness() {
  const n = completeness(state.profile);
  $('#completeness').textContent = t('completeness', { n });
  $('#completenessBar').style.width = `${n}%`;
}

async function saveProfile(p, quiet) {
  // re-detect only when the name changed or nothing was detected yet: after a restart the CV text is gone, and a
  // detection from CV cues (خريجة, Gender: Female) must not be replaced by a weaker name-only guess
  if (!p.gender && (state.cvText || !p.genderAuto || p.name !== state.profile.name)) { const d = detectGender(p, state.cvText || ''); p.genderAuto = d.gender; p.genderConfidence = d.confidence; }
  state.profile = p;
  await save({ profile: p });
  setGender(gender());
  renderCompleteness();
  if (!quiet) { status('#profileSaved', t('saved'), 'ok'); setTimeout(() => status('#profileSaved', ''), 2000); }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

async function handleCvFile(file, statusSel = '#cvStatus') {
  if (!file) return false;
  status(statusSel, t('cvParsing'));
  try {
    const text = await extractTextFromFile(file);
    if (!text || text.trim().length < 20) throw new Error(t('cvNoText'));
    state.cvText = text;
    const parsed = parseCvText(text, state.dict);
    const merged = { ...state.profile };
    let n = 0;
    for (const [k, v] of Object.entries(parsed)) {
      if (k === 'links') { merged.links = { ...(merged.links || {}) }; for (const [lk, lv] of Object.entries(v)) if (lv) { merged.links[lk] = lv; n++; } }
      else if (Array.isArray(v) ? v.length : v) { merged[k] = v; if (['name', 'email', 'phone', 'city', 'nationality', 'degree', 'graduationYear', 'gpa', 'skills', 'experience', 'education', 'titles'].includes(k)) n++; }
    }
    if (merged.skills) merged.skills = merged.skills.filter((s) => !/[:：]/.test(s));
    if (state.profile.university) merged.university = state.profile.university;
    const cid = cityIdOf(merged.city || '');
    if (!merged.country && cid) merged.country = COUNTRY_NAMES[cityById(cid).cc].en;
    merged.cvFileName = file.name;
    merged.cvParsedAt = new Date().toISOString();
    if (!merged.gender) { const d = detectGender(merged, text); merged.genderAuto = d.gender; merged.genderConfidence = d.confidence; }
    setGender(effectiveGender(merged));
    // No cover letter is stored here: the template one is rendered when it is used, for the gender known at that time.
    // keep the file itself on this device so it can be attached to emails sent from Gmail
    if (file.size <= 4 * 1024 * 1024) { try { await save({ cvFile: { name: file.name, type: file.type || 'application/pdf', base64: await fileToBase64(file), size: file.size, savedAt: new Date().toISOString() } }); } catch (_) { /* attachment is optional */ } }
    state.profile = merged;
    await save({ profile: merged });
    renderProfile(); renderHome();
    status(statusSel, t('cvParsed', { n }), 'ok');
    if (!state.keywords.length && statusSel === '#cvStatus') suggestKeywords(true);
    return true;
  } catch (e) {
    console.warn('[Wazifati] CV parse failed', e);
    status(statusSel, t('cvError'), 'err');
    return false;
  }
}

// ---------------- Keywords ----------------
async function saveKeywords() { await save({ keywords: state.keywords }); renderKeywords(); renderSitesControls(); }

function addKeyword(term, source = 'manual', on = true) {
  const k = norm(term);
  if (!k || state.keywords.some((x) => norm(x.term) === k)) return false;
  state.keywords.push({ term: term.trim(), lang: hasArabic(term) ? 'ar' : 'en', source, on });
  return true;
}

function suggestKeywords(quiet) {
  const p = state.profile;
  if (!p || (!p.skills?.length && !p.titles?.length && !p.degree)) { status('#kwStatus', t('kwEmpty')); return; }
  const { keywords } = expandKeywords(p, state.dict);
  let n = 0;
  keywords.forEach((k, i) => { if (addKeyword(k.term, k.source === 'cv' ? 'cv' : k.source, i < 12)) n++; });
  saveKeywords();
  if (!quiet) status('#kwStatus', t('kwSuggested', { n }), 'ok');
}

const SRC_LABEL = { cv: 'srcCv', dictionary: 'srcDictionary', graduate: 'srcGraduate', ai: 'srcAi', manual: 'srcManual' };
function renderKeywords() {
  const box = $('#kwChips');
  if (!state.keywords.length) { fill(box, h('p', { class: 'subtle', text: t('kwEmpty') })); return; }
  fill(box, ...state.keywords.map((k, i) => h('span', { class: `chip${k.on ? ' on' : ''}`, role: 'button', tabindex: '0', 'aria-pressed': String(!!k.on), dir: 'auto', title: t(SRC_LABEL[k.source] || 'srcManual'),
    onclick: (e) => { if (e.target.closest('.x')) return; k.on = !k.on; saveKeywords(); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.on = !k.on; saveKeywords(); } } },
  k.term,
  h('button', { class: 'x', type: 'button', 'aria-label': `${t('remove')} ${k.term}`, text: '×', onclick: () => { state.keywords.splice(i, 1); saveKeywords(); } }))));
}

function showSynonyms(term) {
  const syn = synonymsFor(term, state.dict).filter((s) => !state.keywords.some((k) => norm(k.term) === norm(s)));
  const box = $('#kwSyn');
  if (!syn.length) { box.hidden = true; return; }
  box.hidden = false;
  fill(box, h('span', { text: t('kwSynonyms') }), ...syn.map((s) => h('button', { type: 'button', class: 'ghost small', dir: 'auto', text: `+ ${s}`, onclick: (e) => { addKeyword(s, 'dictionary'); e.currentTarget.remove(); saveKeywords(); } })));
}

function activeKeywords() { return state.keywords.filter((k) => k.on); }
function activeBoards() {
  const removed = new Set(state.removedBoards);
  return [...state.starterBoards.filter((b) => !removed.has(`${b.provider}:${b.token}`)), ...state.customBoards];
}

// ---------------- Search ----------------
function renderFilters() {
  const s = state.search;
  citySelect($('#fCity'), s.cityId || '');
  $('#fDays').value = String(s.days || 15);
  if (!$('#fDays').value) $('#fDays').value = '15';
  $('#fLevel').value = s.level || 'any';
  $('#fNearby').checked = !!s.nearby;
  $('#fRemote').checked = s.remote !== false;
  $('#fExclude').value = (s.exclude || []).join(', ');
  $('#fSrcBoards').checked = s.sources.boards !== false;
  $('#fSrcLinkedin').checked = s.sources.linkedin !== false;
  $('#fSrcRemote').checked = s.sources.remoteApis !== false;
  $('#fSrcWeb').checked = s.sources.web !== false;
  const c = cityById(s.cityId);
  $('#fNearbyLabel').textContent = c && c.near.length ? t('fNearbyCities', { list: c.near.slice(0, 3).map(cityName).join(getLang() === 'ar' ? '، ' : ', ') }) : t('fNearby');
  $('#fNearby').disabled = !(c && c.near.length);
  const custom = s.nearby || s.days !== 15 || (s.exclude || []).length || s.remote === false || Object.entries(s.sources).some(([k, v]) => v !== (DEFAULT_SEARCH.sources[k] ?? true));
  $('#filterDot').hidden = !custom;
  renderSitesControls();
}

function readFilters() {
  return {
    cityId: $('#fCity').value, days: Number($('#fDays').value) || 15, level: $('#fLevel').value, levelSetByUser: $('#fLevel').value !== state.search.level || !!state.search.levelSetByUser, nearby: $('#fNearby').checked, remote: $('#fRemote').checked,
    exclude: $('#fExclude').value.split(/[,،]+/).map((x) => x.trim()).filter(Boolean),
    sources: { ...state.search.sources, boards: $('#fSrcBoards').checked, linkedin: $('#fSrcLinkedin').checked, remoteApis: $('#fSrcRemote').checked, web: $('#fSrcWeb').checked },
  };
}

function toggleFilters(open) {
  const show = open ?? $('#filters').hidden;
  $('#filters').hidden = !show;
  $('#filterBtn').setAttribute('aria-expanded', String(show));
}

/** Ask the service worker to run the web search dorks in a background window. */
async function dorkRunner(queries) {
  const r = await chrome.runtime.sendMessage({ type: 'web-search', queries, gapMs: state.settings.webGapMs });
  return (r && r.runs) || [];
}

/** Search every source for the current filters; renders as results arrive. Returns the runSearch result (or null). */
async function doSearch({ onStage } = {}) {
  if (state.fetching) return null;
  if (!navigator.onLine) { status('#jobsStatus', t('offline')); return null; }
  state.fetching = true;
  const st = (m) => { status('#jobsStatus', m); onStage && onStage(m); };
  $('#sjSkeleton').hidden = !!$('#jobsList .jrow');
  if (!$('#jobsList .jrow')) fill($('#jobsList'));
  $('#sjRefresh').disabled = true;
  $('#bigFind').disabled = true;
  const prog = { boards: [0, 0], linkedin: [0, 0] };
  try {
    const s = state.search;
    const r = await runSearch({
      boards: activeBoards(), cityId: s.cityId, nearby: s.nearby, remote: s.remote !== false, remoteScope: s.remoteScope || 'any', days: s.days || 15,
      keywords: activeKeywords(), skills: state.profile.skills || [], exclude: s.exclude || [], level: s.level || 'any', sources: s.sources,
      dorkRunner: s.sources.web !== false ? dorkRunner : null, boardCache: state.boardCache, linkedinGapMs: state.settings.liGapMs,
      // Tanqeeb / Naukrigulf / Bayt: one inactive-tab warm-up when the site still answers with its bot check (setting)
      localWarmup: state.settings.localWarmup !== false ? (url, kind) => chrome.runtime.sendMessage({ type: 'local-warmup', url, kind }) : null,
      telegramChannels: state.settings.telegramChannels || null, localGapMs: state.settings.localGapMs,
      onProgress: ({ stage: stg, done, total }) => {
        if (prog[stg]) prog[stg] = [done, total];
        st(t('searchingProgress', { a: prog.boards[0], b: prog.boards[1] || '…', c: prog.linkedin[0], d: prog.linkedin[1] || '…' }));
      },
    });
    state.raw = r.raw;
    state.results = r.ranked;
    state.local = r.local || null;
    // how many more the "nearby" switch would add, from what we already have
    let nearbyExtra = 0;
    const c = cityById(s.cityId);
    if (c && c.near.length && !s.nearby) nearbyExtra = rankForCity(r.raw, { cityId: s.cityId, nearby: true, remote: false, days: s.days, keywords: activeKeywords(), skills: state.profile.skills || [], exclude: s.exclude, level: s.level }).ranked.filter((j) => ['nearby', 'unclear'].includes(j.match.where)).length;
    state.jobsCache = { at: new Date().toISOString(), cityId: s.cityId, ranked: r.ranked.slice(0, 300).map(({ snippet, dupes, ...rest }) => ({ ...rest, snippet: (snippet || '').slice(0, 300) })), bySource: r.bySource, nearbyExtra, web: r.web, local: localSummary(r.local, enabledLocal()) };
    state.searchError = false;
    // a full storage must not throw away the results already on screen
    await save({ jobsCache: state.jobsCache, alertNew: [] }).catch((e) => console.warn('[Wazifati] results not cached', e && e.message));
    state.alertNew = [];
    return r;
  } catch (e) {
    console.warn('[Wazifati] search failed', e);
    state.searchError = true;
    return null;
  } finally {
    state.fetching = false;
    $('#sjSkeleton').hidden = true;
    $('#sjRefresh').disabled = false;
    $('#bigFind').disabled = false;
    renderJobs();
    renderHome();
  }
}

function currentResults() { return state.results || state.jobsCache?.ranked || []; }

function renderJobs() {
  const list = $('#jobsList');
  let ranked = currentResults();
  const q = norm($('#jobsFilter').value);
  if (q) ranked = ranked.filter((j) => norm(`${j.title} ${j.company} ${j.location}`).includes(q));
  const has = !!(state.results || state.jobsCache);
  $('#jobsFilter').hidden = !has || currentResults().length < 8;
  const s = state.search;
  const where = [cityName(s.cityId), s.nearby ? t('withNearby') : '', s.remote !== false && s.cityId ? t('plusRemote') : ''].filter(Boolean).join(' ');
  const dayKey = `d${[1, 3, 7, 15, 30].includes(Number(s.days)) ? Number(s.days) : 15}`;
  if (has) fill($('#jobsWhere'), mi(ic('map-pin'), where, t('fCityL')), mi(ic('clock'), t(dayKey), t('fDaysL'))); else fill($('#jobsWhere'));
  const extra = state.jobsCache?.nearbyExtra || 0;
  $('#nearbyHint').hidden = !(has && extra && !s.nearby);
  if (extra) $('#nearbyHint').textContent = t('nearbyMore', { n: extra, list: (cityById(s.cityId)?.near || []).slice(0, 2).map(cityName).join(getLang() === 'ar' ? ' و' : ' & ') });
  renderLocalNote();
  if (state.fetching) { if (!ranked.length) return; }
  else status('#jobsStatus', state.searchError ? t('searchFail') : has ? t('results', { n: ranked.length }) : '');
  if (!has && !state.fetching) { fill(list, emptyState(ic('search'), t('noSearchYet'), { text: t('fetchJobs'), onclick: () => doSearch() })); return; }
  if (!ranked.length && !state.fetching) {
    fill(list, emptyState(ic('search-x'), t('noResults'), extra && !s.nearby ? { text: t('fNearby'), onclick: async () => { await saveSearch({ nearby: true }); renderFilters(); doSearch(); } } : { text: t('filters'), onclick: () => toggleFilters(true) }));
    return;
  }
  const isNew = new Set(state.alertNew || []);
  fill(list, ...ranked.slice(0, 200).map((j) => jobRow(j, 'jobs', isNew.has(j.id || j.url))));
}


/** One quiet line under the results when a local site asked for a browser check (Tanqeeb, Naukrigulf) or a visit (Bayt). */
/** Local sources switched on for this search (to name them when the whole local step failed). */
function enabledLocal() {
  const src = state.search?.sources || {};
  return LOCAL_CITIES.includes(state.search?.cityId) ? ['mourjan', 'telegram', 'tanqeeb', 'naukrigulf', 'bayt'].filter((id) => src[id] !== false && (id !== 'bayt' || src.bayt)) : [];
}
function renderLocalNote() {
  const sum = localSummary(state.local, enabledLocal()) || state.jobsCache?.local || null;
  const c = sum ? Object.entries(sum) : [];
  const and = getLang() === 'ar' ? ' و' : ' & ';
  const challenged = c.filter(([, v]) => v.status === 'challenge').map(([id]) => sourceLabel(id));
  const down = c.filter(([, v]) => v.status === 'error').map(([id]) => sourceLabel(id));
  const bayt = c.some(([id, v]) => id === 'bayt' && v.status === 'needs-visit');
  const parts = [challenged.length ? t('localChallenge', { s: challenged.join(and) }) : '', down.length ? t('localDown', { s: down.join(and) }) : '', bayt ? t('baytVisit') : ''].filter(Boolean);
  $('#localNote').hidden = !parts.length || state.fetching;
  $('#localNoteText').textContent = parts.join(' ');
  $('#baytOpen').hidden = !bayt;
}

/** Job row: title + match, then icon lines: company and place, source mark + age (+ salary). Quiet save/open icons. */
function jobRow(j, from, isNew = false) {
  const tracked = isTracked(state.tracker, j.url);
  const s = j.match?.score ?? 0;
  const lang = getLang();
  const save = h('button', { type: 'button', class: 'icon sm save-btn', 'aria-pressed': String(tracked), 'aria-label': `${tracked ? t('savedTracker') : t('saveTracker')}: ${jobTitle(j)}`, title: tracked ? t('savedTracker') : t('saveTracker'),
    onclick: (e) => { e.stopPropagation(); saveJobToTracker(j, e.currentTarget); } }, icon(tracked ? ic('bookmark-check') : ic('bookmark'), 16));
  return h('li', { class: `card jrow${isNew ? ' is-new' : ''}` },
    h('button', { type: 'button', class: 'jrow-main', onclick: () => openJob(j, from) },
      h('span', { class: 'title' }, h('span', { class: 't', dir: 'auto', text: jobTitle(j) }), h('span', { class: `score${jobScoreClass(s)}`, title: t('match'), text: `${s}%` })),
      rowMeta(j, lang),
      srcLine(j, isNew)),
    h('div', { class: 'jrow-actions' }, save,
      h('button', { type: 'button', class: 'icon sm open-btn', 'aria-label': `${t('open')}: ${jobTitle(j)}`, title: t('open'), onclick: () => openTab(j.url) }, icon('external-link', 16))));
}
/** Company and place with icons; nothing at all when a hiring post names neither (no empty line under the title). */
function rowMeta(j, lang) {
  const place = j.match?.where === 'unclear' ? t('locUnclear') : displayLocation(j.location, lang, { remote: j.match?.where === 'remote' });
  const parts = [mi(ic('building-2'), j.company, t('company')), mi(j.match?.where === 'remote' ? ic('globe') : ic('map-pin'), place, t('place'))].filter(Boolean);
  return parts.length ? h('span', { class: 'meta' }, ...parts) : null;
}
/** Source badge + name, age with a clock, a banknote when the salary is listed. */
function srcLine(j, isNew = false) {
  const src = sourceLabel(j.source);
  return h('span', { class: 'src' },
    isNew ? h('span', { class: 'new', text: t('newTag') }) : null,
    src ? h('span', { class: 'sname' }, sourceMark(j.source), h('span', { text: src })) : null,
    j.date ? mi(ic('clock'), ago(j.date), t('posted'), 'age') : null,
    j.salary ? h('span', { class: 'mi sal', title: t('salary') }, icon('banknote', 14), h('span', { class: 'vh', text: t('salary') })) : null);
}
function jobScoreClass(s) { return s >= 60 ? '' : s >= 40 ? ' mid' : ' low'; }

async function saveJobToTracker(job, btn) {
  const dup = findDuplicate(state.tracker, job);
  const r = addJob(state.tracker, job);
  if (!r.added) { toast(t('trDuplicate')); if (btn) btn.setAttribute('aria-pressed', 'true'); return; }
  state.tracker = r.list;
  await save({ tracker: state.tracker });
  if (btn) { btn.setAttribute('aria-pressed', 'true'); btn.title = t('savedTracker'); btn.querySelector('use')?.setAttribute('href', `#i-${ic('bookmark-check')}`); }
  toast(dup ? t('dupSaved', { d: fmtDate(dup.appliedAt || dup.savedAt) }) : t('trAdded'));
  renderHome();
  renderOutreachJobs();
}

// ---------------- Sites + boards ----------------
function renderSitesControls() {
  const ar = getLang() === 'ar';
  const kws = activeKeywords().length ? activeKeywords() : state.keywords;
  const ks = $('#sKeyword');
  const prevK = ks.value;
  fill(ks, ...(kws.length ? kws.map((k) => h('option', { value: k.term, text: k.term })) : [h('option', { value: '', text: t('kwEmpty') })]));
  if (prevK && kws.some((k) => k.term === prevK)) ks.value = prevK;
  const ls = $('#sLocation');
  const prevL = ls.value || state.search.cityId || cityIdOf(state.profile.city || '') || 'riyadh';
  fill(ls, ...CITIES.map((c) => h('option', { value: c.id, text: ar ? c.ar : c.en })));
  ls.value = cityById(prevL) ? prevL : 'riyadh';
  fill($('#boardButtons'), ...Object.keys(BOARD_LABELS).map((key) => h('button', { type: 'button', class: 'small', dataset: { board: key }, onclick: () => openBoardSearch(key) }, sourceMark(key), BOARD_LABELS[key])));
}

function boardLoc(id) { const c = cityById(id); return c ? { id: c.id, en: c.en, ar: c.ar, cc: c.cc, country: COUNTRY_NAMES[c.cc].en } : null; }
async function openBoardSearch(key) {
  const kw = $('#sKeyword').value;
  if (!kw) { status('#searchStatus', t('kwEmpty')); return; }
  const urls = buildSearchUrls(kw, boardLoc($('#sLocation').value), toEnglish(kw, state.dict));
  if (key === 'jadarat') { try { navigator.clipboard.writeText(kw).catch(() => {}); } catch (_) { /* no clipboard */ } status('#searchStatus', t('jadaratCopied'), 'ok'); }
  else status('#searchStatus', '');
  openTab(urls[key]);
}

function renderBoards() {
  const removed = new Set(state.removedBoards);
  const all = [...state.starterBoards.map((b) => ({ ...b, starter: true })), ...state.customBoards];
  fill($('#boardList'), ...all.filter((b) => !removed.has(`${b.provider}:${b.token}`)).map((b) => h('li', {},
    h('span', { class: 'sname', title: PROVIDERS[b.provider]?.label || b.provider }, sourceMark(b.provider), h('span', { text: `${b.name || b.token} · ${PROVIDERS[b.provider]?.label || b.provider}` })),
    h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('boardRemove')}: ${b.name || b.token}`, title: t('boardRemove'), onclick: async () => {
      if (b.starter) { state.removedBoards.push(`${b.provider}:${b.token}`); await save({ removedBoards: state.removedBoards }); }
      else { state.customBoards = state.customBoards.filter((x) => !(x.provider === b.provider && x.token === b.token)); await save({ customBoards: state.customBoards }); }
      renderBoards();
    } }, icon('trash-2', 15)))));
}

// ---------------- Alerts (saved searches) ----------------
function alertLabel(a) { return `${cityName(a.cityId)}${a.nearby ? ` ${t('withNearby')}` : ''} · ${lastLabel(a.days)}`; }
function renderAlerts() {
  const list = $('#alertsList');
  if (!state.alerts.length) { fill(list, h('li', { class: 'muted', text: t('alertsEmpty') })); return; }
  fill(list, ...state.alerts.map((a) => h('li', {},
    h('span', { text: alertLabel(a) + (a.lastRunAt ? ` · ${t('checkedAgo', { d: ago(a.lastRunAt) })}` : '') }),
    h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('remove')}: ${alertLabel(a)}`, title: t('remove'), onclick: async () => {
      state.alerts = state.alerts.filter((x) => x.id !== a.id); await save({ alerts: state.alerts }); renderAlerts(); toast(t('alertRemoved'));
    } }, icon('trash-2', 15)))));
}
async function saveAlert() {
  const f = readFilters();
  const id = `a${Date.now().toString(36)}`;
  if (state.alerts.some((a) => a.cityId === f.cityId && !!a.nearby === f.nearby && a.days === f.days)) { toast(t('alertExists')); return; }
  const seen = currentResults().map((j) => j.id || j.url).slice(0, 2000);
  state.alerts.push({ id, cityId: f.cityId, nearby: f.nearby, remote: f.remote, days: f.days, level: f.level, exclude: f.exclude, createdAt: new Date().toISOString(), seen });
  await save({ alerts: state.alerts });
  if (state.settings.dailyNudge === false) { await saveSettings({ dailyNudge: true }); renderSettings(); }
  chrome.runtime.sendMessage({ type: 'alarms-refresh' }).catch(() => {});
  renderAlerts();
  $('#alertsBox').open = true;
  toast(t('alertSaved', { h: state.settings.alertEvery || 12 }));
}

// ---------------- Tracker ----------------
const ST_LABEL = { saved: 'stSaved', applied: 'stApplied', interview: 'stInterview', offer: 'stOffer', rejected: 'stRejected' };
async function saveTracker() { await save({ tracker: state.tracker }); renderTracker(); renderOutreachJobs(); }

function renderTracker() {
  const goal = Number(state.settings.dailyGoal) || 5;
  const today = appliedOn(state.tracker);
  $('#goalText').textContent = t('trGoal', { n: today, g: goal });
  $('#goalBar').style.width = `${Math.min(100, Math.round((today / goal) * 100))}%`;
  const counts = countsByStatus(state.tracker);
  fill($('#trFilters'), ...['all', ...STATUSES].map((s) => h('button', { type: 'button', class: `chip${state.trFilter === s ? ' on' : ''}`, 'aria-pressed': String(state.trFilter === s), onclick: () => { state.trFilter = s; renderTracker(); } },
    icon(s === 'all' ? ic('layers') : STATUS_ICON[s], 14), t(s === 'all' ? 'all' : ST_LABEL[s]), h('span', { class: 'count', text: String(s === 'all' ? state.tracker.length : counts[s] || 0) }))));
  const due = new Set(dueFollowUps(state.tracker).map((j) => j.id));
  const items = state.tracker.filter((j) => state.trFilter === 'all' || j.status === state.trFilter)
    .sort((a, b) => (due.has(b.id) - due.has(a.id)) || STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if (!items.length) { fill($('#trList'), emptyState(ic('inbox'), t('trEmpty'), state.tracker.length ? null : { text: t('bigFind'), onclick: () => switchTab('jobs') })); return; }
  fill($('#trList'), ...items.map((j) => trackerRow(j, due.has(j.id))));
}

function trackerRow(j, isDue) {
  const open = state.trOpen.has(j.id);
  const sel = h('select', { class: 'st-select', 'aria-label': t('statusFor', { role: jobTitle(j) }), onchange: async (e) => { state.tracker = setStatus(state.tracker, j.id, e.target.value, { reminderDays: Number(state.settings.reminderDays) || 0 }); const u = state.tracker.find((x) => x.id === j.id); if (u?.followUpAt) scheduleFollowUp(u); await saveTracker(); renderHome(); } },
    ...STATUSES.map((s) => h('option', { value: s, text: t(ST_LABEL[s]), selected: s === j.status })));
  const bodyId = `tr-body-${j.id}`;
  const hasScore = j.matchScore !== '' && j.matchScore !== undefined && j.matchScore !== null;
  const metaParts = [mi(ic('building-2'), j.company, t('company')), mi(ic('map-pin'), displayLocation(j.location, getLang()), t('place')), hasScore ? mi(ic('target'), `${j.matchScore}%`, t('match')) : null].filter(Boolean);
  const li = h('li', { class: `card trow st-${j.status}` },
    h('div', { class: 'tr-head' },
      h('button', { type: 'button', class: 'tr-main', 'aria-expanded': String(open), 'aria-controls': bodyId, onclick: () => { if (state.trOpen.has(j.id)) state.trOpen.delete(j.id); else state.trOpen.add(j.id); renderTracker(); } },
        h('span', { class: 'title' }, h('span', { class: `st-ic st-${j.status}`, title: t(ST_LABEL[j.status] || 'stSaved') }, icon(STATUS_ICON[j.status] || ic('bookmark'), 14)), isDue ? h('span', { class: 'due-dot', title: t('dueNow') }) : null, h('span', { class: 't', dir: 'auto', text: jobTitle(j) })),
        metaParts.length ? h('span', { class: 'meta' }, ...metaParts) : h('span', { class: 'meta', text: t('noCompany') })),
      sel));
  if (!open) return li;
  const follow = h('input', { type: 'date', value: (j.followUpAt || '').slice(0, 10), 'aria-label': t('trFollow') });
  const notes = h('textarea', { rows: '2', placeholder: t('trNotes'), 'aria-label': t('trNotes'), dir: 'auto', onchange: async (e) => { state.tracker = updateJob(state.tracker, j.id, { notes: e.target.value }); await save({ tracker: state.tracker }); toast(t('saved')); } });
  notes.value = j.notes || '';
  li.append(h('div', { class: 'tr-body', id: bodyId },
    h('div', { class: 'tr-line' }, mi(ic('bookmark'), fmtDate(j.savedAt), t('stSaved')), j.appliedAt ? mi(ic('send'), fmtDate(j.appliedAt), t('stApplied')) : null),
    h('div', { class: 'tr-line' }, h('span', { class: 'mi', title: t('trFollow') }, icon('alarm-clock', 13), h('span', { text: t('trFollow') })), follow,
      h('button', { type: 'button', class: 'small', onclick: async () => {
        if (!follow.value) { follow.focus(); return; }
        const when = new Date(`${follow.value}T09:00:00`).toISOString();
        state.tracker = updateJob(state.tracker, j.id, { followUpAt: when, notifiedAt: '', followUpDone: false });
        scheduleFollowUp({ ...j, followUpAt: when });
        await saveTracker();
        toast(t('trReminderSet', { d: fmtDate(when) }));
      } }, icon('bell', 14), t('trRemind'))),
    notes,
    h('div', { class: 'tr-acts' },
      isDue ? h('button', { type: 'button', class: 'primary small', onclick: () => writeTo(j, 'followup') }, icon('mail', 14), t('dueNow')) : null,
      j.url ? h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('open')}: ${jobTitle(j)}`, title: t('open'), onclick: () => openTab(j.url) }, icon('external-link', 16)) : null,
      h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('applyKit')}: ${jobTitle(j)}`, title: t('applyKit'), onclick: () => openKit(j) }, icon('file-check', 16)),
      h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('trEmail')}: ${jobTitle(j)}`, title: t('trEmail'), onclick: () => writeTo(j, j.status === 'interview' ? 'thankyou' : j.status === 'applied' ? 'followup' : 'application') }, icon('mail', 16)),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'icon sm danger', 'aria-label': `${t('trDelete')}: ${jobTitle(j)}`, title: t('trDelete'), onclick: async () => {
        if (!(await confirmSheet(t('trDelete'), t('trConfirmDelete'), t('trDelete'), true))) return;
        state.tracker = removeJob(state.tracker, j.id); await saveTracker(); renderHome(); toast(t('deleted'));
      } }, icon('trash-2', 16)))));
  return li;
}

/** For a hiring post the "title" is the post text: use the matched role instead in messages. */
function roleOf(j) { return j.source === 'social' ? { ...j, title: j.match?.keywordHits?.[0] || j.title.slice(0, 60) } : j; }

function writeTo(j, template) {
  switchTab('outreach');
  $('#orJob').value = j.id;
  onOutreachJobChange();
  $('#orTemplate').value = template;
  regenOutreach();
}

/** The dashboard asks for a message (e.g. "Write" on a follow-up): open Messages with that job and template. */
async function handleOutreachRequest(req) {
  if (!req || !req.jobId) return;
  await save({ outreachRequest: null });
  const { tracker = [] } = await load(['tracker']);
  state.tracker = tracker;
  renderOutreachJobs();
  const j = state.tracker.find((x) => x.id === req.jobId);
  if (j) writeTo(j, req.template || 'followup');
}

function scheduleFollowUp(job) {
  if (!job.followUpAt) return;
  chrome.runtime.sendMessage({ type: 'schedule-followup', id: job.id, when: job.followUpAt }).catch(() => {});
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------- Outreach + sending ----------------
function renderOutreachJobs() {
  const sel = $('#orJob');
  const prev = sel.value;
  fill(sel, h('option', { value: '', text: t('orManual') }), ...state.tracker.map((j) => h('option', { value: j.id, text: `${jobTitle(j)}${j.company ? `, ${j.company}` : ''}` })));
  if (prev && state.tracker.some((j) => j.id === prev)) sel.value = prev;
  if (!$('#orLang').dataset.touched) $('#orLang').value = getLang();
  $('#orMyWa').value = state.settings.myWhatsapp || '';
}

function onOutreachJobChange() {
  const j = state.tracker.find((x) => x.id === $('#orJob').value);
  if (j) {
    $('#orCompany').value = j.company || '';
    $('#orRole').value = j.title || '';
    $('#orRecipient').value = j.contactName || '';
    $('#orEmail').value = j.contactEmail || '';
    $('#orPhone').value = j.contactPhone || '';
  }
}
function outreachJob() { return { company: $('#orCompany').value.trim(), title: $('#orRole').value.trim(), url: state.tracker.find((x) => x.id === $('#orJob').value)?.url || '' }; }

function regenOutreach() {
  const r = renderTemplate($('#orTemplate').value, $('#orLang').value, state.profile, outreachJob(), $('#orRecipient').value.trim(), state.templates);
  $('#orSubject').value = r.subject;
  $('#orBody').value = r.body;
  $('#orBody').dir = $('#orLang').value === 'ar' ? 'rtl' : 'ltr';
  $('#orSubject').dir = $('#orBody').dir;
}

async function rememberContact() {
  const id = $('#orJob').value;
  if (!id) return;
  state.tracker = updateJob(state.tracker, id, { contactName: $('#orRecipient').value.trim(), contactEmail: $('#orEmail').value.trim(), contactPhone: $('#orPhone').value.trim() });
  await save({ tracker: state.tracker });
}

/** After a message went out from Messages: keep the recipient on the tracker entry and stamp when and how. */
async function noteSent(id, via) {
  if (!id || !state.tracker.some((j) => j.id === id)) return;
  await rememberContact();
  state.tracker = updateJob(state.tracker, id, { lastContactAt: new Date().toISOString(), lastContactVia: via });
  await saveTracker();
}

async function refreshChannels() {
  $('#waState').textContent = t('checking');
  $('#gmState').textContent = t('checking');
  chrome.runtime.sendMessage({ type: 'wa-status', open: false }).then((r) => {
    const st = r?.state || 'none';
    $('#waState').textContent = t(`wa_${st}`);
    $('#waState').dataset.state = st;
    $('#waLink span').textContent = st === 'ready' ? t('waOpen') : t('waLink');
  }).catch(() => { $('#waState').textContent = t('wa_none'); });
  chrome.runtime.sendMessage({ type: 'gmail-status' }).then((r) => {
    const st = r?.state || 'unknown';
    $('#gmState').textContent = st === 'ready' ? (r.email || t('gm_ready')) : t(`gm_${st}`);
    $('#gmState').dataset.state = st;
    $('#gmOpen span').textContent = st === 'ready' ? t('gmCheck') : t('gmSignIn');
  }).catch(() => { $('#gmState').textContent = t('gm_unknown'); });
}

async function cvAttachment() { const { cvFile } = await load(['cvFile']); return cvFile && cvFile.base64 ? cvFile : null; }

/** Confirm, then send one email from the user's Gmail (web compose in a background tab), CV attached when chosen. */
async function sendGmail({ to, subject, body, attach = true, statusSel }) {
  to = String(to || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { status(statusSel, t('needEmail'), 'err'); return false; }
  const cv = attach ? await cvAttachment() : null;
  const go = await openSheet({ title: t('sendConfirmGmail'), body: [sheetLine(t('to'), to), sheetLine(t('orSubject'), subject), h('pre', { class: 'preview', dir: 'auto', text: body.slice(0, 600) }), sheetLine(t('attachment'), cv ? cv.name : attach ? t('noCvSaved') : t('none'))],
    actions: [{ id: 'cancel', text: t('cancel'), value: false }, { id: 'send', text: t('send'), primary: true, value: true }] });
  if (go !== true) return false;
  status(statusSel, t('sending'));
  const r = await chrome.runtime.sendMessage({ type: 'gmail-send', to, subject, body, attach: !!cv }).catch((e) => ({ ok: false, error: e.message }));
  if (r && r.ok) { status(statusSel, r.unverified ? t('sentUnverified') : t('sentGmail'), 'ok'); toast(t('sentGmail')); return true; }
  if (r && r.error === 'signin') {
    status(statusSel, t('gmNeedSignIn'), 'err');
    openSheet({ title: t('gmSignIn'), body: [h('p', { text: t('gmNeedSignIn') })], actions: [{ id: 'ok', text: t('close'), primary: true }] });
  } else status(statusSel, t('sendFailed', { e: t(`sendErr_${r?.error}`) !== `sendErr_${r?.error}` ? t(`sendErr_${r?.error}`) : r?.error || '' }), 'err');
  return false;
}

/** Confirm, then send one WhatsApp message through WhatsApp Web (linked once with its QR code). */
async function sendWhatsApp({ phone, text, statusSel }) {
  const num = waNumber(phone);
  if (!num) { status(statusSel, t('needPhone'), 'err'); return false; }
  const go = await openSheet({ title: t('sendConfirmWa'), body: [sheetLine(t('to'), `+${num}`), h('pre', { class: 'preview', dir: 'auto', text: text.slice(0, 700) })],
    actions: [{ id: 'cancel', text: t('cancel'), value: false }, { id: 'send', text: t('send'), primary: true, value: true }] });
  if (go !== true) return false;
  status(statusSel, t('sending'));
  let r = await chrome.runtime.sendMessage({ type: 'wa-send', phone: num, text }).catch((e) => ({ ok: false, error: e.message }));
  if (r && r.state === 'qr') {
    const again = await openSheet({ title: t('waLinkTitle'), body: [h('p', { text: t('waLinkText') })], actions: [
      { id: 'show', text: t('waShowQr'), onclick: async () => { await chrome.runtime.sendMessage({ type: 'wa-link' }); return true; } },
      { id: 'retry', text: t('waLinkedSend'), primary: true, value: true }] });
    if (again === true) r = await chrome.runtime.sendMessage({ type: 'wa-send', phone: num, text }).catch((e) => ({ ok: false, error: e.message }));
  }
  if (r && r.ok) { status(statusSel, t('sentWa'), 'ok'); toast(t('sentWa')); return true; }
  status(statusSel, r?.state === 'qr' ? t('waLinkText') : t('sendFailed', { e: t(`sendErr_${r?.error}`) !== `sendErr_${r?.error}` ? t(`sendErr_${r?.error}`) : r?.error || '' }), 'err');
  return false;
}

// ---------------- AI ----------------
function router() { return createRouter({ providers: enabledProviders(state.settings), store: chromeUsageStore }); }
async function aiRun(task) { return router().run(task); }

async function refreshAiOk() {
  const ps = enabledProviders(state.settings);
  let ok = ps.some((p) => p.id !== CHROME_AI_ID);
  if (!ok && state.settings.aiChrome !== false) ok = ['available', 'downloadable', 'downloading'].includes(await chromeAiStatus('en'));
  state.aiOk = ok;
  return ok;
}

/** AI buttons are never dead: without a key they explain where to add one. */
async function needAi() {
  if (state.aiOk) return true;
  await openSheet({ title: t('aiNeedTitle'), body: [h('p', { text: t('aiNeedText') })], actions: [{ id: 'later', text: t('later') }, { id: 'go', text: t('aiNeedGo'), primary: true, onclick: () => { switchTab('settings'); setTimeout(() => $('#aiKey').focus(), 50); } }] });
  return false;
}
const aiErr = (e) => (e && e.tried ? e.tried.map((x) => `${x.id}: ${x.error || x.skipped}`).join(', ') : (e && e.message) || String(e));

async function saveAiKey() {
  const key = $('#aiKey').value.trim();
  if (!key) { status('#aiKeyStatus', t('aiKeyEmpty')); $('#aiKey').focus(); return; }
  const guess = detectProvider(key);
  status('#aiKeyStatus', guess.length ? t('aiKeyChecking', { p: KEY_PROVIDERS[guess[0]].label }) : t('aiKeyChecking', { p: '' }));
  $('#aiKeySave').disabled = true;
  const r = await validateKey(key);
  $('#aiKeySave').disabled = false;
  if (!r.ok) { status('#aiKeyStatus', t(`aiKey_${r.reason}`), 'err'); return; }
  await saveSettings({ aiKey: { key, provider: r.provider, model: r.model, baseUrl: r.baseUrl, label: r.label, checkedAt: new Date().toISOString() } });
  $('#aiKey').value = '';
  await refreshAiOk();
  renderAiKey();
  toast(t('aiKeySaved'));
}

function renderAiKey() {
  const k = state.settings.aiKey;
  $('#aiKey').placeholder = k ? maskKey(k.key) : t('aiKeyPh');
  $('#aiKeyRemove').hidden = !k;
  $('#aiKeyGet').hidden = !!k;
  status('#aiKeyStatus', k ? t('aiKeyOk', { p: k.label || KEY_PROVIDERS[k.provider]?.label || k.provider, m: k.model }) : '', k ? 'ok' : '');
}

function renderProviders(usage) {
  const list = state.settings.aiProviders || [];
  const u = usage || {};
  fill($('#aiProviders'), ...PROVIDER_PRESETS.map((pre) => {
    const cur = list.find((x) => x.id === pre.id) || { id: pre.id, enabled: false, apiKey: '', model: '', baseUrl: '' };
    const meta = [];
    if (u.counts && u.counts[pre.id]) meta.push(t('aiUsage', { n: u.counts[pre.id] }));
    if (u.lastError && u.lastError[pre.id]) { const kind = String(u.lastError[pre.id]).split(':')[0]; meta.push(t(`aiErr_${kind}`) !== `aiErr_${kind}` ? t(`aiErr_${kind}`) : kind); }
    const dl = `models-${pre.id}`;
    return h('div', { class: 'prov', dataset: { prov: pre.id } },
      h('div', { class: 'head' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', class: 'p-en', checked: !!cur.enabled }), h('span', { text: pre.label }))),
      h('div', { class: 'grid' },
        h('label', {}, h('span', { text: t('aiKeyFor') }), h('input', { type: 'password', class: 'p-key', dir: 'ltr', autocomplete: 'off', value: cur.apiKey || '' })),
        h('label', {}, h('span', { text: t('aiModelFor') }), h('input', { class: 'p-model', dir: 'ltr', list: dl, placeholder: pre.model, value: cur.model || '' }), h('datalist', { id: dl }, ...pre.models.map((m) => h('option', { value: m })))),
        pre.id === 'custom' ? h('label', { class: 'full' }, h('span', { text: t('aiBaseFor') }), h('input', { class: 'p-base', type: 'url', dir: 'ltr', placeholder: 'https://…/v1', value: cur.baseUrl || '' })) : null),
      meta.length ? h('div', { class: 'meta', dir: 'auto', text: meta.join(' · ') }) : null);
  }));
}

async function readProviders() {
  const aiProviders = $$('#aiProviders .prov').map((el) => ({
    id: el.dataset.prov, enabled: $('.p-en', el).checked, apiKey: $('.p-key', el).value.trim(), model: $('.p-model', el).value.trim(), baseUrl: $('.p-base', el) ? $('.p-base', el).value.trim() : '',
  })).filter((x) => x.enabled || x.apiKey);
  await saveSettings({ aiProviders, aiChrome: $('#aiChrome').checked });
  refreshAiOk();
}

// ---------------- Settings ----------------
function renderSettings() {
  const s = state.settings;
  $('#stLang').value = getLang();
  $('#stTheme').value = s.theme;
  $('#stGoal').value = s.dailyGoal;
  $('#stReminder').value = s.reminderDays;
  $('#stOverwrite').checked = !!s.overwrite;
  $('#stNudge').checked = s.dailyNudge !== false;
  $$('#stLocalGroup [data-src]').forEach((el) => { el.checked = state.search.sources[el.dataset.src] ?? DEFAULT_SEARCH.sources[el.dataset.src]; });
  $('#stLocalWarmup').checked = s.localWarmup !== false;
  $('#stEvery').value = String(s.alertEvery || 12);
  $('#stEvery').disabled = s.dailyNudge === false;
  $('#ansCapture').value = s.captureAnswers || 'ask';
  $('#aiChrome').checked = s.aiChrome !== false;
  renderAiKey();
  chromeUsageStore.get().then((u) => renderProviders(u)).catch(() => renderProviders());
  chromeAiStatus('en').then((st) => { $('#aiChromeStatus').textContent = t(`aiStatus_${st}`); }).catch(() => {});
  load(['lastAlertRun']).then(({ lastAlertRun }) => { if (lastAlertRun && !$('#nudgeStatus').textContent) $('#nudgeStatus').textContent = t('lastChecked', { d: ago(lastAlertRun.at) }); });
}

// ---------------- Fill + current page ----------------
function tabKind(tab) {
  if (!tab || !tab.url) return 'none';
  if (!/^https?:/.test(tab.url)) return 'none';
  if (isBlockedUrl(tab.url)) return 'board';
  return 'page';
}

/** Home reflects the active tab: Fill only where it can work (no red errors), and "Save this job" on job pages. */
async function refreshActiveTab() {
  const tab = await getActiveTab().catch(() => null);
  const kind = tabKind(tab);
  const fillable = kind === 'page';
  $('#bigFill').disabled = !fillable;
  $('#fillHint').hidden = fillable;
  $('#fillHint').textContent = kind === 'board' ? t('fillHintBoard') : t('fillHintNone');
  $('#autoStep').disabled = !fillable;
  $('#homeGrant').hidden = true;
  state.page = null;
  $('#pageCard').hidden = true;
  if (!tab || !/^https:/.test(tab.url || '')) return;
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJobFromPage });
    const job = r && r.result;
    if (job && job.title) {
      state.page = { ...job, tabId: tab.id, source: 'page' };
      $('#pageTitle').textContent = [job.title, job.company].filter(Boolean).join(' · ');
      const dup = findDuplicate(state.tracker, job, { includeSaved: true });
      $('#pageDup').hidden = !dup;
      if (dup) $('#pageDup').textContent = dup.status === 'saved' ? t('dupSavedOn', { d: fmtDate(dup.savedAt) }) : t('dupAppliedOn', { d: fmtDate(dup.appliedAt || dup.updatedAt) });
      const tracked = isTracked(state.tracker, job.url);
      $('#pageSaveLabel').textContent = tracked ? t('savedTracker') : t('saveTracker');
      $('#pageSave').disabled = tracked;
      $('#pageCard').hidden = false;
    }
  } catch (_) { /* page not readable (e.g. Chrome Web Store) */ }
}

async function doFill() {
  const p = state.profile;
  if (!p || (!p.email && !p.name)) { status('#homeStatus', t('fillNoProfile')); return; }
  const tab = await getActiveTab();
  if (tabKind(tab) !== 'page') { refreshActiveTab(); return; }
  const l = getLang();
  status('#homeStatus', t('filling'));
  const res = await fillTab(tab, p, {
    lang: l, overwrite: state.settings.overwrite, answers: state.answers, capture: state.settings.captureAnswers || 'ask', watch: $('#autoStep').checked, toastStep: t('toastStep', {}, l),
    toast: t('toastFilled', {}, l), toastNone: t('fillNone', {}, l), toastBlocked: t('fillBlocked', {}, l),
  });
  showFillResult(res, tab);
}

function showFillResult(res, tab) {
  if (res.ok) { status('#homeStatus', res.filled ? t('fillDone', { n: res.filled }) : t('fillNone'), res.filled ? 'ok' : ''); return; }
  status('#homeStatus', res.blocked ? t('fillHintBoard') : res.noAccess ? t('fillNoAccess') : '');
  $('#homeGrant').hidden = !res.noAccess || !tab;
  state.pendingOrigin = res.noAccess && tab ? tab.url : null;
}

async function grantAndFill() {
  if (!state.pendingOrigin) return;
  try { const u = new URL(state.pendingOrigin); const ok = await chrome.permissions.request({ origins: [`${u.origin}/*`] }); if (ok) { $('#homeGrant').hidden = true; doFill(); } } catch (_) { /* declined */ }
}

async function refreshAutoStep() {
  try {
    const tab = await getActiveTab();
    if (!tab) return;
    const r = await chrome.runtime.sendMessage({ type: 'autostep-get', tabId: tab.id });
    $('#autoStep').checked = !!(r && r.on);
  } catch (_) { /* service worker asleep */ }
}

async function toggleAutoStep(on) {
  const tab = await getActiveTab();
  if (!tab || tabKind(tab) !== 'page') { $('#autoStep').checked = false; refreshActiveTab(); return; }
  if (on && (!state.profile || (!state.profile.email && !state.profile.name))) { $('#autoStep').checked = false; status('#homeStatus', t('fillNoProfile')); return; }
  const r = await chrome.runtime.sendMessage({ type: 'autostep-set', tabId: tab.id, on });
  if (on && !(r && r.on)) { $('#autoStep').checked = false; showFillResult(r || { ok: false }, tab); return; }
  status('#homeStatus', on ? [t('autoStepOn'), r.filled ? t('fillDone', { n: r.filled }) : ''].filter(Boolean).join(' ') : t('autoStepOff'), on ? 'ok' : '');
}

async function doAiDrafts() {
  if (!(await needAi())) return;
  const tab = await getActiveTab();
  if (tabKind(tab) !== 'page') { status('#homeStatus', t('fillHintNone')); return; }
  const r = await openQuestions(tab, 5);
  if (!r.ok) { showFillResult(r, tab); return; }
  if (!r.questions.length) { status('#homeStatus', t('aiDraftsNone')); return; }
  status('#homeStatus', t('orAiWorking'));
  let n = 0, lastErr = null;
  for (const q of r.questions) {
    try {
      const out = await router().run(TASKS.answer(state.profile, q.q, hasArabic(q.q) ? 'ar' : 'en'));
      if (await putDraft(tab.id, q.frameId, q.id, out.text, getLang())) n++;
    } catch (e) { lastErr = e; if (e.kind === 'exhausted' || e.kind === 'none') break; }
  }
  status('#homeStatus', n ? t('aiDraftsDone', { n }) : t('stAiFail', { e: aiErr(lastErr) }), n ? 'ok' : 'err');
}

// ---------------- Home ----------------
function renderHome() {
  if (!$('#home')) return;
  const first = (state.profile.firstName || (state.profile.name || '').split(/\s+/)[0] || '').trim();
  $('#homeHello').textContent = first ? t('homeHello', { name: first }) : t('homeHelloAnon');
  const due = dueFollowUps(state.tracker).length;
  $('#bigTrackSub').textContent = state.tracker.length ? (due ? t('bigTrackSub', { n: state.tracker.length, d: due }) : String(state.tracker.length)) : '';
  const n = currentResults().length;
  $('#bigFindSub').textContent = n ? String(n) : '';
  $('#detailsCard').hidden = !(state.onboardingDone && !(state.profile.name && state.profile.phone && state.profile.email));
  const p = state.profile;
  $('#genderAsk').hidden = !(p.name && !effectiveGender(p));
}

// ---------------- Job detail ----------------
function openJob(job, from) {
  state.job = job;
  state.jobFrom = from;
  state.insTab = 'gap';
  renderJobView();
  showView('job');
  $('#jvKit').focus({ preventScroll: true });
  loadInsights(job);
}

function renderJobView() {
  const j = state.job;
  if (!j) return;
  const lang = getLang();
  const s = j.match?.score ?? 0;
  $('#jvTitle').textContent = jobTitle(j);
  fill($('#jvMeta'), mi(ic('building-2'), j.company, t('company')), mi(j.match?.where === 'remote' ? ic('globe') : ic('map-pin'), (j.match?.where === 'unclear' ? t('locUnclear') : displayLocation(j.location, lang, { remote: j.match?.where === 'remote' }) || j.location), t('place')));
  $('#jvScore').textContent = `${s}%`;
  $('#jvScore').className = `score${jobScoreClass(s)}`;
  $('#jvScore').title = t('match');
  const src = sourceLabel(j.source);
  const also = (j.alsoOn || []).slice(0, 3);
  fill($('#jvSrc'), src ? h('span', { class: 'sname', title: t('source') }, sourceMark(j.source), h('span', { text: src })) : null, j.date ? mi(ic('clock'), ago(j.date), t('posted'), 'age') : null,
    also.length ? h('span', { class: 'also', title: `${t('alsoOnShort')}: ${also.map(sourceLabel).join(', ')}` }, h('span', { class: 'vh', text: `${t('alsoOnShort')}: ${also.map(sourceLabel).join(', ')}` }), ...also.map((x) => sourceMark(x, sourceLabel(x)))) : null);
  const dup = findDuplicate(state.tracker, j);
  $('#jvDup').hidden = !dup;
  if (dup) $('#jvDup').textContent = t('dupAppliedOn', { d: fmtDate(dup.appliedAt || dup.updatedAt) });
  const sal = salaryHint(j);
  $('#jvSalary').hidden = !sal;
  if (sal) fill($('#jvSalary'), mi(ic('banknote'), sal, t('salary')));
  const tags = [...new Set([...(j.match?.keywordHits || []), ...(j.match?.skills || [])])].slice(0, 6);
  fill($('#jvTags'), ...tags.map((x) => h('span', { class: 'tag', dir: 'auto', text: x })));
  $('#jvTags').hidden = !tags.length;
  const tracked = isTracked(state.tracker, j.url);
  $('#jvSave').setAttribute('aria-pressed', String(tracked));
  $('#jvSaveLabel').textContent = tracked ? t('savedTracker') : t('saveTracker');
  $('#jvSave use')?.setAttribute('href', `#i-${tracked ? ic('bookmark-check') : ic('bookmark')}`);
  const contact = j.contact && (j.contact.phones?.length || j.contact.emails?.length);
  $('#jvContact').hidden = !contact;
  $('#jvApply').hidden = !applyLinkOf(j);
  $$('.ins-tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', String((b.id === 'insGapBtn') === (state.insTab !== 'prep'))));
  $('#insGap').hidden = state.insTab === 'prep';
  $('#insPrep').hidden = state.insTab !== 'prep';
}

/** A post's own apply link (Telegram, hiring posts) when it is not the post itself. */
function applyLinkOf(j) {
  const c = j && j.contact;
  const u = (c && (c.links || []).find((x) => /^https:\/\//.test(x))) || (c && /^https:\/\//.test(c.apply || '') ? c.apply : '');
  return u && u.split('#')[0] !== String(j.url || '').split('#')[0] ? u : '';
}

/** Job description text for insights: the posting's own API when there is one, else the page's JobPosting data. */
async function jobDescription(j) {
  if (state.descCache.has(j.url)) return state.descCache.get(j.url);
  let text = j.description || '';
  try {
    if (!text && j.source === 'linkedin') text = await linkedinDescription(j.url);
    const gh = String(j.id || '').match(/^gh:([^:]+):(\d+)/) || String(j.url || '').match(/greenhouse\.io\/([^/?#]+)\/jobs\/(\d+)/);
    if (!text && gh) { const d = await (await fetch(`https://boards-api.greenhouse.io/v1/boards/${gh[1]}/jobs/${gh[2]}`, { credentials: 'omit' })).json(); text = htmlText(htmlText(d.content || '')); }
    const lv = String(j.url || '').match(/jobs\.lever\.co\/([^/?#]+)\/([0-9a-f-]{36})/);
    if (!text && lv) { const d = await (await fetch(`https://api.lever.co/v0/postings/${lv[1]}/${lv[2]}`, { credentials: 'omit' })).json(); text = d.descriptionPlain || htmlText(d.description || ''); }
    if (!text && /^https:/.test(j.url || '') && !['social', 'telegram'].includes(j.source)) {
      const html = await (await fetch(j.url, { credentials: 'omit' })).text();
      const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).find((x) => /JobPosting/.test(x));
      if (ld) { try { const o = JSON.parse(ld.trim()); const jp = [].concat(o['@graph'] || o).find((x) => [].concat(x['@type'] || []).includes('JobPosting')) || o; text = htmlText(htmlText(jp.description || '')); if (!j.salary && jp.baseSalary) j.salary = `${jp.baseSalary.currency || ''} ${jp.baseSalary.value?.minValue ?? jp.baseSalary.value?.value ?? ''}${jp.baseSalary.value?.maxValue ? `–${jp.baseSalary.value.maxValue}` : ''}`.trim(); } catch (_) { /* malformed JSON-LD */ } }
      if (!text) text = htmlText(html).slice(0, 6000);
    }
  } catch (_) { /* offline or blocked: fall back to the snippet */ }
  text = `${text || ''} ${j.snippet || ''}`.trim();
  state.descCache.set(j.url, text);
  return text;
}

async function loadInsights(j) {
  status('#gapStatus', t('gapLoading'));
  fill($('#gapHave')); fill($('#gapMiss'));
  $('#gapSummary').hidden = true; $('#gapUseSummary').hidden = true;
  const desc = await jobDescription(j);
  if (state.job !== j) return;
  const gap = keywordGap(`${j.title}\n${desc}`, state.profile, state.dict);
  state.gap = gap;
  if (!gap.scanned || (!gap.have.length && !gap.missing.length)) status('#gapStatus', t('gapNone'));
  else status('#gapStatus', t('gapSummaryLine', { a: gap.have.length, b: gap.have.length + gap.missing.length }));
  fill($('#gapHave'), ...(gap.have.length ? [h('span', { class: 'chip-label', text: t('gapHave') })] : []), ...gap.have.map((s) => h('span', { class: 'chip on static', dir: 'auto', text: s })));
  fill($('#gapMiss'), ...(gap.missing.length ? [h('span', { class: 'chip-label', text: t('gapMissing') })] : []), ...gap.missing.map((s) => h('button', { type: 'button', class: 'chip warn', dir: 'auto', title: t('gapAddTip'), text: `+ ${s}`, onclick: async (e) => {
    const chip = e.currentTarget;
    const skills = [...new Set([...(state.profile.skills || []), s])];
    await saveProfile({ ...state.profile, skills }, true); renderProfile();
    chip.className = 'chip on static'; chip.textContent = s; chip.disabled = true;
    toast(t('gapAdded', { s }));
  } })));
  renderPrep(j);
  if (j.salary && !$('#jvSalary').textContent) renderJobView();
}

function renderPrep(j) {
  const qs = interviewQuestions(j, state.profile, { lang: getLang(), gap: state.gap || {}, gender: gender() });
  state.prep = qs;
  fill($('#prepList'), ...qs.map((q) => h('li', { dir: 'auto', text: q })));
}

// ---------------- Apply kit ----------------
async function openKit(job) {
  const lang = getLang();
  const r = kitTrackerEntry(state.tracker, job);
  state.tracker = r.list;
  await save({ tracker: state.tracker });
  scheduleFollowUp(r.entry);
  const kit = buildKit({ ...job, contactName: r.entry.contactName, contactEmail: r.entry.contactEmail }, state.profile, { lang, answers: state.answers });
  state.kit = { ...kit, entryId: r.entry.id };
  $('#kitJob').textContent = [job.title, job.company, displayLocation(job.location, lang)].filter(Boolean).join(' · ');
  $('#kitSaved').textContent = t('kitSaved', { d: KIT_FOLLOWUP_DAYS });
  $('#kitCover').value = kit.coverLetter; $('#kitCover').classList.remove('draft');
  $('#kitTo').value = r.entry.contactEmail || job.contact?.emails?.[0] || '';
  $('#kitSubject').value = renderTemplate('application', lang, state.profile, job, r.entry.contactName || '').subject;
  $('#kitBody').value = kit.coverLetter;
  const phone = r.entry.contactPhone || job.contact?.phones?.[0] || '';
  $('#kitWa').hidden = !phone;
  $('#kitWa').dataset.phone = phone;
  fill($('#kitQs'), ...kit.questions.map((x) => {
    const ta = h('textarea', { rows: '3', dir: 'auto', 'aria-label': x.q });
    ta.value = x.a;
    const src = h('span', { class: 'src', text: x.source === 'saved' ? t('kitFromSaved') : t('kitTemplate') });
    const box = h('div', { class: 'kq', dataset: { key: x.key } }, h('div', { class: 'q', dir: 'auto', text: x.q }), ta,
      h('div', { class: 'row wrap' }, src, h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'ghost small', text: t('kitImprove'), onclick: async (e) => {
          if (!(await needAi())) return;
          const b = e.currentTarget; b.disabled = true; status('#kitStatus', t('orAiWorking'));
          try { const out = await aiRun(TASKS.answer(state.profile, x.q, lang, job)); ta.value = out.text; box.classList.add('draft'); src.textContent = t('kitDraft'); status('#kitStatus', ''); }
          catch (err) { status('#kitStatus', t('stAiFail', { e: aiErr(err) }), 'err'); }
          b.disabled = false;
        } }),
        h('button', { type: 'button', class: 'ghost small', text: t('kitSaveAnswer'), onclick: async () => { await saveAnswer(x.q, ta.value, '#kitStatus'); } })));
    return box;
  }));
  status('#kitStatus', '');
  state.kitFrom = state.view === 'kit' ? state.kitFrom : state.view;
  showView('kit');
}

function closeKit() {
  const back = state.kitFrom || 'home';
  renderTracker();
  if (back === 'job') { showView('job'); renderJobView(); }
  else if (back === 'tab') switchTab(state.tab);
  else showView('home');
}

// ---------------- Answers ----------------
async function saveAnswer(q, a, statusSel = '#ansStatus') {
  const r = upsertAnswer(state.answers, { q, a, source: 'user' });
  if (!r.item) { status(statusSel, t('ansRejected'), 'err'); return false; }
  state.answers = r.list;
  await save({ answers: state.answers });
  status(statusSel, r.updated ? t('ansUpdated') : t('ansSaved'), 'ok');
  renderAnswers();
  return true;
}

function renderAnswers() {
  if (!$('#ansList')) return;
  const lang = getLang();
  const have = new Set(state.answers.map((x) => norm(x.q)));
  fill($('#ansCommon'), ...COMMON_QUESTIONS[lang === 'ar' ? 'ar' : 'en'].filter((q) => !have.has(norm(q))).map((q) => h('button', { type: 'button', class: 'chip', dir: 'auto', text: q, onclick: (e) => { $('#ansQ').value = q; $('#ansQ').removeAttribute('aria-invalid'); document.querySelectorAll('#ansCommon .chip').forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget))); $('#ansA').focus(); } })));
  if (!state.answers.length) { fill($('#ansList'), emptyState(ic('message-square-text'), t('ansEmpty'))); return; }
  fill($('#ansList'), ...state.answers.map((x) => {
    const ta = h('textarea', { rows: '2', dir: 'auto', 'aria-label': x.q, onchange: async (e) => { state.answers = editAnswer(state.answers, x.id, { a: e.target.value }); await save({ answers: state.answers }); status('#ansStatus', t('ansUpdated'), 'ok'); } });
    ta.value = x.a;
    return h('li', { class: 'card ans' },
      h('div', { class: 'title' }, h('span', { class: 'q', dir: 'auto', text: x.q }),
        h('button', { type: 'button', class: 'icon sm danger', 'aria-label': `${t('ansDelete')}: ${x.q}`, title: t('ansDelete'), onclick: async () => { state.answers = removeAnswer(state.answers, x.id); await save({ answers: state.answers }); renderAnswers(); toast(t('deleted')); } }, icon('trash-2', 15))),
      ta,
      x.uses ? h('div', { class: 'meta', text: t('ansUses', { n: x.uses }) }) : null);
  }));
}

// ---------------- Tour ----------------
const TOUR = [
  { tab: 'jobs', target: '#jobsList > li:nth-child(-n+3)', title: 'tour1T', text: 'tour1B' },
  { tab: 'jobs', target: '#filterBtn', title: 'tour2T', text: 'tour2B' },
  { tab: 'jobs', target: '#jobsList > li:first-child', title: 'tour3T', text: 'tour3B' },
  { tab: 'tracker', target: '.tabs [data-tab="tracker"]', title: 'tour4T', text: 'tour4B' },
  { tab: 'settings', target: '.ai-key', title: 'tour5T', text: 'tour5B' },
];
function startTour() {
  if (state.view === 'wizard') return;
  state.tourStep = 0;
  $('#tour').hidden = false;
  showTourStep();
}
function showTourStep() {
  const i = state.tourStep;
  const st = TOUR[i];
  switchTab(st.tab);
  window.scrollTo(0, 0);
  placeSpot(st.target);
  $('#tourStep').textContent = t('tourStepN', { n: i + 1, total: TOUR.length });
  $('#tourTitle').textContent = t(st.title);
  $('#tourText').textContent = t(st.text);
  $('#tourPrev').hidden = i === 0;
  $('#tourNextLabel').textContent = i === TOUR.length - 1 ? t('tourDone') : t('tourNext');
  $('#tourNext .ic').style.display = i === TOUR.length - 1 ? 'none' : '';
  $('#tourNext').focus();
}
/** Spotlight: a ring around the target(s) with the rest of the panel dimmed (the target itself is not moved). */
function placeSpot(sel) {
  const els = $$(sel).filter((e) => e.offsetParent || e.getClientRects().length);
  const spot = $('#tourSpot');
  if (!els.length) { spot.style.cssText = 'inset:0;width:0;height:0;'; return; }
  const rs = els.map((e) => e.getBoundingClientRect());
  const top = Math.max(4, Math.min(...rs.map((r) => r.top)) - 4), left = Math.max(4, Math.min(...rs.map((r) => r.left)) - 4);
  const bottom = Math.min(innerHeight - 4, Math.max(...rs.map((r) => r.bottom)) + 4), right = Math.min(innerWidth - 4, Math.max(...rs.map((r) => r.right)) + 4);
  spot.style.cssText = `top:${top}px;left:${left}px;width:${Math.max(0, right - left)}px;height:${Math.max(0, bottom - top)}px;`;
}
async function endTour() {
  $('#tour').hidden = true;
  state.tourDone = true;
  await save({ tourDone: true });
  switchTab('jobs');
}

// ---------------- Wiring ----------------
function wire() {
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $$('[data-back]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.back)));
  $('#menuBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  $('#menu').addEventListener('click', (e) => { if (e.target.closest('[role=menuitem]')) closeMenu(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#sheet').hidden) { closeSheet(false); return; }
      if (!$('#tour').hidden) { endTour(); return; }
      if (!$('#menu').hidden) { closeMenu(); $('#menuBtn').focus(); return; }
    }
    if (!$('#menu').hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const items = $$('#menu [role=menuitem]');
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  $('#sheet').addEventListener('click', (e) => { if (e.target.closest('[data-sheet-close]')) closeSheet(false); });
  $('#langToggle').addEventListener('click', async () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); await saveSettings({ lang: getLang() }); renderAll(); });
  $('#themeToggle').addEventListener('click', async () => { const dark = document.documentElement.dataset.theme === 'dark'; await saveSettings({ theme: dark ? 'light' : 'dark' }); applyTheme(); renderSettings(); });
  $('#tourBtn').addEventListener('click', () => startTour());
  $('#dashBtn').addEventListener('click', openDashboard);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  // tour
  $('#tourNext').addEventListener('click', () => { if (state.tourStep >= TOUR.length - 1) endTour(); else { state.tourStep++; showTourStep(); } });
  $('#tourPrev').addEventListener('click', () => { if (state.tourStep > 0) { state.tourStep--; showTourStep(); } });
  $('#tourSkip').addEventListener('click', endTour);

  // first run
  $$('[data-ob-lang]').forEach((b) => b.addEventListener('click', async () => { setLang(b.dataset.obLang); await saveSettings({ lang: b.dataset.obLang }); renderAll(); wzGo(state.wzStep || 1); }));
  const wzDrop = $('#wzDrop');
  wzDrop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#wzCv').click(); } });
  wzDrop.addEventListener('dragover', (e) => { e.preventDefault(); wzDrop.classList.add('over'); });
  wzDrop.addEventListener('dragleave', () => wzDrop.classList.remove('over'));
  wzDrop.addEventListener('drop', (e) => { e.preventDefault(); wzDrop.classList.remove('over'); onWizardCv(e.dataTransfer.files[0]); });
  $('#wzCv').addEventListener('change', (e) => onWizardCv(e.target.files[0]));
  $('#wzLoc').addEventListener('change', (e) => { state.wzLocTouched = true; state.wzLocId = e.target.value; });
  $('#wzGo').addEventListener('click', () => runOneClick());
  $('#wzRetry').addEventListener('click', () => runOneClick({ fromManual: !state.wzParse }));
  $('#wzBack').addEventListener('click', () => wzGo(state.wzParse ? 1 : 3));
  $('#wzNoCv').addEventListener('click', () => { state.wzLocId = $('#wzLoc').value; state.wzParse = null; state.wzFile = null; wzGo(3); });
  $('#wzBack3').addEventListener('click', () => wzGo(1));
  $('#wzRestoreLabel').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#wzRestore').click(); } });
  $('#wzRestore').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { await importAll(JSON.parse(await file.text())); await save({ onboardingDone: true }); status('#wzGoStatus', t('stRestored'), 'ok'); setTimeout(() => location.reload(), 600); }
    catch (_) { status('#wzGoStatus', t('restoreBad'), 'err'); }
    e.target.value = '';
  });
  $('#wzSkip').addEventListener('click', async () => { await finishWizard(); await saveSearch({ cityId: $('#wzLoc').value === NO_CITY ? '' : $('#wzLoc').value }); switchTab('home'); });
  $('#wzNext3').addEventListener('click', async () => {
    const name = $('#wzName').value.trim();
    if (!name) { status('#wzStatus3', t('wzNeedName'), 'err'); $('#wzName').focus(); return; }
    if (!state.wzFamilies.size) { status('#wzStatus3', t('ocNeedFamily'), 'err'); return; }
    status('#wzStatus3', '');
    const parts = name.split(/\s+/);
    await saveProfile({ ...state.profile, name, firstName: parts[0], lastName: parts.slice(1).join(' '), phone: $('#wzPhone').value.trim(), email: $('#wzEmail').value.trim() }, true);
    renderProfile();
    runOneClick({ fromManual: true });
  });

  // home
  $('#bigFind').addEventListener('click', () => { switchTab('jobs'); if (!state.results && !state.jobsCache) doSearch(); });
  $('#bigFill').addEventListener('click', doFill);
  $('#bigTrack').addEventListener('click', () => switchTab('tracker'));
  $('#bigDash').addEventListener('click', openDashboard);
  $('#detailsBtn').addEventListener('click', () => { switchTab('profile'); $('#profileForm').elements[state.profile.name ? (state.profile.phone ? 'email' : 'phone') : 'name']?.focus(); });
  $$('#genderAsk [data-gender], #genderSeg [data-gender]').forEach((b) => b.addEventListener('click', () => setUserGender(b.dataset.gender)));
  $('#autoStep').addEventListener('change', (e) => toggleAutoStep(e.target.checked));
  $('#aiDrafts').addEventListener('click', doAiDrafts);
  $('#homeGrant').addEventListener('click', grantAndFill);
  $('#pageSave').addEventListener('click', async () => { if (!state.page) return; await saveJobToTracker(state.page); refreshActiveTab(); });
  chrome.tabs.onActivated.addListener(() => { refreshAutoStep(); if (state.view === 'home') refreshActiveTab(); });
  chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'complete' && state.view === 'home') refreshActiveTab(); });

  // search
  $('#filterBtn').addEventListener('click', () => toggleFilters());
  $('#fApply').addEventListener('click', async () => { await saveSearch(readFilters()); renderFilters(); toggleFilters(false); doSearch(); });
  $('#fAlert').addEventListener('click', saveAlert);
  $('#fCity').addEventListener('change', () => { const c = cityById($('#fCity').value); $('#fNearby').disabled = !(c && c.near.length); if ($('#fNearby').disabled) $('#fNearby').checked = false; $('#fNearbyLabel').textContent = c && c.near.length ? t('fNearbyCities', { list: c.near.slice(0, 3).map(cityName).join(getLang() === 'ar' ? '، ' : ', ') }) : t('fNearby'); });
  $('#nearbyHint').addEventListener('click', async () => { await saveSearch({ nearby: true }); renderFilters(); doSearch(); });
  $('#sjRefresh').addEventListener('click', () => { state.boardCache.clear(); doSearch(); });
  $('#jobsFilter').addEventListener('input', renderJobs);
  $('#boardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = parseBoardInput($('#boardInput').value);
    if (!b) { status('#boardStatus', t('boardBad'), 'err'); return; }
    if (activeBoards().some((x) => x.provider === b.provider && x.token.toLowerCase() === b.token.toLowerCase())) { status('#boardStatus', t('boardHave')); return; }
    status('#boardStatus', t('checking'));
    const r = await fetchBoard(b);
    if (r.error || !r.jobs.length) { status('#boardStatus', t('boardBad'), 'err'); return; }
    state.customBoards.push(b);
    await save({ customBoards: state.customBoards });
    $('#boardInput').value = '';
    status('#boardStatus', t('boardAdded', { n: r.jobs.length }), 'ok');
    renderBoards();
  });
  $('#boardsReset').addEventListener('click', async () => { state.removedBoards = []; state.customBoards = []; await save({ removedBoards: [], customBoards: [] }); renderBoards(); toast(t('boardsResetDone')); });

  // job detail
  $('#jvBack').addEventListener('click', () => switchTab(state.jobFrom === 'home' ? 'home' : 'jobs'));
  $('#jvKit').addEventListener('click', () => { if (state.job) openKit(state.job); });
  $('#jvOpen').addEventListener('click', () => openTab(state.job?.url));
  $('#jvApply').addEventListener('click', () => { const u = applyLinkOf(state.job); if (u) openTab(u); });
  $('#baytOpen').addEventListener('click', () => openTab('https://www.bayt.com/en/saudi-arabia/jobs/'));
  $('#jvShare').addEventListener('click', () => { if (state.job) openTab(whatsappUrl(jobShareText(state.job, getLang()))); });
  $('#jvSave').addEventListener('click', async () => { if (state.job) { await saveJobToTracker(state.job); renderJobView(); } });
  $('#jvContact').addEventListener('click', async () => {
    const j = state.job;
    if (!j) return;
    const r = addJob(state.tracker, j);
    state.tracker = r.list; await save({ tracker: state.tracker });
    renderOutreachJobs();
    switchTab('outreach');
    $('#orJob').value = r.entry.id;
    onOutreachJobChange();
    $('#orPhone').value = j.contact?.phones?.[0] || $('#orPhone').value;
    $('#orEmail').value = j.contact?.emails?.[0] || $('#orEmail').value;
    $('#orTemplate').value = 'application';
    const role = roleOf(j);
    if (role?.title) $('#orRole').value = role.title;
    if (role?.company && !$('#orCompany').value) $('#orCompany').value = role.company;
    regenOutreach();
    if (j.contact?.phones?.length) $('#orBody').value = recruiterMessage(state.profile, roleOf(j), $('#orLang').value);
  });
  $('#insGapBtn').addEventListener('click', () => { state.insTab = 'gap'; renderJobView(); });
  $('#insPrepBtn').addEventListener('click', () => { state.insTab = 'prep'; renderJobView(); });
  $('#gapTailor').addEventListener('click', async () => {
    if (!state.job || !(await needAi())) return;
    status('#gapStatus', t('orAiWorking'));
    try {
      const desc = await jobDescription(state.job);
      const out = await aiRun(TASKS.tailor(state.profile, { ...state.job, description: desc }, getLang(), state.gap?.missing || []));
      $('#gapSummary').value = out.text; $('#gapSummary').hidden = false; $('#gapUseSummary').hidden = false; status('#gapStatus', t('kitDraft'), 'ok');
    } catch (e) { status('#gapStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#gapUseSummary').addEventListener('click', async () => { await saveProfile({ ...state.profile, summary: $('#gapSummary').value.trim() }, true); renderProfile(); toast(t('summarySaved')); });
  $('#prepAi').addEventListener('click', async () => {
    if (!state.job || !(await needAi())) return;
    status('#prepStatus', t('orAiWorking'));
    try {
      const desc = await jobDescription(state.job);
      const out = await aiRun(TASKS.interview(state.profile, { ...state.job, description: desc }, getLang(), state.gap?.missing || []));
      const extra = out.text.split('\n').map((x) => x.replace(/^\s*\d+[.)-]\s*/, '').trim()).filter((x) => x.length > 8);
      state.prep = [...state.prep, ...extra];
      fill($('#prepList'), ...state.prep.map((q) => h('li', { dir: 'auto', text: q })));
      status('#prepStatus', t('kitDraft'), 'ok');
    } catch (e) { status('#prepStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#prepCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText((state.prep || []).map((q, i) => `${i + 1}. ${q}`).join('\n')); status('#prepStatus', t('kitCopied'), 'ok'); } catch (_) { status('#prepStatus', t('copyFailed')); } });

  // apply kit
  $('#kitClose').addEventListener('click', closeKit);
  $('#kitCoverAi').addEventListener('click', async () => {
    if (!state.kit || !(await needAi())) return;
    status('#kitStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.coverLetter(state.profile, state.kit.job, state.kit.lang)); $('#kitCover').value = out.text; $('#kitBody').value = out.text; $('#kitCover').classList.add('draft'); status('#kitStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#kitStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  const copy = async (text, sel = '#kitStatus') => { try { await navigator.clipboard.writeText(text); status(sel, t('kitCopied'), 'ok'); } catch (_) { status(sel, t('copyFailed')); } };
  $('#kitCoverCopy').addEventListener('click', () => copy($('#kitCover').value));
  $('#kitEmailCopy').addEventListener('click', () => copy(`${$('#kitSubject').value}\n\n${$('#kitBody').value}`));
  $('#kitCopyAll').addEventListener('click', () => { if (!state.kit) return; const k = { ...state.kit, coverLetter: $('#kitCover').value, email: { subject: $('#kitSubject').value, body: $('#kitBody').value }, questions: state.kit.questions.map((x, i) => ({ ...x, a: $$('#kitQs textarea')[i]?.value || x.a })) }; copy(kitText(k)); });
  $('#kitGmail').addEventListener('click', async () => {
    if (!state.kit) return;
    const ok = await sendGmail({ to: $('#kitTo').value, subject: $('#kitSubject').value, body: $('#kitBody').value, attach: true, statusSel: '#kitStatus' });
    if (ok) { state.tracker = updateJob(state.tracker, state.kit.entryId, { contactEmail: $('#kitTo').value.trim(), lastContactAt: new Date().toISOString(), lastContactVia: 'gmail' }); await saveTracker(); }
  });
  $('#kitWa').addEventListener('click', async () => {
    const phone = $('#kitWa').dataset.phone;
    const ok = await sendWhatsApp({ phone, text: recruiterMessage(state.profile, roleOf(state.kit?.job || {}), getLang()), statusSel: '#kitStatus' });
    if (ok && state.kit) { state.tracker = updateJob(state.tracker, state.kit.entryId, { contactPhone: waNumber(phone) || phone, lastContactAt: new Date().toISOString(), lastContactVia: 'whatsapp' }); await saveTracker(); }
  });
  $('#kitOpen').addEventListener('click', () => openTab(state.kit?.job?.url));
  $('#kitApplied').addEventListener('click', async () => {
    if (!state.kit) return;
    state.tracker = setStatus(state.tracker, state.kit.entryId, 'applied', { reminderDays: KIT_FOLLOWUP_DAYS });
    const u = state.tracker.find((x) => x.id === state.kit.entryId);
    if (u?.followUpAt) scheduleFollowUp(u);
    await saveTracker();
    status('#kitStatus', t('kitAppliedDone'), 'ok');
  });

  // answers
  $('#ansForm').addEventListener('submit', async (e) => { e.preventDefault(); if (missing([$('#ansQ'), $('#ansA')], '#ansStatus', 'needAnswer')) return; if (await saveAnswer($('#ansQ').value, $('#ansA').value)) { $('#ansQ').value = ''; $('#ansA').value = ''; $('#ansA').classList.remove('draft'); } });
  $('#ansAi').addEventListener('click', async () => {
    const q = $('#ansQ').value.trim();
    if (!q) { $('#ansQ').focus(); status('#ansStatus', t('ansNeedQ')); return; }
    if (!(await needAi())) return;
    status('#ansStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.answer(state.profile, q, hasArabic(q) ? 'ar' : getLang())); $('#ansA').value = out.text; $('#ansA').classList.add('draft'); status('#ansStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#ansStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#ansCapture').addEventListener('change', (e) => { saveSettings({ captureAnswers: e.target.value }); toast(t('saved')); });

  // profile
  const dz = $('#dropzone');
  $('#cvFile').addEventListener('change', (e) => handleCvFile(e.target.files[0]));
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#cvFile').click(); } });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); handleCvFile(e.dataTransfer.files[0]); });
  $('#profileForm').addEventListener('submit', (e) => { e.preventDefault(); saveProfile(readProfileForm()); });
  $('#profileForm').addEventListener('change', () => saveProfile(readProfileForm(), true));
  const aiField = async (btn, field, taskFn) => {
    if (!(await needAi())) return;
    const f = $('#profileForm').elements[field];
    btn.disabled = true; status('#profileSaved', t('orAiWorking'));
    try { const out = await aiRun(taskFn(readProfileForm(), f.value)); f.value = out.text; f.classList.add('draft'); await saveProfile(readProfileForm(), true); status('#profileSaved', t('kitDraft'), 'ok'); }
    catch (e) { status('#profileSaved', t('stAiFail', { e: aiErr(e) }), 'err'); }
    btn.disabled = false;
  };
  $('#aiSummary').addEventListener('click', (e) => aiField(e.currentTarget, 'summary', (p) => TASKS.summary(p, hasArabic(p.summary || p.name) ? 'ar' : getLang())));
  $('#aiTranslate').addEventListener('click', (e) => aiField(e.currentTarget, 'coverLetter', (p, v) => { const src = v || defaultCoverLetter(p, getLang()); return TASKS.translate(src, hasArabic(src) ? 'en' : 'ar', p); }));
  $('#kitTranslate').addEventListener('click', async () => {
    if (!(await needAi())) return;
    const v = $('#kitCover').value;
    status('#kitStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.translate(v, hasArabic(v) ? 'en' : 'ar', state.profile)); $('#kitCover').value = out.text; $('#kitCover').classList.add('draft'); status('#kitStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#kitStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#genCover').addEventListener('click', () => { const p = readProfileForm(); $('#profileForm').elements.coverLetter.value = defaultCoverLetter(p, getLang()); saveProfile(readProfileForm()); });

  // keywords
  $('#kwSuggest').addEventListener('click', () => suggestKeywords(false));
  $('#kwForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#kwInput').value.trim(); if (missing([$('#kwInput')], '#kwStatus', 'needKeyword')) return; status('#kwStatus', ''); if (addKeyword(v, 'manual')) saveKeywords(); showSynonyms(v); $('#kwInput').value = ''; });
  $('#kwAi').addEventListener('click', async () => {
    if (!(await needAi())) return;
    status('#kwStatus', t('orAiWorking'));
    try {
      const out = await aiRun(TASKS.keywords(state.profile, state.keywords.map((k) => k.term)));
      let n = 0; parseAiKeywords(out.text).forEach((k) => { if (addKeyword(k, 'ai', false)) n++; });
      await saveKeywords();
      status('#kwStatus', t('kwAiAdded', { n }), 'ok');
    } catch (e) { status('#kwStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });

  // tracker
  $('#trForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (missing([f.elements.title], '#trStatus', 'needJobTitle')) return;
    const r = addJob(state.tracker, { title: f.elements.title.value, company: f.elements.company.value, url: f.elements.url.value, source: 'manual' });
    if (!r.added) { status('#trStatus', t('trDuplicate')); return; }
    state.tracker = r.list;
    f.reset();
    status('#trStatus', t('trAdded'), 'ok');
    await saveTracker();
  });
  $('#trCurrent').addEventListener('click', async () => {
    const tab = await getActiveTab();
    const f = $('#trForm');
    if (state.page && tab && state.page.tabId === tab.id) { f.elements.title.value = state.page.title || ''; f.elements.company.value = state.page.company || ''; f.elements.url.value = state.page.url; status('#trStatus', t('tabFilled'), 'ok'); return; }
    if (!tab?.url || !/^https?:/.test(tab.url)) { status('#trStatus', t('fillHintNone'), 'err'); return; }
    f.elements.url.value = tab.url;
    if (tab.title) f.elements.title.value = tab.title.split(/\s[|–-]\s/)[0].trim().slice(0, 120);
    // the posting's own title and company when the page has them (JSON-LD JobPosting / og tags)
    try {
      const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => {
        for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
          try { const d = [].concat(JSON.parse(s.textContent)).flatMap((x) => x['@graph'] || [x]).find((x) => /JobPosting/.test(x['@type'])); if (d) return { title: d.title || '', company: d.hiringOrganization?.name || '' }; } catch (_) { /* not JSON */ }
        }
        return { title: document.querySelector('meta[property="og:title"]')?.content || '', company: document.querySelector('meta[property="og:site_name"]')?.content || '' };
      } });
      if (res?.result?.title) f.elements.title.value = res.result.title.slice(0, 120);
      if (res?.result?.company) f.elements.company.value = res.result.company.slice(0, 80);
    } catch (_) { /* page not scriptable: the tab title is enough */ }
    f.elements.title.removeAttribute('aria-invalid');
    status('#trStatus', t('tabFilled'), 'ok');
  });
  $('#importLabel').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#importFile').click(); } });
  $('#exportJson').addEventListener('click', () => { download(`wazifati-tracker-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'wazifati', type: 'tracker', jobs: state.tracker }, null, 2), 'application/json'); toast(t('downloaded')); });
  $('#exportCsv').addEventListener('click', () => { download(`wazifati-tracker-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(state.tracker), 'text/csv;charset=utf-8'); toast(t('downloaded')); });
  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      let entries;
      if (/\.json$/i.test(file.name) || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        const data = JSON.parse(text);
        entries = Array.isArray(data) ? data : data.jobs || data.data?.tracker || [];
      } else entries = fromCSV(text);
      const r = mergeImport(state.tracker, entries);
      state.tracker = r.list;
      await saveTracker();
      status('#trStatus', t('imported', { a: r.added, s: r.skipped }), 'ok');
    } catch (_) { status('#trStatus', t('importBad'), 'err'); }
    e.target.value = '';
  });

  // outreach
  $('#orJob').addEventListener('change', () => { onOutreachJobChange(); regenOutreach(); });
  ['#orTemplate', '#orLang'].forEach((s) => $(s).addEventListener('change', (e) => { if (s === '#orLang') e.target.dataset.touched = '1'; regenOutreach(); }));
  ['#orCompany', '#orRole', '#orRecipient'].forEach((s) => $(s).addEventListener('change', () => { regenOutreach(); rememberContact(); }));
  ['#orEmail', '#orPhone'].forEach((s) => $(s).addEventListener('change', rememberContact));
  $('#orGmail').addEventListener('click', async () => { if (await sendGmail({ to: $('#orEmail').value, subject: $('#orSubject').value, body: $('#orBody').value, attach: $('#orAttach').checked, statusSel: '#orStatus' })) await noteSent($('#orJob').value, 'gmail'); });
  $('#orWa').addEventListener('click', async () => { if (await sendWhatsApp({ phone: $('#orPhone').value, text: $('#orBody').value, statusSel: '#orStatus' })) await noteSent($('#orJob').value, 'whatsapp'); });
  $('#orMailto').addEventListener('click', () => openTab(mailtoUrl({ to: $('#orEmail').value.trim(), subject: $('#orSubject').value, body: $('#orBody').value })));
  $('#orCopy').addEventListener('click', () => copy(`${$('#orSubject').value}\n\n${$('#orBody').value}`, '#orStatus'));
  $('#orUseCover').addEventListener('click', async () => { await saveProfile({ ...state.profile, coverLetter: $('#orBody').value }, true); renderProfile(); status('#orStatus', t('orCoverSaved'), 'ok'); });
  $('#orAi').addEventListener('click', async () => {
    if (!(await needAi())) return;
    status('#orStatus', t('orAiWorking'));
    $('#orAi').disabled = true;
    try { const out = await aiRun(TASKS.coverLetter(state.profile, outreachJob(), $('#orLang').value)); $('#orBody').value = out.text; status('#orStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#orStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
    $('#orAi').disabled = false;
  });
  $('#waLink').addEventListener('click', async () => { await chrome.runtime.sendMessage({ type: 'wa-link' }).catch(() => {}); setTimeout(refreshChannels, 4000); });
  $('#gmOpen').addEventListener('click', async () => {
    const r = await chrome.runtime.sendMessage({ type: 'gmail-status' }).catch(() => null);
    if (r?.state !== 'ready') openTab('https://mail.google.com/');
    refreshChannels();
  });
  $('#orMyWa').addEventListener('change', (e) => saveSettings({ myWhatsapp: e.target.value.trim() }));
  $('#orSummary').addEventListener('click', () => openTab(whatsappUrl(dailySummaryText(state.tracker, { lang: getLang(), goal: Number(state.settings.dailyGoal) || 5 }), $('#orMyWa').value)));

  // settings
  $('#stLang').addEventListener('change', async (e) => { setLang(e.target.value); await saveSettings({ lang: e.target.value }); renderAll(); });
  $('#stTheme').addEventListener('change', async (e) => { await saveSettings({ theme: e.target.value }); applyTheme(); });
  $('#stGoal').addEventListener('change', async (e) => { await saveSettings({ dailyGoal: Math.max(1, Number(e.target.value) || 5) }); renderTracker(); toast(t('saved')); });
  $('#stReminder').addEventListener('change', async (e) => { await saveSettings({ reminderDays: Math.max(0, Number(e.target.value) || 0) }); toast(t('saved')); });
  $('#stOverwrite').addEventListener('change', async (e) => { await saveSettings({ overwrite: e.target.checked }); toast(t('saved')); });
  $$('#stLocalGroup [data-src]').forEach((el) => el.addEventListener('change', async (e) => { await saveSearch({ sources: { ...state.search.sources, [e.target.dataset.src]: e.target.checked } }); renderFilters(); toast(t('saved')); }));
  $('#stLocalWarmup').addEventListener('change', async (e) => { await saveSettings({ localWarmup: e.target.checked }); toast(t('saved')); });
  $('#stNudge').addEventListener('change', async (e) => { await saveSettings({ dailyNudge: e.target.checked }); renderSettings(); chrome.runtime.sendMessage({ type: 'alarms-refresh' }).catch(() => {}); toast(e.target.checked ? t('alertsOn') : t('alertsOff')); });
  $('#stEvery').addEventListener('change', async (e) => { await saveSettings({ alertEvery: Number(e.target.value) || 12 }); chrome.runtime.sendMessage({ type: 'alarms-refresh' }).catch(() => {}); toast(t('saved')); });
  $('#stNudgeNow').addEventListener('click', async () => {
    status('#nudgeStatus', t('checking'));
    $('#stNudgeNow').disabled = true;
    try {
      const r = await chrome.runtime.sendMessage({ type: 'run-alerts', force: true });
      status('#nudgeStatus', r && r.ok ? (r.skipped === 'no-keywords' ? t('kwEmpty') : r.skipped === 'no-search' ? t('alertsEmpty') : r.fresh ? t('nudgeResult', { n: r.fresh }) : t('nudgeNone')) : t('checkFailed'), r && r.ok ? 'ok' : '');
      const { alerts = [] } = await load(['alerts']); state.alerts = alerts; renderAlerts();
    } catch (_) { status('#nudgeStatus', t('checkFailed')); }
    $('#stNudgeNow').disabled = false;
  });
  $('#aiKeySave').addEventListener('click', saveAiKey);
  $('#aiKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveAiKey(); } });
  $('#aiKeyRemove').addEventListener('click', async () => { await saveSettings({ aiKey: null }); await refreshAiOk(); renderAiKey(); toast(t('aiKeyRemoved')); });
  $('#aiKeyGet').addEventListener('click', () => openSheet({ title: t('aiKeyGetTitle'), body: [h('p', { text: t('aiKeyGetText') }),
    h('div', { class: 'sheet-links' }, ...[['Google AI Studio', 'https://aistudio.google.com/apikey'], ['Groq', 'https://console.groq.com/keys'], ['OpenRouter', 'https://openrouter.ai/settings/keys']].map(([n, u]) => h('button', { type: 'button', class: 'small', text: n, onclick: () => openTab(u) })))],
  actions: [{ id: 'ok', text: t('close'), primary: true }] }));
  $('#aiChrome').addEventListener('change', readProviders);
  $('#aiProviders').addEventListener('change', readProviders);
  $('#aiTest').addEventListener('click', async () => {
    await readProviders();
    if (!enabledProviders(state.settings).length) { status('#aiStatus', t('aiNone')); return; }
    status('#aiStatus', t('checking'));
    try { const r = await router().run({ user: 'Reply with the single word: OK', lang: 'en', maxTokens: 20, temperature: 0 }); status('#aiStatus', t('aiOkFrom', { p: r.provider === CHROME_AI_ID ? t('aiChromeName') : (enabledProviders(state.settings).find((x) => x.id === r.provider)?.label || r.provider) }), 'ok'); }
    catch (e) { status('#aiStatus', t('aiAllFail', { e: aiErr(e) }), 'err'); }
    chromeUsageStore.get().then((u) => renderProviders(u)).catch(() => {});
  });
  $('#stExport').addEventListener('click', async () => { download(`wazifati-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportAll(), null, 2), 'application/json'); toast(t('downloaded')); });
  $('#stImportLabel').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#stImport').click(); } });
  $('#stImport').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { await importAll(JSON.parse(await file.text())); status('#stStatus', t('stRestored'), 'ok'); setTimeout(() => location.reload(), 600); } catch (_) { status('#stStatus', t('restoreBad'), 'err'); }
    e.target.value = '';
  });
  $('#stDelete').addEventListener('click', async () => {
    if (!(await confirmSheet(t('stDeleteAll'), t('stConfirmDelete'), t('stDeleteAll'), true))) return;
    await clearAll();
    await chrome.alarms.clearAll();
    await chrome.alarms.create('wazifati-followup-check', { periodInMinutes: 60 });
    status('#stStatus', t('stDeleted'), 'ok');
    setTimeout(() => location.reload(), 600);
  });

  // background → panel
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'fill-result') showFillResult(msg.result, null);
    else if (msg?.type === 'step-result' && msg.result?.ok && msg.result.filled) status('#homeStatus', t('toastStep', { n: msg.result.filled }), 'ok');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.tracker && !document.hasFocus()) { state.tracker = changes.tracker.newValue || []; renderTracker(); renderHome(); renderOutreachJobs(); if (state.view === 'tab' && state.tab === 'jobs') renderJobs(); }
    if (changes.answers) { state.answers = changes.answers.newValue || []; renderAnswers(); }
    if (changes.alertNew) { state.alertNew = changes.alertNew.newValue || []; if (state.tab === 'jobs') renderJobs(); }
    if (changes.outreachRequest?.newValue) handleOutreachRequest(changes.outreachRequest.newValue);
  });
}

boot().catch((e) => { console.error('[Wazifati] boot failed', e); document.body.prepend(h('p', { class: 'status err', text: t('bootFail', {}, getLang() === 'ar' || detectLang() === 'ar' ? 'ar' : 'en') })); });

