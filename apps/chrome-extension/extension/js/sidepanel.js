// Wazifati AI – side panel controller.
import { t, setLang, getLang, applyI18n, detectLang } from './i18n.js';
import { load, save, getSettings, clearAll, exportAll, importAll, DEFAULT_SETTINGS } from './storage.js';
import { parseCvText, hasArabic } from './parser.js';
import { extractTextFromFile } from './extract.js';
import { expandKeywords, synonymsFor, toEnglish, parseAiKeywords, norm, scoreFamilies } from './keywords.js';
import { buildSearchUrls, BOARD_LABELS, gmailComposeUrl, mailtoUrl, whatsappUrl, isBlockedUrl } from './urls.js';
import { fetchBoards, planFetches, fetchBoard, parseBoardInput, PROVIDERS } from './jobs.js';
import { filterAndRank } from './match.js';
import { STATUSES, addJob, setStatus, updateJob, removeJob, isTracked, appliedOn, countsByStatus, toCSV, fromCSV, mergeImport, dueFollowUps } from './tracker.js';
import { renderTemplate, jobShareText, dailySummaryText, defaultCoverLetter } from './outreach.js';
import { originPattern, createRouter, enabledProviders, chromeAiStatus, chromeUsageStore, PROVIDER_PRESETS, presetFor, TASKS, CHROME_AI_ID } from './ai.js';
import { fillTab, getActiveTab, originOf, ATS_ORIGINS, FORM_ORIGINS, openQuestions, putDraft } from './fill.js';
import { upsertAnswer, removeAnswer, editAnswer, COMMON_QUESTIONS } from './answers.js';
import { buildKit, kitTrackerEntry, kitText, KIT_FOLLOWUP_DAYS } from './kit.js';
import { smartFill, reportSubmitted } from './cloudfill.js';
import { isConnected, disconnect as cloudDisconnect } from './cloud.js';
import { mountCloudCard, cloudErrorText } from './cloud-ui.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Tiny DOM builder – always uses textContent, never innerHTML, so job data cannot inject markup. */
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
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const state = {
  dict: null, starterBoards: [], profile: {}, keywords: [], locations: ['saudi', 'remote'], tracker: [], settings: { ...DEFAULT_SETTINGS },
  customBoards: [], removedBoards: [], jobsCache: null, rawJobs: null, onboardingDone: false, trFilter: 'all', pendingOrigin: null, fetching: false, boardCache: new Map(),
  answers: [], view: 'advanced', prevView: 'advanced', kit: null, aiOk: false, wzFamilies: new Set(), simpleSub: '', wzCity: '', cloudOn: false, lastCloud: null, cards: {},
};

function status(el, msg, kind = '') {
  const node = typeof el === 'string' ? $(el) : el;
  if (!node) return;
  node.textContent = msg || '';
  node.classList.toggle('ok', kind === 'ok');
  node.classList.toggle('err', kind === 'err');
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

const fmtDate = (iso) => { if (!iso) return ''; try { return new Date(iso).toLocaleDateString(getLang() === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return iso.slice(0, 10); } };

const iso = (x) => `\u2068${x}\u2069`; // bidi isolate: Arabic names/questions inside English text (and vice versa)
function openTab(url) { chrome.tabs.create({ url }); }

// ---------------- Boot ----------------
async function boot() {
  const [dict, boards] = await Promise.all([
    fetch(chrome.runtime.getURL('data/keywords.json')).then((r) => r.json()),
    fetch(chrome.runtime.getURL('data/boards.json')).then((r) => r.json()),
  ]);
  state.dict = dict;
  state.starterBoards = boards.boards;
  const data = await load();
  state.settings = await getSettings();
  state.profile = data.profile || {};
  state.keywords = data.keywords || [];
  state.locations = data.locations || ['saudi', 'remote'];
  state.tracker = data.tracker || [];
  state.customBoards = data.customBoards || [];
  state.removedBoards = data.removedBoards || [];
  state.jobsCache = data.jobsCache || null;
  state.onboardingDone = !!data.onboardingDone;
  state.answers = data.answers || [];
  setLang(state.settings.lang || detectLang(navigator.language));
  applyTheme();
  wire();
  renderAll();
  await mountCards();
  const params = new URLSearchParams(location.search);
  if (!state.onboardingDone) { showView('wizard'); wzGo(1); }
  else if (params.get('tab')) { showView('advanced'); switchTab(params.get('tab')); }
  else if (state.settings.simpleMode) { showView('home'); if (params.get('view') === 'jobs') startSimpleJobs(); }
  else showView('advanced');
  refreshAiOk();
  refreshAutoStep();
  refreshCloud();
}

async function refreshCloud() {
  state.cloudOn = await isConnected().catch(() => false);
  renderHome();
}

async function mountCards() {
  state.cards.st = await mountCloudCard($('#stCloudCard'), { idPrefix: 'stCloud', onChange: async () => { await reloadProfile(); refreshCloud(); } });
}

async function reloadProfile() {
  const { profile } = await load(['profile']);
  state.profile = profile || {};
  renderProfile();
  renderHome();
}

function applyTheme() {
  const th = state.settings.theme;
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await save({ settings: state.settings });
}

function renderAll() {
  applyI18n(document, getLang());
  ['#cvStatus', '#kwStatus', '#searchStatus', '#trStatus', '#orStatus', '#stStatus', '#boardStatus', '#aiStatus', '#homeStatus', '#kitStatus', '#ansStatus', '#nudgeStatus', '#wzCvStatus', '#wzStatus3', '#wzStatus4', '#cloudResultText'].forEach((s) => status(s, ''));
  if ($('#cloudResult')) { $('#cloudResult').hidden = true; $('#cloudNeeds').hidden = true; }
  $('#versionText').textContent = t('version', { v: chrome.runtime.getManifest().version });
  renderProfile();
  renderKeywords();
  renderLocations();
  renderJobsControls();
  renderJobs();
  renderBoards();
  renderTracker();
  renderOutreachJobs();
  renderSettings();
  renderAnswers();
  renderHome();
  wzLabels();
  if (state.cards.st) mountCards();
  if (state.wzStep === 6) mountCloudCard($('#wzCloud'), { compact: true, idPrefix: 'wzCloud', onChange: () => { reloadProfile(); refreshCloud(); } });
}

// ---------------- Tabs & onboarding ----------------
function switchTab(name) {
  if (state.view !== 'advanced') showView('advanced');
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  $$('main > section[role=tabpanel]').forEach((s) => { s.hidden = s.id !== `tab-${name}`; });
  if (name === 'jobs') renderJobsControls();
  if (name === 'outreach') { renderOutreachJobs(); if (!$('#orBody').value) regenOutreach(); }
  if (name === 'tracker') renderTracker();
  if (name === 'answers') renderAnswers();
}

/** Views: 'wizard' (first run), 'home' (simple mode), 'advanced' (tabs), 'kit' (apply kit). */
function showView(view) {
  if (view !== state.view && view === 'kit') state.prevView = state.view;
  state.view = view;
  document.body.classList.toggle('wz', view === 'wizard');
  document.body.classList.toggle('simple', view === 'home' || view === 'kit' && state.prevView === 'home');
  $('#wizard').hidden = view !== 'wizard';
  $('#home').hidden = view !== 'home';
  $('#kit').hidden = view !== 'kit';
  const adv = view === 'advanced';
  $$('main > section[role=tabpanel]').forEach((s) => { s.hidden = !adv || s.id !== `tab-${$('.tabs button[aria-selected="true"]')?.dataset.tab || 'profile'}`; });
  $('.tabs').hidden = !adv;
  $('.fillbar').hidden = !adv;
  $('#modeToggle').hidden = view !== 'advanced';
  $('#modeToggle').textContent = t('modeSimple');
  if (view === 'home') renderHome();
  window.scrollTo(0, 0);
}

// ---------------- First-run wizard ----------------
function wzGo(step) {
  state.wzStep = step;
  $$('#wizard [data-step]').forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
  $$('#wizard [data-dot]').forEach((d) => d.classList.toggle('on', Number(d.dataset.dot) <= step));
  $('#wizard .dots').hidden = step === 1;
  $$('[data-ob-lang]').forEach((b) => b.classList.toggle('on', b.dataset.obLang === getLang()));
  if (step === 3) {
    const p = state.profile;
    $('#wzName').value = p.name || ''; $('#wzPhone').value = p.phone || ''; $('#wzEmail').value = p.email || '';
  }
  if (step === 4) { $('#wzCity').value = state.profile.city || ''; state.wzCity = locIdFor($('#wzCity').value) || state.wzCity; renderCities(); }
  if (step === 5) renderFamilies();
  if (step === 6) mountCloudCard($('#wzCloud'), { compact: true, idPrefix: 'wzCloud', onChange: () => { reloadProfile(); refreshCloud(); } });
  wzLabels();
}
function wzLabels() { $$('[data-step-label]').forEach((el) => { el.textContent = t('wzStep', { n: Number(el.dataset.stepLabel) - 1 }); }); }

// Step 3 of 5 – "Where do you want to work?" (city chips + free text, like the web app)
const WZ_CITIES = ['riyadh', 'jeddah', 'dammam', 'khobar', 'mecca', 'medina', 'jubail', 'abha', 'tabuk', 'dubai', 'doha'];
const SAUDI_CITIES = new Set(['riyadh', 'jeddah', 'dammam', 'khobar', 'dhahran', 'mecca', 'medina', 'jubail', 'abha', 'tabuk', 'neom']);
const GCC_COUNTRY = { dubai: 'dubai', abudhabi: 'abudhabi', doha: 'doha', kuwait: 'kuwait', manama: 'manama', muscat: 'muscat' };
const nrm = (x) => String(x || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
function locIdFor(text) {
  const v = nrm(text);
  if (!v) return '';
  const l = state.dict.locations.find((x) => x.id !== 'remote' && (nrm(x.en) === v || nrm(x.ar) === v || v.includes(nrm(x.en)) || v.includes(nrm(x.ar))));
  return l ? l.id : '';
}
function renderCities() {
  const ar = getLang() === 'ar';
  $('#wzCities').replaceChildren(...WZ_CITIES.map((id) => state.dict.locations.find((l) => l.id === id)).filter(Boolean).map((l) =>
    h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.wzCity === l.id), dataset: { city: l.id }, text: ar ? l.ar : l.en, onclick: () => {
      state.wzCity = l.id; $('#wzCity').value = ar ? l.ar : l.en; status('#wzStatus4', ''); renderCities();
    } })));
}
async function saveWizardCity() {
  const text = $('#wzCity').value.trim();
  if (!text) { status('#wzStatus4', t('wzNeedCity'), 'err'); $('#wzCity').focus(); return false; }
  const id = locIdFor(text);
  const locs = [];
  if (id) locs.push(id);
  if (!id || SAUDI_CITIES.has(id)) locs.push('saudi');
  if (GCC_COUNTRY[id] && !locs.includes(GCC_COUNTRY[id])) locs.push(GCC_COUNTRY[id]);
  if ($('#wzRemote').checked) locs.push('remote');
  state.locations = [...new Set(locs)];
  await save({ locations: state.locations });
  await saveProfile({ ...state.profile, city: text }, true);
  renderProfile(); renderLocations();
  return true;
}

const POPULAR = ['accountant', 'data_analyst', 'customer_service', 'sales', 'admin_assistant', 'hr', 'marketing', 'software_engineer', 'it_support', 'civil_engineer', 'nurse', 'teacher', 'business_analyst', 'graphic_design', 'logistics', 'management_trainee'];
function renderFamilies() {
  const ar = getLang() === 'ar';
  const scored = scoreFamilies(state.profile || {}, state.dict).slice(0, 4).map((x) => x.family.id);
  if (!state.wzFamilies.size) scored.slice(0, 2).forEach((id) => state.wzFamilies.add(id));
  const ids = [...new Set([...scored, ...POPULAR])].slice(0, 14);
  $('#wzFamilies').replaceChildren(...ids.map((id) => {
    const f = state.dict.families.find((x) => x.id === id);
    if (!f) return null;
    const on = state.wzFamilies.has(id);
    return h('button', { type: 'button', 'aria-pressed': String(on), dataset: { family: id }, text: ar ? f.ar[0] : f.en[0], onclick: (e) => {
      if (state.wzFamilies.has(id)) state.wzFamilies.delete(id); else state.wzFamilies.add(id);
      e.currentTarget.setAttribute('aria-pressed', String(state.wzFamilies.has(id)));
    } });
  }).filter(Boolean));
}

async function finishWizard() {
  state.onboardingDone = true;
  await save({ onboardingDone: true });
}

async function wizardFamiliesToKeywords() {
  let n = 0;
  for (const id of state.wzFamilies) {
    const f = state.dict.families.find((x) => x.id === id);
    if (!f) continue;
    [...f.en.slice(0, 2), ...f.ar.slice(0, 2)].forEach((term) => { if (addKeyword(term, 'dictionary', true)) n++; });
  }
  if (!state.keywords.length && (state.profile.skills?.length || state.profile.titles?.length || state.profile.degree)) suggestKeywords(true);
  await saveKeywords();
  return n;
}

// ---------------- Profile ----------------
const PROFILE_FIELDS = ['name', 'firstName', 'lastName', 'email', 'phone', 'city', 'country', 'nationality', 'idType', 'noticePeriod', 'expectedSalary', 'relocate', 'gender', 'university', 'degree', 'graduationYear', 'gpa', 'summary', 'coverLetter'];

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
  const dl = $('#cityList');
  dl.replaceChildren(...state.dict.locations.filter((l) => l.id !== 'remote').map((l) => h('option', { value: getLang() === 'ar' ? l.ar : l.en })));
  renderCompleteness();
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
  if (p.name && !p.firstName && !p.lastName) {
    const parts = p.name.split(/\s+/);
    p.firstName = parts[0]; p.lastName = parts.slice(1).join(' ');
  }
  return p;
}

function completeness(p) {
  const checks = [p.name, p.email, p.phone, p.city, p.degree, p.graduationYear, (p.skills || []).length, p.links?.linkedin, p.nationality, p.idType, p.noticePeriod, p.expectedSalary, p.coverLetter];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function renderCompleteness() {
  const n = completeness(state.profile);
  $('#completeness').textContent = t('completeness', { n });
  $('#completenessBar').style.width = `${n}%`;
}

async function saveProfile(p, quiet) {
  state.profile = p;
  await save({ profile: p });
  renderCompleteness();
  if (!quiet) { status('#profileSaved', t('saved'), 'ok'); setTimeout(() => status('#profileSaved', ''), 2000); }
}

async function handleCvFile(file, statusSel = '#cvStatus') {
  if (!file) return false;
  status(statusSel, t('cvParsing'));
  try {
    const text = await extractTextFromFile(file);
    if (!text || text.trim().length < 20) throw new Error(getLang() === 'ar' ? 'لم نجد نصًا (قد يكون الملف صورة ممسوحة)' : 'no text found (the file may be a scanned image)');
    const parsed = parseCvText(text, state.dict);
    const uni = (parsed.education || []).find((l) => /university|college|institute|جامعة|كلية|معهد/i.test(l));
    const merged = { ...state.profile };
    let n = 0;
    for (const [k, v] of Object.entries(parsed)) {
      if (k === 'links') {
        merged.links = { ...(merged.links || {}) };
        for (const [lk, lv] of Object.entries(v)) if (lv) { merged.links[lk] = lv; n++; }
      } else if (Array.isArray(v) ? v.length : v) { merged[k] = v; if (['name', 'email', 'phone', 'city', 'nationality', 'degree', 'graduationYear', 'gpa', 'skills', 'experience', 'education', 'titles'].includes(k)) n++; }
    }
    if (uni && !state.profile.university) merged.university = uni.split(/[,،|–-]/).find((s) => /university|college|institute|جامعة|كلية|معهد/i.test(s))?.trim() || uni;
    if (!merged.country && /riyadh|jeddah|dammam|khobar|dhahran|makkah|madinah|taif|abha|tabuk|jubail|yanbu|qassim|hail|najran|jazan|al ahsa|buraidah|qatif/i.test(merged.city || '')) merged.country = 'Saudi Arabia';
    merged.cvFileName = file.name;
    merged.cvParsedAt = new Date().toISOString();
    if (!merged.coverLetter) merged.coverLetter = defaultCoverLetter(merged, parsed.lang === 'ar' ? 'ar' : getLang());
    await saveProfile(merged, true);
    renderProfile();
    status(statusSel, t('cvParsed', { n }), 'ok');
    if (!state.keywords.length && statusSel === '#cvStatus') suggestKeywords(true);
    return true;
  } catch (e) {
    console.warn('[Wazifati] CV parse failed', e);
    status(statusSel, t('cvError', { e: e.message || e }), 'err');
    return false;
  }
}

// ---------------- Keywords & locations ----------------
async function saveKeywords() { await save({ keywords: state.keywords }); renderKeywords(); renderJobsControls(); }

function addKeyword(term, source = 'manual', on = true) {
  const k = norm(term);
  if (!k || state.keywords.some((x) => norm(x.term) === k)) return false;
  state.keywords.push({ term: term.trim(), lang: hasArabic(term) ? 'ar' : 'en', source, on });
  return true;
}

function suggestKeywords(quiet) {
  const p = state.profile;
  if (!p || (!p.skills?.length && !p.titles?.length && !p.degree)) { status('#kwStatus', t('kwEmpty'), 'err'); return; }
  const { keywords } = expandKeywords(p, state.dict);
  let n = 0;
  keywords.forEach((k, i) => { if (addKeyword(k.term, k.source === 'cv' ? 'cv' : k.source, i < 10)) n++; });
  saveKeywords();
  if (!quiet) status('#kwStatus', t('kwSuggested', { n }), 'ok');
}

const SRC_LABEL = { cv: 'srcCv', dictionary: 'srcDictionary', graduate: 'srcGraduate', ai: 'srcAi', manual: 'srcManual' };

function renderKeywords() {
  const box = $('#kwChips');
  if (!state.keywords.length) { box.replaceChildren(h('p', { class: 'muted small', text: t('kwEmpty') })); return; }
  box.replaceChildren(...state.keywords.map((k, i) => h('span', { class: `chip${k.on ? ' on' : ''}`, role: 'button', tabindex: '0', 'aria-pressed': String(!!k.on), dir: 'auto',
    onclick: (e) => { if (e.target.closest('.x')) return; k.on = !k.on; saveKeywords(); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.on = !k.on; saveKeywords(); } } },
  k.term, h('span', { class: 'src', text: t(SRC_LABEL[k.source] || 'srcManual') }),
  h('button', { class: 'x', type: 'button', 'aria-label': `${t('remove')} ${k.term}`, text: '×', onclick: () => { state.keywords.splice(i, 1); saveKeywords(); } }))));
}

function showSynonyms(term) {
  const syn = synonymsFor(term, state.dict).filter((s) => !state.keywords.some((k) => norm(k.term) === norm(s)));
  const box = $('#kwSyn');
  if (!syn.length) { box.hidden = true; return; }
  box.hidden = false;
  box.replaceChildren(h('span', { text: t('kwSynonyms') }), ...syn.map((s) => h('button', { type: 'button', class: 'ghost', dir: 'auto', text: `+ ${s}`, onclick: (e) => { addKeyword(s, 'dictionary'); e.target.remove(); saveKeywords(); } })));
}

function allLocations() {
  const custom = (state.settings.customLocations || []);
  return [...state.dict.locations, ...custom];
}
function selectedLocations() {
  const all = allLocations();
  return state.locations.map((id) => all.find((l) => l.id === id)).filter(Boolean);
}

function renderLocations() {
  const ar = getLang() === 'ar';
  $('#locChips').replaceChildren(...allLocations().map((l) => {
    const on = state.locations.includes(l.id);
    return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), text: ar ? l.ar : l.en, onclick: async () => {
      state.locations = on ? state.locations.filter((x) => x !== l.id) : [...state.locations, l.id];
      await save({ locations: state.locations });
      renderLocations(); renderJobsControls();
    } });
  }));
}

// ---------------- Jobs ----------------
function activeKeywords() { return state.keywords.filter((k) => k.on); }

function activeBoards() {
  const removed = new Set(state.removedBoards);
  return [...state.starterBoards.filter((b) => !removed.has(`${b.provider}:${b.token}`)), ...state.customBoards];
}

function renderJobsControls() {
  const ar = getLang() === 'ar';
  const kws = activeKeywords().length ? activeKeywords() : state.keywords;
  const ks = $('#sKeyword');
  const prevK = ks.value;
  ks.replaceChildren(...(kws.length ? kws.map((k) => h('option', { value: k.term, text: k.term })) : [h('option', { value: '', text: t('kwEmpty') })]));
  if (prevK && kws.some((k) => k.term === prevK)) ks.value = prevK;
  const ls = $('#sLocation');
  const prevL = ls.value;
  const sel = selectedLocations();
  const locs = [...sel, ...allLocations().filter((l) => !sel.includes(l))];
  ls.replaceChildren(...locs.map((l) => h('option', { value: l.id, text: ar ? l.ar : l.en })));
  if (prevL) ls.value = prevL;
  $('#boardButtons').replaceChildren(...Object.keys(BOARD_LABELS).map((key) => h('button', { type: 'button', class: 'ghost', dataset: { board: key }, text: `↗ ${BOARD_LABELS[key]}`, onclick: () => openBoardSearch(key) })));
  $('#liveHint').textContent = t('liveHint', { n: activeBoards().length });
}

async function openBoardSearch(key) {
  const kw = $('#sKeyword').value;
  if (!kw) { status('#searchStatus', t('kwEmpty'), 'err'); return; }
  const loc = allLocations().find((l) => l.id === $('#sLocation').value);
  const urls = buildSearchUrls(kw, loc, toEnglish(kw, state.dict));
  if (key === 'jadarat') {
    // Start the copy inside the click (user gesture) but never block opening the tab on it.
    try { navigator.clipboard.writeText(kw).catch(() => {}); } catch (_) { /* clipboard unavailable */ }
    status('#searchStatus', t('jadaratCopied'), 'ok');
  } else status('#searchStatus', '');
  openTab(urls[key]);
}

function jobScoreClass(s) { return s >= 60 ? '' : s >= 40 ? ' mid' : ' low'; }

function currentRanked() {
  if (!state.rawJobs) return (state.jobsCache && state.jobsCache.ranked) || [];
  const skills = state.profile.skills || [];
  return filterAndRank(state.rawJobs, { keywords: activeKeywords(), skills, locations: selectedLocations() });
}

function renderJobs() {
  const list = $('#jobsList');
  let ranked = currentRanked();
  if ($('#hideSenior').checked) ranked = ranked.filter((j) => !j.match?.senior);
  const q = norm($('#jobsFilter').value);
  if (q) ranked = ranked.filter((j) => norm(`${j.title} ${j.company} ${j.location}`).includes(q));
  $('#jobsFilter').hidden = !(state.rawJobs || state.jobsCache);
  if (!state.rawJobs && !state.jobsCache) { list.replaceChildren(); return; }
  if (!state.fetching) {
    const errs = state.jobsCache?.errors || 0;
    status('#jobsStatus', ranked.length ? `${t('results', { n: ranked.length })}${state.jobsCache?.at ? ' · ' + t('lastUpdated', { t: fmtDate(state.jobsCache.at) }) : ''}${errs ? ' · ' + t('fetchErrors', { n: errs }) : ''}` : t('noResults'), ranked.length ? 'ok' : '');
  }
  list.replaceChildren(...ranked.slice(0, 150).map((j) => {
    const tracked = isTracked(state.tracker, j.url);
    const s = j.match?.score ?? 0;
    return h('li', { class: 'card' },
      h('div', { class: 'title' }, h('span', { dir: 'auto', text: j.title }), h('span', { class: `score${jobScoreClass(s)}`, title: t('match'), text: `${s}%` })),
      h('div', { class: 'meta', dir: 'auto', text: [j.company, j.location, j.date ? fmtDate(j.date) : ''].filter(Boolean).join(' · ') }),
      j.match?.keywordHits?.length || j.match?.skills?.length ? h('div', { class: 'tags' }, ...[...new Set([...(j.match.keywordHits || []), ...(j.match.skills || [])])].slice(0, 5).map((x) => h('span', { class: 'tag', dir: 'auto', text: x }))) : null,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'ghost small', text: t('open'), onclick: () => openTab(j.url) }),
        h('button', { type: 'button', class: `small ${tracked ? 'ghost' : 'primary'}`, text: tracked ? t('savedTracker') : t('saveTracker'), disabled: tracked, onclick: (e) => saveJobToTracker(j, e.target) }),
        h('button', { type: 'button', class: 'ghost small kit-btn', text: t('applyKit'), onclick: () => openKit(j) }),
        h('button', { type: 'button', class: 'ghost small', text: t('shareWa'), onclick: () => openTab(whatsappUrl(jobShareText(j, getLang()))) }),
        h('span', { class: 'muted small', text: PROVIDERS[j.source]?.label || '' })));
  }));
}

async function saveJobToTracker(job, btn) {
  const r = addJob(state.tracker, job);
  if (!r.added) { toast(t('trDuplicate')); return; }
  state.tracker = r.list;
  await save({ tracker: state.tracker });
  if (btn) { btn.textContent = t('savedTracker'); btn.disabled = true; btn.className = 'ghost small'; }
  toast(t('trAdded'));
  renderOutreachJobs();
}

async function doFetchJobs() {
  if (state.fetching) return;
  if (!navigator.onLine) { status('#jobsStatus', t('offline'), 'err'); return; }
  state.fetching = true;
  $('#fetchJobs').disabled = true;
  const plan = planFetches(activeBoards(), selectedLocations());
  const st = (m, k) => ['#jobsStatus', '#sjStatus'].forEach((x) => status(x, m, k));
  st(t('fetching', { done: 0, total: plan.length }));
  try {
    // Re-use boards fetched in the last 30 minutes (polite to the public APIs, faster for the user).
    const key = (b) => `${b.provider}:${b.token}:${b.opts?.country || ''}`;
    const fresh = Date.now() - 30 * 60 * 1000;
    const cached = plan.filter((b) => (state.boardCache.get(key(b))?.at || 0) > fresh).map((b) => state.boardCache.get(key(b)).result);
    const todo = plan.filter((b) => !((state.boardCache.get(key(b))?.at || 0) > fresh));
    const got = await fetchBoards(todo, { concurrency: 6, onProgress: (d) => st(t('fetching', { done: d + cached.length, total: plan.length })) });
    got.forEach((r, i) => { if (!r.error) state.boardCache.set(key(todo[i]), { at: Date.now(), result: r }); });
    const res = [...cached, ...got];
    state.rawJobs = res.flatMap((r) => r.jobs);
    const errors = res.filter((r) => r.error).length;
    state.fetching = false;
    const ranked = currentRanked();
    state.jobsCache = { at: new Date().toISOString(), errors, ranked: ranked.slice(0, 200).map(({ snippet, ...rest }) => rest) };
    await save({ jobsCache: state.jobsCache });
  } catch (e) {
    st(t('errGeneric', { e: e.message }), 'err');
  } finally {
    state.fetching = false;
    $('#fetchJobs').disabled = false;
    renderJobs();
    renderSimpleJobs();
  }
}

function renderBoards() {
  const removed = new Set(state.removedBoards);
  const all = [...state.starterBoards.map((b) => ({ ...b, starter: true })), ...state.customBoards];
  $('#boardList').replaceChildren(...all.filter((b) => !removed.has(`${b.provider}:${b.token}`)).map((b) => h('li', {},
    h('span', { text: `${b.name || b.token} · ${PROVIDERS[b.provider]?.label || b.provider}` }),
    h('button', { type: 'button', class: 'ghost small', text: t('boardRemove'), onclick: async () => {
      if (b.starter) { state.removedBoards.push(`${b.provider}:${b.token}`); await save({ removedBoards: state.removedBoards }); }
      else { state.customBoards = state.customBoards.filter((x) => !(x.provider === b.provider && x.token === b.token)); await save({ customBoards: state.customBoards }); }
      renderBoards(); renderJobsControls();
    } }))));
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
  $('#trFilters').replaceChildren(...['all', ...STATUSES].map((s) => h('button', { type: 'button', class: `chip${state.trFilter === s ? ' on' : ''}`, onclick: () => { state.trFilter = s; renderTracker(); } },
    t(s === 'all' ? 'all' : ST_LABEL[s]), h('span', { class: 'count', text: String(s === 'all' ? state.tracker.length : counts[s] || 0) }))));
  const items = state.tracker.filter((j) => state.trFilter === 'all' || j.status === state.trFilter)
    .sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if (!items.length) { $('#trList').replaceChildren(h('li', { class: 'muted small', text: t('trEmpty') })); return; }
  $('#trList').replaceChildren(...items.map((j) => {
    const sel = h('select', { 'aria-label': 'status', onchange: async (e) => { state.tracker = setStatus(state.tracker, j.id, e.target.value, { reminderDays: Number(state.settings.reminderDays) || 0 }); const u = state.tracker.find((x) => x.id === j.id); if (u?.followUpAt) scheduleFollowUp(u); await saveTracker(); } },
      ...STATUSES.map((s) => h('option', { value: s, text: t(ST_LABEL[s]), selected: s === j.status })));
    const follow = h('input', { type: 'date', value: (j.followUpAt || '').slice(0, 10), 'aria-label': t('trFollow'), style: 'width:auto' });
    const notes = h('textarea', { rows: '2', placeholder: t('trNotes'), dir: 'auto', onchange: async (e) => { state.tracker = updateJob(state.tracker, j.id, { notes: e.target.value }); await save({ tracker: state.tracker }); } });
    notes.value = j.notes || '';
    return h('li', { class: `card st-${j.status}` },
      h('div', { class: 'title' }, h('span', { dir: 'auto', text: j.title }), sel),
      h('div', { class: 'meta', dir: 'auto', text: [j.company, j.location, j.matchScore !== '' && j.matchScore !== undefined ? `${j.matchScore}%` : ''].filter(Boolean).join(' · ') }),
      h('div', { class: 'meta', text: [t('trSavedOn', { d: fmtDate(j.savedAt) }), j.appliedAt ? t('trAppliedOn', { d: fmtDate(j.appliedAt) }) : ''].filter(Boolean).join(' · ') }),
      h('div', { class: 'actions' },
        h('span', { class: 'small muted', text: t('trFollow') }), follow,
        h('button', { type: 'button', class: 'ghost small', text: t('trRemind'), onclick: async () => {
          if (!follow.value) return;
          const when = new Date(`${follow.value}T09:00:00`).toISOString();
          state.tracker = updateJob(state.tracker, j.id, { followUpAt: when, notifiedAt: '' });
          scheduleFollowUp({ ...j, followUpAt: when });
          await saveTracker();
          toast(t('trReminderSet', { d: fmtDate(when) }));
        } })),
      h('details', {}, h('summary', { text: t('trNotes') }), notes),
      h('div', { class: 'actions' },
        j.url ? h('button', { type: 'button', class: 'ghost small', text: t('open'), onclick: () => openTab(j.url) }) : null,
        h('button', { type: 'button', class: 'ghost small', text: t('trEmail'), onclick: () => { switchTab('outreach'); $('#orJob').value = j.id; onOutreachJobChange(); if (j.status === 'applied') { $('#orTemplate').value = 'followup'; } else if (j.status === 'interview') { $('#orTemplate').value = 'thankyou'; } regenOutreach(); } }),
        h('button', { type: 'button', class: 'ghost small', text: t('shareWa'), onclick: () => openTab(whatsappUrl(jobShareText(j, getLang()))) }),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'danger small', text: t('trDelete'), onclick: async () => { if (confirm(t('trConfirmDelete'))) { state.tracker = removeJob(state.tracker, j.id); await saveTracker(); } } })));
  }));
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

// ---------------- Outreach ----------------
function renderOutreachJobs() {
  const sel = $('#orJob');
  const prev = sel.value;
  sel.replaceChildren(h('option', { value: '', text: t('orManual') }), ...state.tracker.map((j) => h('option', { value: j.id, text: `${j.title}${j.company ? ' – ' + j.company : ''}` })));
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
  state.tracker = updateJob(state.tracker, id, { contactName: $('#orRecipient').value.trim(), contactEmail: $('#orEmail').value.trim() });
  await save({ tracker: state.tracker });
}

// ---------------- AI (free providers with automatic rotation) ----------------
function router() { return createRouter({ providers: enabledProviders(state.settings), store: chromeUsageStore }); }

/** Ask Chrome for access to the enabled providers' hosts (optional_host_permissions). Must run inside a click. */
async function ensureAiPermission() {
  const origins = [...new Set(enabledProviders(state.settings).filter((p) => p.baseUrl).map((p) => { try { return originPattern(p.baseUrl); } catch (_) { return null; } }).filter(Boolean))];
  if (!origins.length) return true;
  try { return await chrome.permissions.request({ origins }); } catch (_) { return false; }
}

async function aiRun(task) {
  await ensureAiPermission();
  return router().run(task);
}

async function refreshAiOk() {
  const ps = enabledProviders(state.settings);
  let ok = ps.some((p) => p.id !== CHROME_AI_ID);
  if (!ok && state.settings.aiChrome !== false) ok = ['available', 'downloadable', 'downloading'].includes(await chromeAiStatus('en'));
  state.aiOk = ok;
  ['#kwAi', '#orAi', '#aiSummary', '#aiTranslate', '#kitTranslate'].forEach((sel) => { const el = $(sel); if (el) el.disabled = !ok; });
  if ($('#aiDrafts')) $('#aiDrafts').hidden = !ok;
  return ok;
}

const aiErr = (e) => (e && e.tried ? e.tried.map((x) => `${x.id}: ${x.error || x.skipped}`).join(', ') : (e && e.message) || String(e));

function renderProviders(usage) {
  const list = state.settings.aiProviders || [];
  const u = usage || {};
  $('#aiProviders').replaceChildren(...PROVIDER_PRESETS.map((pre) => {
    const cur = list.find((x) => x.id === pre.id) || { id: pre.id, enabled: false, apiKey: '', model: '', baseUrl: '' };
    const freeCls = pre.free === 'free' ? '' : pre.free === 'trial' ? ' warn' : ' off';
    const meta = [];
    if (u.counts && u.counts[pre.id]) meta.push(t('aiUsage', { n: u.counts[pre.id] }));
    if (u.cooldownUntil && u.cooldownUntil[pre.id] > Date.now()) meta.push(t('aiCooling', { t: new Date(u.cooldownUntil[pre.id]).toLocaleTimeString(getLang() === 'ar' ? 'ar-SA' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) }));
    if (u.lastError && u.lastError[pre.id]) { const kind = String(u.lastError[pre.id]).split(':')[0]; meta.push(t(`aiErr_${kind}`) !== `aiErr_${kind}` ? t(`aiErr_${kind}`) : u.lastError[pre.id]); }
    const dl = `models-${pre.id}`;
    return h('div', { class: 'prov', dataset: { prov: pre.id } },
      h('div', { class: 'head' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', class: 'p-en', checked: !!cur.enabled }), h('span', { text: pre.label })),
        h('span', { class: `badge${freeCls}`, text: t(`aiFree_${pre.free}`) }),
        h('span', { class: 'spacer' }),
        pre.keyUrl ? h('button', { type: 'button', class: 'ghost small', text: t('aiGetKey'), onclick: () => openTab(pre.keyUrl) }) : null),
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

async function renderAiStatus() {
  const st = await chromeAiStatus(getLang() === 'ar' ? 'en' : getLang());
  const el = $('#aiChromeStatus');
  el.textContent = t(`aiStatus_${st}`);
  el.className = `badge${st === 'available' ? '' : st === 'downloadable' || st === 'downloading' ? ' warn' : ' off'}`;
}

// ---------------- Settings ----------------
function renderSettings() {
  const s = state.settings;
  $('#stLang').value = getLang();
  $('#stTheme').value = s.theme;
  $('#stGoal').value = s.dailyGoal;
  $('#stReminder').value = s.reminderDays;
  $('#stOverwrite').checked = !!s.overwrite;
  $('#stSimple').checked = !!s.simpleMode;
  $('#stNudge').checked = s.dailyNudge !== false;
  $('#ansCapture').value = s.captureAnswers || 'ask';
  $('#aiChrome').checked = s.aiChrome !== false;
  chromeUsageStore.get().then((u) => renderProviders(u)).catch(() => renderProviders());
  renderAiStatus().catch(() => {});
  ['#kwAi', '#orAi', '#aiSummary', '#aiTranslate', '#kitTranslate'].forEach((sel) => { $(sel).disabled = !state.aiOk; });
  chrome.permissions.contains({ origins: ATS_ORIGINS }).then((ok) => { $('#stAtsBtn').textContent = ok ? t('stAtsOk') : t('stAtsBtn'); $('#stAtsBtn').disabled = ok; }).catch(() => {});
}

// ---------------- Fill ----------------
async function doFill() {
  $('#grantBtn').hidden = true; $('#homeGrant').hidden = true;
  const p = state.profile;
  if (!p || (!p.email && !p.name)) { status('#fillStatus', t('fillNoProfile'), 'err'); status('#homeStatus', t('fillNoProfile'), 'err'); if (state.view === 'advanced') switchTab('profile'); return; }
  const tab = await getActiveTab();
  if (!tab || !tab.id) { status('#fillStatus', t('fillNoTab'), 'err'); status('#homeStatus', t('fillNoTab'), 'err'); return; }
  if (tab.url && /^https?:/.test(tab.url) && isBlockedUrl(tab.url)) { status('#fillStatus', t('fillBlocked'), 'err'); status('#homeStatus', t('fillBlocked'), 'err'); return; }
  const l = getLang();
  if (state.cloudOn) status('#homeStatus', t('clConnecting'));
  const res = await smartFill(fillTab, tab, p, state.answers, {
    lang: l, overwrite: state.settings.overwrite, capture: state.settings.captureAnswers || 'ask', watch: $('#autoStep').checked, toastStep: t('toastStep', {}, l),
    toast: t('toastFilled', {}, l), toastNone: t('fillNone', {}, l), toastBlocked: t('fillBlocked', {}, l),
  });
  showFillResult(res, tab);
  showCloudResult(res, tab);
}

/** Questions the prepared application could not answer from the user's facts: one per line, each in its own direction. */
function renderNeeds(ul, qs) {
  const list = (qs || []).slice(0, 5);
  ul.replaceChildren(...(list.length ? [h('li', { class: 'needs-h', text: t('cfNeedsInfo') }), ...list.map((q) => h('li', { dir: 'auto', text: q }))] : []));
  ul.hidden = !list.length;
}

/** What Wazifati cloud contributed to the last fill (only shown when connected). */
function showCloudResult(res, tab) {
  const c = res && res.cloud;
  const box = $('#cloudResult');
  state.lastCloud = null;
  if (!c || c.state === 'off') { box.hidden = true; return; }
  let msg = '', kind = '';
  if (c.state === 'ready' || c.state === 'needs_info') {
    msg = t('cfReady', { n: res.filled || 0, cv: res.resumeAttached ? t('cfCv') : '' });
    kind = 'ok';
    state.lastCloud = { url: tab && tab.url, applicationId: c.applicationId };
  } else if (c.state === 'already_submitted') { msg = t('cfAlready'); kind = 'err'; }
  else if (c.state === 'blocked') { msg = t('fillBlocked'); kind = 'err'; }
  else if (c.state === 'none') msg = t('cfNone');
  else { msg = `${t('cfError')} (${cloudErrorText({ code: c.code })})`; kind = 'err'; }
  box.hidden = false;
  status('#cloudResultText', msg, kind);
  renderNeeds($('#cloudNeeds'), (c.state === 'ready' || c.state === 'needs_info') ? c.needsUser : []);
  $('#cloudSubmitted').hidden = !state.lastCloud;
  if (res.ok && (c.state === 'ready' || c.state === 'needs_info')) status('#homeStatus', '');
  if (c.state === 'already_submitted') { status('#homeStatus', ''); status('#fillStatus', t('cfAlready'), 'err'); }
}

function showFillResult(res, tab) {
  let msg, kind = '';
  if (res.alreadySubmitted) { msg = t('cfAlready'); kind = 'err'; }
  else if (res.blocked) { msg = t('fillBlocked'); kind = 'err'; }
  else if (res.ok) { msg = res.filled ? t('fillDone', { n: res.filled }) : t('fillNone'); kind = res.filled ? 'ok' : ''; }
  else if (res.noAccess) {
    state.pendingOrigin = tab ? originOf(tab.url) : null;
    msg = t('fillNoAccess'); kind = 'err';
  } else { msg = t('fillNoTab'); kind = 'err'; }
  status('#fillStatus', msg, kind);
  status('#homeStatus', msg, kind);
  $('#grantBtn').hidden = !(res.noAccess && state.pendingOrigin);
  $('#homeGrant').hidden = !(res.noAccess && state.pendingOrigin);
}

function grantAndFill() {
  if (!state.pendingOrigin) return;
  // Called directly from the click so Chrome shows its permission prompt.
  chrome.permissions.request({ origins: [state.pendingOrigin] }).then((ok) => { if (ok) { $('#grantBtn').hidden = true; $('#homeGrant').hidden = true; doFill(); } }).catch((e) => status('#fillStatus', t('errGeneric', { e: e.message }), 'err'));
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
  if (!tab) { $('#autoStep').checked = false; status('#homeStatus', t('fillNoTab'), 'err'); return; }
  if (on && (!state.profile || (!state.profile.email && !state.profile.name))) { $('#autoStep').checked = false; status('#homeStatus', t('fillNoProfile'), 'err'); return; }
  const r = await chrome.runtime.sendMessage({ type: 'autostep-set', tabId: tab.id, on });
  if (on && !(r && r.on)) { $('#autoStep').checked = false; showFillResult(r || { ok: false }, tab); return; }
  status('#homeStatus', on ? `${t('autoStepOn')} ${r.filled ? t('fillDone', { n: r.filled }) : ''}` : t('autoStepOff'), on ? 'ok' : '');
}

async function doAiDrafts() {
  if (!state.aiOk) { status('#homeStatus', t('aiNone'), 'err'); return; }
  const granted = ensureAiPermission(); // keep inside the click for the permission prompt
  const tab = await getActiveTab();
  await granted;
  const r = await openQuestions(tab, 5);
  if (!r.ok) { showFillResult(r, tab); return; }
  if (!r.questions.length) { status('#homeStatus', t('aiDraftsNone')); return; }
  status('#homeStatus', t('orAiWorking'));
  let n = 0, lastErr = null;
  for (const q of r.questions) {
    try {
      const out = await router().run(TASKS.answer(state.profile, q.q, hasArabic(q.q) ? 'ar' : 'en'));
      if (await putDraft(tab.id, q.frameId, q.id, out.text)) n++;
    } catch (e) { lastErr = e; if (e.kind === 'exhausted' || e.kind === 'none') break; }
  }
  status('#homeStatus', n ? t('aiDraftsDone', { n }) : t('stAiFail', { e: aiErr(lastErr) }), n ? 'ok' : 'err');
}

// ---------------- Simple home ----------------
function renderHome() {
  if (!$('#home')) return;
  const first = (state.profile.firstName || (state.profile.name || '').split(/\s+/)[0] || '').trim();
  $('#homeHello').textContent = first ? t('homeHello', { name: iso(first) }) : t('homeHelloAnon');
  const due = dueFollowUps(state.tracker).length;
  $('#bigTrackSub').textContent = t('bigTrackSub', { n: state.tracker.length, d: due });
  $('#aiDrafts').hidden = !state.aiOk;
  $('#homeMode').textContent = state.cloudOn ? t('ppCloudOn') : t('ppCloudOff');
  $('#homeMode').classList.toggle('on', state.cloudOn);
  if (state.simpleSub === 'jobs') renderSimpleJobs();
  if (state.simpleSub === 'track') renderSimpleTrack();
}

function showSimpleSub(sub) {
  state.simpleSub = sub;
  $('#homeMain').hidden = !!sub;
  $('#simpleJobs').hidden = sub !== 'jobs';
  $('#simpleTrack').hidden = sub !== 'track';
  $('#homeHello').hidden = !!sub;
  $('#homeMode').parentElement.hidden = !!sub;
  window.scrollTo(0, 0);
}

async function startSimpleJobs() {
  showSimpleSub('jobs');
  if (!state.keywords.length) {
    if (state.profile.skills?.length || state.profile.titles?.length || state.profile.degree) suggestKeywords(true);
    if (!state.keywords.length) { status('#sjStatus', t('kwEmpty'), 'err'); return; }
  }
  if (!activeKeywords().length) { state.keywords.slice(0, 8).forEach((k) => { k.on = true; }); await saveKeywords(); }
  renderSimpleJobs();
  await doFetchJobs();
}

function renderSimpleJobs() {
  if (!$('#sjList')) return;
  const ranked = currentRanked().filter((j) => !j.match?.senior).slice(0, 20);
  const kw = activeKeywords()[0] || state.keywords[0];
  const loc = selectedLocations().find((l) => l.id !== 'remote') || allLocations()[0];
  $('#sjBoards').replaceChildren(...(kw ? Object.keys(BOARD_LABELS).map((key) => h('button', { type: 'button', class: 'ghost', text: `↗ ${BOARD_LABELS[key]}`, onclick: () => { const urls = buildSearchUrls(kw.term, loc, toEnglish(kw.term, state.dict)); if (key === 'jadarat') { try { navigator.clipboard.writeText(kw.term).catch(() => {}); } catch (_) { /* no clipboard */ } } openTab(urls[key]); } })) : []));
  if (!state.fetching && !ranked.length) status('#sjStatus', state.rawJobs || state.jobsCache ? t('noResults') : t('simpleJobsEmpty'));
  else if (!state.fetching) status('#sjStatus', t('results', { n: ranked.length }), 'ok');
  $('#sjList').replaceChildren(...ranked.map((j) => {
    const s = j.match?.score ?? 0;
    return h('li', { class: 'card' },
      h('div', { class: 'title' }, h('span', { dir: 'auto', text: j.title }), h('span', { class: `score${jobScoreClass(s)}`, text: `${s}%` })),
      h('div', { class: 'meta', dir: 'auto', text: [j.company, j.location].filter(Boolean).join(' · ') }),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'primary kit-btn', text: t('applyKit'), onclick: () => openKit(j) }),
        h('button', { type: 'button', class: 'ghost', text: t('open'), onclick: () => openTab(j.url) })));
  }));
}

function renderSimpleTrack() {
  const due = new Set(dueFollowUps(state.tracker).map((j) => j.id));
  const items = [...state.tracker].sort((a, b) => (due.has(b.id) - due.has(a.id)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if (!items.length) { $('#stList').replaceChildren(h('li', { class: 'muted', text: t('trEmpty') })); return; }
  $('#stList').replaceChildren(...items.map((j) => h('li', { class: `card st-${j.status}` },
    h('div', { class: 'title' }, h('span', { dir: 'auto', text: j.title }),
      h('select', { 'aria-label': 'status', onchange: async (e) => { state.tracker = setStatus(state.tracker, j.id, e.target.value, { reminderDays: Number(state.settings.reminderDays) || 0 }); const u = state.tracker.find((x) => x.id === j.id); if (u?.followUpAt) scheduleFollowUp(u); await saveTracker(); renderHome(); } },
        ...STATUSES.map((st) => h('option', { value: st, text: t(ST_LABEL[st]), selected: st === j.status })))),
    h('div', { class: 'meta', dir: 'auto', text: [j.company, j.followUpAt ? `${t('trFollow')}: ${fmtDate(j.followUpAt)}` : ''].filter(Boolean).join(' · ') }),
    h('div', { class: 'actions' },
      due.has(j.id) ? h('button', { type: 'button', class: 'primary', text: t('dueNow'), onclick: () => { const r = renderTemplate('followup', getLang(), state.profile, j, j.contactName || ''); openTab(gmailComposeUrl({ to: j.contactEmail || '', subject: r.subject, body: r.body })); } }) : null,
      h('button', { type: 'button', class: 'ghost', text: t('applyKit'), onclick: () => openKit(j) }),
      j.url ? h('button', { type: 'button', class: 'ghost', text: t('open'), onclick: () => openTab(j.url) }) : null))));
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
  $('#kitJob').textContent = [job.title, job.company, job.location].filter(Boolean).join(' · ');
  $('#kitSaved').textContent = t('kitSaved', { d: KIT_FOLLOWUP_DAYS });
  $('#kitCover').value = kit.coverLetter; $('#kitCover').classList.remove('draft');
  $('#kitSubject').value = kit.email.subject; $('#kitBody').value = kit.email.body;
  $('#kitQs').replaceChildren(...kit.questions.map((x) => {
    const ta = h('textarea', { rows: '3', dir: 'auto' });
    ta.value = x.a;
    const src = h('span', { class: 'src', text: x.source === 'saved' ? t('kitFromSaved') : t('kitTemplate') });
    const box = h('div', { class: 'kq', dataset: { key: x.key } }, h('div', { class: 'q', dir: 'auto', text: x.q }), ta,
      h('div', { class: 'row wrap' }, src, h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'ghost small', text: t('kitImprove'), disabled: !state.aiOk, onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true; status('#kitStatus', t('orAiWorking'));
          try { const out = await aiRun(TASKS.answer(state.profile, x.q, lang, job)); ta.value = out.text; box.classList.add('draft'); src.textContent = t('kitDraft'); status('#kitStatus', ''); }
          catch (err) { status('#kitStatus', t('stAiFail', { e: aiErr(err) }), 'err'); }
          b.disabled = false;
        } }),
        h('button', { type: 'button', class: 'ghost small', text: t('kitSaveAnswer'), onclick: async () => { await saveAnswer(x.q, ta.value, '#kitStatus'); } })));
    return box;
  }));
  $('#kitCoverAi').disabled = !state.aiOk;
  $('#kitTranslate').disabled = !state.aiOk;
  status('#kitStatus', '');
  showView('kit');
}

function closeKit() { showView(state.prevView === 'kit' ? 'home' : state.prevView || 'home'); renderTracker(); renderHome(); }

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
  $('#ansCommon').replaceChildren(...COMMON_QUESTIONS[lang === 'ar' ? 'ar' : 'en'].filter((q) => !have.has(norm(q))).map((q) => h('button', { type: 'button', class: 'chip', dir: 'auto', text: q, onclick: () => { $('#ansQ').value = q; $('#ansA').focus(); } })));
  if (!state.answers.length) { $('#ansList').replaceChildren(h('li', { class: 'muted small', text: t('ansEmpty') })); return; }
  $('#ansList').replaceChildren(...state.answers.map((x) => {
    const ta = h('textarea', { rows: '2', dir: 'auto', onchange: async (e) => { state.answers = editAnswer(state.answers, x.id, { a: e.target.value }); await save({ answers: state.answers }); status('#ansStatus', t('ansUpdated'), 'ok'); } });
    ta.value = x.a;
    return h('li', { class: 'card ans' },
      h('div', { class: 'title' }, h('span', { class: 'q', dir: 'auto', text: x.q }),
        h('button', { type: 'button', class: 'danger small', text: t('ansDelete'), onclick: async () => { state.answers = removeAnswer(state.answers, x.id); await save({ answers: state.answers }); renderAnswers(); } })),
      ta,
      h('div', { class: 'meta', text: [x.uses ? t('ansUses', { n: x.uses }) : '', x.source === 'captured' ? '✦' : ''].filter(Boolean).join(' ') }));
  }));
}

// ---------------- Wiring ----------------
function wire() {
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#langToggle').addEventListener('click', async () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); await saveSettings({ lang: getLang() }); renderAll(); });
  $('#themeToggle').addEventListener('click', async () => { const dark = document.documentElement.dataset.theme === 'dark'; await saveSettings({ theme: dark ? 'light' : 'dark' }); applyTheme(); renderSettings(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  // wizard
  $$('[data-ob-lang]').forEach((b) => b.addEventListener('click', async () => { setLang(b.dataset.obLang); await saveSettings({ lang: b.dataset.obLang }); renderAll(); wzGo(state.wzStep || 1); }));
  $('#wzStart').addEventListener('click', () => wzGo(2));
  $('#wzSkip').addEventListener('click', async () => { await finishWizard(); showView(state.settings.simpleMode ? 'home' : 'advanced'); if (!state.settings.simpleMode) switchTab('profile'); });
  $('#wzDrop').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#wzCv').click(); } });
  $('#wzCv').addEventListener('change', async (e) => { if (await handleCvFile(e.target.files[0], '#wzCvStatus')) setTimeout(() => wzGo(3), 700); });
  $('#wzNoCv').addEventListener('click', () => wzGo(3));
  $('#wzNext3').addEventListener('click', async () => {
    const name = $('#wzName').value.trim();
    if (!name) { status('#wzStatus3', t('wzNeedName'), 'err'); $('#wzName').focus(); return; }
    status('#wzStatus3', '');
    const parts = name.split(/\s+/);
    const changedName = name !== state.profile.name;
    await saveProfile({ ...state.profile, name, firstName: changedName || !state.profile.firstName ? parts[0] : state.profile.firstName, lastName: changedName || !state.profile.lastName ? parts.slice(1).join(' ') : state.profile.lastName, phone: $('#wzPhone').value.trim(), email: $('#wzEmail').value.trim() }, true);
    renderProfile();
    wzGo(4);
  });
  $('#wzCity').addEventListener('input', () => { state.wzCity = locIdFor($('#wzCity').value); renderCities(); });
  $('#wzNext4').addEventListener('click', async () => { if (await saveWizardCity()) wzGo(5); });
  $('#wzDone').addEventListener('click', async () => { await wizardFamiliesToKeywords(); await finishWizard(); wzGo(6); });
  $('#wzFind').addEventListener('click', () => { showView(state.settings.simpleMode ? 'home' : 'advanced'); if (state.settings.simpleMode) startSimpleJobs(); else { switchTab('jobs'); doFetchJobs(); } });

  // simple home
  $('#bigFind').addEventListener('click', startSimpleJobs);
  $('#bigFill').addEventListener('click', doFill);
  $('#bigTrack').addEventListener('click', () => { showSimpleSub('track'); renderSimpleTrack(); });
  $$('.sj-back').forEach((b) => b.addEventListener('click', () => { showSimpleSub(''); renderHome(); }));
  $('#autoStep').addEventListener('change', (e) => toggleAutoStep(e.target.checked));
  $('#aiDrafts').addEventListener('click', doAiDrafts);
  $('#cloudSubmitted').addEventListener('click', async () => {
    if (!state.lastCloud) return;
    try { await reportSubmitted(state.lastCloud.url, state.lastCloud.applicationId); status('#cloudResultText', t('cfSubmittedDone'), 'ok'); $('#cloudSubmitted').hidden = true; }
    catch (e) { status('#cloudResultText', cloudErrorText(e), 'err'); }
  });
  $('#homeGrant').addEventListener('click', grantAndFill);
  $('#toAdvanced').addEventListener('click', async () => { await saveSettings({ simpleMode: false }); showView('advanced'); switchTab('profile'); renderSettings(); });
  $('#modeToggle').addEventListener('click', async () => { await saveSettings({ simpleMode: true }); showSimpleSub(''); showView('home'); renderSettings(); });
  chrome.tabs.onActivated.addListener(() => refreshAutoStep());

  // apply kit
  $('#kitClose').addEventListener('click', closeKit);
  $('#kitCoverAi').addEventListener('click', async () => {
    if (!state.kit) return;
    status('#kitStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.coverLetter(state.profile, state.kit.job, state.kit.lang)); $('#kitCover').value = out.text; $('#kitCover').classList.add('draft'); status('#kitStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#kitStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); status('#kitStatus', t('kitCopied'), 'ok'); } catch (e) { status('#kitStatus', t('errGeneric', { e: e.message }), 'err'); } };
  $('#kitCoverCopy').addEventListener('click', () => copy($('#kitCover').value));
  $('#kitEmailCopy').addEventListener('click', () => copy(`${$('#kitSubject').value}\n\n${$('#kitBody').value}`));
  $('#kitCopyAll').addEventListener('click', () => { if (!state.kit) return; const k = { ...state.kit, coverLetter: $('#kitCover').value, email: { subject: $('#kitSubject').value, body: $('#kitBody').value }, questions: state.kit.questions.map((x, i) => ({ ...x, a: $$('#kitQs textarea')[i]?.value || x.a })) }; copy(kitText(k)); });
  $('#kitGmail').addEventListener('click', () => { const j = state.tracker.find((x) => x.id === state.kit?.entryId) || {}; openTab(gmailComposeUrl({ to: j.contactEmail || '', subject: $('#kitSubject').value, body: $('#kitBody').value })); });
  $('#kitOpen').addEventListener('click', () => { if (state.kit?.job?.url) openTab(state.kit.job.url); });
  $('#kitApplied').addEventListener('click', async () => {
    if (!state.kit) return;
    state.tracker = setStatus(state.tracker, state.kit.entryId, 'applied', { reminderDays: KIT_FOLLOWUP_DAYS });
    const u = state.tracker.find((x) => x.id === state.kit.entryId);
    if (u?.followUpAt) scheduleFollowUp(u);
    await saveTracker();
    status('#kitStatus', t('kitAppliedDone'), 'ok');
  });

  // answers
  $('#ansForm').addEventListener('submit', async (e) => { e.preventDefault(); if (await saveAnswer($('#ansQ').value, $('#ansA').value)) { $('#ansQ').value = ''; $('#ansA').value = ''; $('#ansA').classList.remove('draft'); } });
  $('#ansAi').addEventListener('click', async () => {
    const q = $('#ansQ').value.trim();
    if (!q) { $('#ansQ').focus(); return; }
    if (!state.aiOk) { status('#ansStatus', t('aiNone'), 'err'); return; }
    status('#ansStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.answer(state.profile, q, hasArabic(q) ? 'ar' : getLang())); $('#ansA').value = out.text; $('#ansA').classList.add('draft'); status('#ansStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#ansStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#ansCapture').addEventListener('change', (e) => saveSettings({ captureAnswers: e.target.value }));

  // profile
  const dz = $('#dropzone');
  $('#cvFile').addEventListener('change', (e) => handleCvFile(e.target.files[0]));
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#cvFile').click(); } });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); handleCvFile(e.dataTransfer.files[0]); });
  $('#profileForm').addEventListener('submit', (e) => { e.preventDefault(); saveProfile(readProfileForm()); });
  $('#profileForm').addEventListener('change', () => saveProfile(readProfileForm(), true));
  // AI: rewrite CV summary / translate the cover letter (drafts – the user reviews and saves)
  const aiField = async (btn, field, taskFn) => {
    if (!state.aiOk) { status('#profileSaved', t('aiNone'), 'err'); return; }
    const f = $('#profileForm').elements[field];
    btn.disabled = true; status('#profileSaved', t('orAiWorking'));
    try { const out = await aiRun(taskFn(readProfileForm(), f.value)); f.value = out.text; f.classList.add('draft'); await saveProfile(readProfileForm(), true); status('#profileSaved', t('kitDraft'), 'ok'); }
    catch (e) { status('#profileSaved', t('stAiFail', { e: aiErr(e) }), 'err'); }
    btn.disabled = false;
  };
  $('#aiSummary').addEventListener('click', (e) => aiField(e.currentTarget, 'summary', (p) => TASKS.summary(p, hasArabic(p.summary || p.name) ? 'ar' : getLang())));
  $('#aiTranslate').addEventListener('click', (e) => aiField(e.currentTarget, 'coverLetter', (p, v) => TASKS.translate(v || defaultCoverLetter(p, getLang()), hasArabic(v) ? 'en' : 'ar')));
  $('#kitTranslate').addEventListener('click', async () => {
    const v = $('#kitCover').value;
    status('#kitStatus', t('orAiWorking'));
    try { const out = await aiRun(TASKS.translate(v, hasArabic(v) ? 'en' : 'ar')); $('#kitCover').value = out.text; $('#kitCover').classList.add('draft'); status('#kitStatus', t('kitDraft'), 'ok'); }
    catch (e) { status('#kitStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#genCover').addEventListener('click', () => { const p = readProfileForm(); $('#profileForm').elements.coverLetter.value = defaultCoverLetter(p, getLang()); saveProfile(readProfileForm()); });

  // keywords
  $('#kwSuggest').addEventListener('click', () => suggestKeywords(false));
  $('#kwForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#kwInput').value.trim(); if (!v) return; if (addKeyword(v, 'manual')) saveKeywords(); showSynonyms(v); $('#kwInput').value = ''; });
  $('#kwAi').addEventListener('click', async () => {
    if (!state.aiOk) { status('#kwStatus', t('kwAiNeed'), 'err'); return; }
    status('#kwStatus', t('orAiWorking'));
    try {
      const out = await aiRun(TASKS.keywords(state.profile, state.keywords.map((k) => k.term)));
      let n = 0; parseAiKeywords(out.text).forEach((k) => { if (addKeyword(k, 'ai', false)) n++; });
      await saveKeywords();
      status('#kwStatus', t('kwAiAdded', { n }), 'ok');
    } catch (e) { status('#kwStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
  });
  $('#locForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('#locInput').value.trim();
    if (!v) return;
    const id = `custom-${norm(v).replace(/\s+/g, '-')}`;
    const custom = state.settings.customLocations || [];
    if (!allLocations().some((l) => l.id === id)) await saveSettings({ customLocations: [...custom, { id, en: v, ar: v, cc: 'sa' }] });
    if (!state.locations.includes(id)) state.locations.push(id);
    await save({ locations: state.locations });
    $('#locInput').value = '';
    renderLocations(); renderJobsControls();
  });

  // jobs
  $('#fetchJobs').addEventListener('click', doFetchJobs);
  $('#hideSenior').addEventListener('change', renderJobs);
  $('#jobsFilter').addEventListener('input', renderJobs);
  $('#boardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = parseBoardInput($('#boardInput').value);
    if (!b) { status('#boardStatus', t('boardBad'), 'err'); return; }
    if (activeBoards().some((x) => x.provider === b.provider && x.token.toLowerCase() === b.token.toLowerCase())) { status('#boardStatus', t('trDuplicate'), 'err'); return; }
    status('#boardStatus', '…');
    const r = await fetchBoard(b);
    if (r.error || !r.jobs.length) { status('#boardStatus', t('boardBad'), 'err'); return; }
    state.customBoards.push(b);
    await save({ customBoards: state.customBoards });
    $('#boardInput').value = '';
    status('#boardStatus', t('boardAdded', { n: r.jobs.length }), 'ok');
    renderBoards(); renderJobsControls();
  });
  $('#boardsReset').addEventListener('click', async () => { state.removedBoards = []; state.customBoards = []; await save({ removedBoards: [], customBoards: [] }); renderBoards(); renderJobsControls(); });

  // tracker
  $('#trForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const r = addJob(state.tracker, { title: f.elements.title.value, company: f.elements.company.value, url: f.elements.url.value, source: 'manual' });
    if (!r.added) { status('#trStatus', t('trDuplicate'), 'err'); return; }
    state.tracker = r.list;
    f.reset();
    status('#trStatus', t('trAdded'), 'ok');
    await saveTracker();
  });
  $('#trCurrent').addEventListener('click', async () => {
    const tab = await getActiveTab();
    const f = $('#trForm');
    if (tab?.url && /^https?:/.test(tab.url)) f.elements.url.value = tab.url;
    if (tab?.title) f.elements.title.value = tab.title.split(/[|–-]/)[0].trim().slice(0, 120);
  });
  $('#exportJson').addEventListener('click', () => download(`wazifati-tracker-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'wazifati', type: 'tracker', jobs: state.tracker }, null, 2), 'application/json'));
  $('#exportCsv').addEventListener('click', () => download(`wazifati-tracker-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(state.tracker), 'text/csv;charset=utf-8'));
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
    } catch (err) { status('#trStatus', t('errGeneric', { e: err.message }), 'err'); }
    e.target.value = '';
  });

  // outreach
  $('#orJob').addEventListener('change', () => { onOutreachJobChange(); regenOutreach(); });
  ['#orTemplate', '#orLang'].forEach((s) => $(s).addEventListener('change', (e) => { if (s === '#orLang') e.target.dataset.touched = '1'; regenOutreach(); }));
  ['#orCompany', '#orRole', '#orRecipient'].forEach((s) => $(s).addEventListener('change', () => { regenOutreach(); rememberContact(); }));
  $('#orEmail').addEventListener('change', rememberContact);
  $('#orGmail').addEventListener('click', () => openTab(gmailComposeUrl({ to: $('#orEmail').value.trim(), subject: $('#orSubject').value, body: $('#orBody').value })));
  $('#orMailto').addEventListener('click', () => openTab(mailtoUrl({ to: $('#orEmail').value.trim(), subject: $('#orSubject').value, body: $('#orBody').value })));
  $('#orCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${$('#orSubject').value}\n\n${$('#orBody').value}`); status('#orStatus', t('orCopied'), 'ok'); } catch (e) { status('#orStatus', t('errGeneric', { e: e.message }), 'err'); } });
  $('#orWa').addEventListener('click', () => openTab(whatsappUrl($('#orBody').value)));
  $('#orUseCover').addEventListener('click', async () => { await saveProfile({ ...state.profile, coverLetter: $('#orBody').value }, true); renderProfile(); status('#orStatus', t('orCoverSaved'), 'ok'); });
  $('#orAi').addEventListener('click', async () => {
    if (!state.aiOk) { status('#orStatus', t('kwAiNeed'), 'err'); return; }
    status('#orStatus', t('orAiWorking'));
    $('#orAi').disabled = true;
    try {
      const out = await aiRun(TASKS.coverLetter(state.profile, outreachJob(), $('#orLang').value));
      $('#orBody').value = out.text;
      status('#orStatus', '');
    } catch (e) { status('#orStatus', t('stAiFail', { e: aiErr(e) }), 'err'); }
    $('#orAi').disabled = false;
  });
  $('#orMyWa').addEventListener('change', (e) => saveSettings({ myWhatsapp: e.target.value.trim() }));
  $('#orSummary').addEventListener('click', () => openTab(whatsappUrl(dailySummaryText(state.tracker, { lang: getLang(), goal: Number(state.settings.dailyGoal) || 5 }), $('#orMyWa').value)));

  // settings
  $('#stLang').addEventListener('change', async (e) => { setLang(e.target.value); await saveSettings({ lang: e.target.value }); renderAll(); });
  $('#stTheme').addEventListener('change', async (e) => { await saveSettings({ theme: e.target.value }); applyTheme(); });
  $('#stGoal').addEventListener('change', async (e) => { await saveSettings({ dailyGoal: Math.max(1, Number(e.target.value) || 5) }); renderTracker(); });
  $('#stReminder').addEventListener('change', async (e) => { await saveSettings({ reminderDays: Math.max(0, Number(e.target.value) || 0) }); });
  $('#stOverwrite').addEventListener('change', async (e) => { await saveSettings({ overwrite: e.target.checked }); });
  $('#stAtsBtn').addEventListener('click', () => { chrome.permissions.request({ origins: ATS_ORIGINS }).then(() => renderSettings()).catch(() => {}); });
  $('#stSimple').addEventListener('change', async (e) => { await saveSettings({ simpleMode: e.target.checked }); if (e.target.checked) { showSimpleSub(''); showView('home'); } });
  $('#stNudge').addEventListener('change', (e) => saveSettings({ dailyNudge: e.target.checked }));
  $('#stNudgeNow').addEventListener('click', async () => {
    status('#nudgeStatus', '…');
    try { const r = await chrome.runtime.sendMessage({ type: 'run-nudge', force: true }); status('#nudgeStatus', r && r.ok ? (r.skipped ? t('kwEmpty') : t('nudgeResult', { n: r.count })) : t('errGeneric', { e: r?.error || '' }), r && r.ok ? 'ok' : 'err'); }
    catch (e) { status('#nudgeStatus', t('errGeneric', { e: e.message }), 'err'); }
  });
  $('#aiChrome').addEventListener('change', readProviders);
  $('#aiProviders').addEventListener('change', readProviders);
  $('#aiTest').addEventListener('click', async () => {
    const perm = ensureAiPermission();
    await readProviders();
    await perm;
    status('#aiStatus', '…');
    try { const r = await router().run({ user: 'Reply with the single word: OK', lang: 'en', maxTokens: 20, temperature: 0 }); status('#aiStatus', t('aiOkFrom', { p: r.provider }), 'ok'); }
    catch (e) { status('#aiStatus', t('aiAllFail', { e: aiErr(e) }), 'err'); }
    chromeUsageStore.get().then((u) => renderProviders(u)).catch(() => {});
  });
  $('#stExport').addEventListener('click', async () => download(`wazifati-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportAll(), null, 2), 'application/json'));
  $('#stImport').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { await importAll(JSON.parse(await file.text())); status('#stStatus', t('stRestored'), 'ok'); setTimeout(() => location.reload(), 600); } catch (err) { status('#stStatus', t('errGeneric', { e: err.message }), 'err'); }
    e.target.value = '';
  });
  $('#stDelete').addEventListener('click', async () => {
    if (!confirm(t('stConfirmDelete'))) return;
    try { await cloudDisconnect(); } catch (_) { /* offline: local data is still deleted */ }
    await clearAll();
    await chrome.alarms.clearAll();
    await chrome.alarms.create('wazifati-followup-check', { periodInMinutes: 60 });
    status('#stStatus', t('stDeleted'), 'ok');
    setTimeout(() => location.reload(), 600);
  });

  // fill
  $('#fillBtn').addEventListener('click', doFill);
  $('#grantBtn').addEventListener('click', grantAndFill);
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'fill-result') showFillResult(msg.result, null);
    else if (msg?.type === 'step-result' && msg.result?.ok && msg.result.filled) status('#homeStatus', t('toastStep', { n: msg.result.filled }).replace('{n}', String(msg.result.filled)), 'ok');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.tracker && !document.hasFocus()) { state.tracker = changes.tracker.newValue || []; renderTracker(); renderHome(); }
    if (changes.answers) { state.answers = changes.answers.newValue || []; renderAnswers(); }
    if (changes.cloud) refreshCloud();
  });
}

boot().catch((e) => { console.error('[Wazifati] boot failed', e); document.body.prepend(h('p', { class: 'status err', text: `Wazifati AI failed to start: ${e.message}` })); });
