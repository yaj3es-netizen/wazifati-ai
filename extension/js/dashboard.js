// Wazifati AI – full-page dashboard: pipeline, follow-ups, applications per week, top matches, answer bank, export/import.
// Reads and writes the same chrome.storage.local data as the side panel (local-first; nothing leaves the device).
import { t, setLang, getLang, applyI18n, detectLang, setGender } from './i18n.js';
import { effectiveGender } from './gender.js';
import { load, save, getSettings, exportAll, importAll, migrateStorage } from './storage.js';
import { jobTitle, STATUSES, setStatus, updateJob, addJob, normalizeUrl, toCSV, fromCSV, mergeImport } from './tracker.js';
import { kpis, pipeline, weeklyApplications, followUps, topMatches } from './stats.js';
import { upsertAnswer, editAnswer, removeAnswer } from './answers.js';
import { norm } from './keywords.js';
import { displayLocation } from './places.js';
import { $, h, s, download } from './dom.js';
import { icon, ic, STATUS_ICON, sourceMark } from './icons.js';

const ST_LABEL = { saved: 'stSaved', applied: 'stApplied', interview: 'stInterview', offer: 'stOffer', rejected: 'stRejected' };
const st = { tracker: [], answers: [], profile: {}, jobsCache: null, settings: {} };

const locale = () => (getLang() === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
const fmtDate = (iso, opts = { day: 'numeric', month: 'short' }) => { if (!iso) return ''; try { return new Date(iso).toLocaleDateString(locale(), opts); } catch (_) { return String(iso).slice(0, 10); } };
/** Date and time on the user's own clock (the browser's time zone), e.g. "19 Dec, 20:45". */
const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch (_) { return undefined; } };
const fmtLocalTime = (iso, loc = locale()) => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; try { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: localZone() }).format(d); } catch (_) { return d.toLocaleString(); } };
/** Icon + short text (the icon is decorative; `label` is the hover title). */
const mi = (name, text, label = '') => (text ? h('span', { class: 'mi', title: label || null }, icon(name, 13), h('span', { dir: 'auto', text: String(text) })) : null);
const empty = (ic, text, btn) => h('li', { class: 'empty' }, h('span', { class: 'e-icon' }, icon(ic, 22)), h('span', { text }), btn || null);

function status(sel, msg, kind = '') {
  const el = $(sel);
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('ok', kind === 'ok');
  el.classList.toggle('err', kind === 'err');
}
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
}
const openTab = (url) => chrome.tabs.create({ url });

async function reload() {
  const d = await load(['tracker', 'answers', 'profile', 'jobsCache']);
  st.tracker = d.tracker || [];
  st.answers = d.answers || [];
  st.profile = d.profile || {};
  st.jobsCache = d.jobsCache || null;
  st.settings = await getSettings();
}

function applyTheme() {
  const th = st.settings.theme;
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#themeLabel').textContent = t(dark ? 'menuLight' : 'menuDark');
}

async function saveTracker(list, msg) {
  st.tracker = list;
  await save({ tracker: list });
  render();
  if (msg) toast(msg);
}

function scheduleFollowUp(job) {
  if (job && job.followUpAt) chrome.runtime.sendMessage({ type: 'schedule-followup', id: job.id, when: job.followUpAt }).catch(() => {});
}

// ---------------- KPIs ----------------
function renderKpis() {
  const k = kpis(st.tracker);
  // four numbers, one calm row (offers and this week's count live in the pipeline and the chart)
  const items = [['kpiApplied', k.applied, '', ic('send')], ['kpiInterviews', k.interviews, '', ic('calendar-clock')], ['kpiResponse', `${k.responseRate}%`, '', ic('reply')], ['kpiDue', k.followUpsDue, k.followUpsDue ? 'warn' : '', ic('alarm-clock')]];
  $('#kpis').replaceChildren(...items.map(([key, v, tone, name]) => h('div', { class: `kpi${tone ? ' ' + tone : ''}`, dataset: { kpi: key } },
    h('span', { class: 'kpi-l' }, h('span', { class: 'kpi-ic' }, icon(name, 15)), h('span', { text: t(key) })), h('span', { class: 'kpi-v', text: String(v) }))));
  $('#welcome').hidden = !!(st.tracker.length || st.jobsCache?.ranked?.length);
}

// ---------------- Pipeline ----------------
function statusSelect(j) {
  return h('select', { 'aria-label': t('statusFor', { role: jobTitle(j) }), onchange: async (e) => {
    const list = setStatus(st.tracker, j.id, e.target.value, { reminderDays: Number(st.settings.reminderDays) || 0 });
    scheduleFollowUp(list.find((x) => x.id === j.id));
    await saveTracker(list, t('dbMoved', { s: t(ST_LABEL[e.target.value]) }));
  } }, ...STATUSES.map((x) => h('option', { value: x, text: t(ST_LABEL[x]), selected: x === j.status })));
}

function renderPipeline() {
  const cols = pipeline(st.tracker);
  $('#pipeCount').textContent = t('dbTracked', { n: st.tracker.length });
  $('#pipeline').replaceChildren(...STATUSES.map((stt) => h('div', { class: `col st-${stt}`, dataset: { status: stt } },
    h('div', { class: 'col-head' }, h('span', { class: `st-ic st-${stt}` }, icon(STATUS_ICON[stt], 14)), h('strong', { text: t(ST_LABEL[stt]) }), h('span', { class: 'count', text: String(cols[stt].length) })),
    cols[stt].length
      ? h('ul', {}, ...cols[stt].slice(0, 30).map((j) => h('li', { class: 'pcard' },
        h('div', { class: 'pt', dir: 'auto', text: jobTitle(j) }),
        h('div', { class: 'pm' }, mi(ic('building-2'), j.company, t('company')), j.appliedAt ? mi(ic('send'), fmtDate(j.appliedAt), t('stApplied')) : mi(ic('bookmark'), fmtDate(j.savedAt), t('stSaved'))),
        h('div', { class: 'pa' }, statusSelect(j), j.url ? h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('open')}: ${jobTitle(j)}`, title: t('open'), onclick: () => openTab(j.url) }, icon('external-link', 16)) : null))))
      : null)));
}

// ---------------- Follow-ups ----------------
function followRow(j, isDue) {
  return h('li', { class: `frow${isDue ? ' due' : ''}` },
    h('div', { class: 'fmain' }, h('strong', { dir: 'auto', text: jobTitle(j) }), h('span', { class: 'fmeta' }, mi(ic('building-2'), j.company, t('company')), mi(ic('alarm-clock'), t('dbFollowOn', { d: fmtDate(j.followUpAt, { weekday: 'short', day: 'numeric', month: 'short' }) }), t('trFollow')))),
    h('div', { class: 'fact' },
      h('button', { type: 'button', class: `write-btn small${isDue ? '' : ' ghost'}`, onclick: async () => {
        // the message is written and sent from the side panel's Messages page (confirm step, Gmail or WhatsApp)
        await save({ outreachRequest: { jobId: j.id, template: 'followup', at: Date.now() } });
        openPanel();
      } }, icon('mail', 14), t('dbWriteFollow')),
      h('button', { type: 'button', class: 'ghost small', onclick: async () => {
        const when = new Date(Math.max(Date.now(), new Date(j.followUpAt).getTime()) + 3 * 864e5).toISOString();
        const list = updateJob(st.tracker, j.id, { followUpAt: when, notifiedAt: '', followUpDone: false });
        scheduleFollowUp({ ...j, followUpAt: when });
        await saveTracker(list, t('trReminderSet', { d: fmtDate(when) }));
      } }, icon('alarm-clock-plus', 14), t('dbSnooze')),
      isDue ? h('button', { type: 'button', class: 'ghost small', onclick: async () => saveTracker(updateJob(st.tracker, j.id, { followUpDone: true }), t('dbFollowDone')) }, icon('check', 14), t('dbDone')) : null));
}

function renderFollowUps() {
  const { due, upcoming } = followUps(st.tracker);
  $('#dueCount').textContent = t('dbDueN', { n: due.length });
  $('#dueCount').classList.toggle('warn', due.length > 0);
  $('#dueCount').hidden = !due.length;
  if (!due.length && !upcoming.length) { $('#followups').replaceChildren(h('ul', { class: 'db-list' }, empty(ic('bell-off'), t('dbFollowEmpty')))); return; }
  $('#followups').replaceChildren(...[
    due.length ? h('h3', { text: t('dbDue') }) : null, due.length ? h('ul', { class: 'flist' }, ...due.map((j) => followRow(j, true))) : null,
    upcoming.length ? h('h3', { text: t('dbUpcoming') }) : null, upcoming.length ? h('ul', { class: 'flist' }, ...upcoming.map((j) => followRow(j, false))) : null].filter(Boolean));
}

// ---------------- Applications per week (SVG bar chart, no library) ----------------
function renderWeekly() {
  const weeks = weeklyApplications(st.tracker, { weeks: 8, weekStart: 0 });
  const total = weeks.reduce((a, w) => a + w.count, 0);
  $('#weeklyTotal').textContent = t('dbWeeklyTotal', { n: total });
  if (!total) { $('#weekly').replaceChildren(h('ul', { class: 'db-list' }, empty(ic('chart-column'), t('dbWeeklyEmpty')))); return; }
  const W = 560, H = 180, pad = 20, bw = (W - pad * 2) / weeks.length, max = Math.max(...weeks.map((w) => w.count), 1);
  const rtl = getLang() === 'ar';
  const bars = weeks.map((w, i) => {
    const idx = rtl ? weeks.length - 1 - i : i;
    const x = pad + idx * bw + bw * 0.2, bh = Math.round(((H - 58) * w.count) / max), y = H - 30 - bh;
    return s('g', { class: `bar${w.count ? ' has' : ' zero'}${i === weeks.length - 1 ? ' now' : ''}` },
      s('title', {}, `${t('dbWeekOf', { d: fmtDate(w.start) })}: ${w.count}`),
      s('rect', { x: x + bw * 0.12, y: w.count ? y : H - 32, width: bw * 0.36, height: w.count ? Math.max(bh, 2) : 2, rx: 3 }),
      s('text', { x: x + bw * 0.3, y: y - 6, 'text-anchor': 'middle', class: 'v' }, String(w.count)),
      s('text', { x: x + bw * 0.3, y: H - 10, 'text-anchor': 'middle', class: 'l' }, fmtDate(w.start, { day: 'numeric', month: 'short' })));
  });
  $('#weekly').replaceChildren(s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('dbWeeklyTotal', { n: total }) },
    s('line', { x1: pad, x2: W - pad, y1: H - 30, y2: H - 30, class: 'axis' }), ...bars));
}

// ---------------- Top matches ----------------
function renderMatches() {
  const ranked = st.jobsCache?.ranked || [];
  const list = topMatches(ranked, st.tracker, 8, normalizeUrl);
  $('#matchesAt').textContent = st.jobsCache?.at && list.length ? t('dbMatchesAt', { d: fmtLocalTime(st.jobsCache.at) }) : '';
  if (!list.length) {
    $('#matches').replaceChildren(empty(ic('search'), ranked.length ? t('dbMatchesAllSaved') : t('dbMatchesEmpty'), h('button', { type: 'button', class: 'small', text: t('dbOpenPanel'), onclick: openPanel })));
    return;
  }
  $('#matches').replaceChildren(...list.map((j) => {
    const sc = j.match?.score ?? 0;
    return h('li', { class: 'mrow' },
      h('span', { class: `score${sc >= 60 ? '' : sc >= 40 ? ' mid' : ' low'}`, text: `${sc}%` }),
      h('div', { class: 'fmain' }, h('strong', { dir: 'auto', text: jobTitle(j) }), h('span', { class: 'fmeta' }, j.source ? sourceMark(j.source, j.source) : null, mi(ic('building-2'), j.company, t('company')), mi(ic('map-pin'), displayLocation(j.location, getLang()), t('place')))),
      h('div', { class: 'fact' },
        h('button', { type: 'button', class: 'icon sm save-btn', 'aria-label': `${t('saveTracker')}: ${jobTitle(j)}`, title: t('saveTracker'), onclick: async () => {
          const r = addJob(st.tracker, j);
          if (!r.added) { toast(t('trDuplicate')); return; }
          await saveTracker(r.list, t('trAdded'));
        } }, icon('bookmark', 16)),
        h('button', { type: 'button', class: 'icon sm', 'aria-label': `${t('open')}: ${jobTitle(j)}`, title: t('open'), onclick: () => openTab(j.url) }, icon('external-link', 16))));
  }));
}

// ---------------- Answer bank ----------------
function renderAnswers() {
  const q = norm($('#ansSearch').value || '');
  const items = st.answers.filter((x) => !q || norm(`${x.q} ${x.a}`).includes(q));
  $('#ansCount').textContent = String(st.answers.length);
  if (!st.answers.length) { $('#answers').replaceChildren(empty(ic('message-square-text'), t('ansEmpty'))); return; }
  if (!items.length) { $('#answers').replaceChildren(empty(ic('search-x'), t('dbNoAnsMatch'))); return; }
  $('#answers').replaceChildren(...items.map((x) => {
    const ta = h('textarea', { rows: '2', dir: 'auto', 'aria-label': x.q, onchange: async (e) => { st.answers = editAnswer(st.answers, x.id, { a: e.target.value }); await save({ answers: st.answers }); toast(t('ansUpdated')); } });
    ta.value = x.a;
    return h('li', { class: 'arow' },
      h('div', { class: 'row between' }, h('strong', { class: 'q', dir: 'auto', text: x.q }),
        h('span', { class: 'row' }, x.uses ? h('span', { class: 'subtle', text: t('ansUses', { n: x.uses }) }) : null,
          h('button', { type: 'button', class: 'icon sm danger', 'aria-label': `${t('ansDelete')}: ${x.q}`, title: t('ansDelete'), onclick: async () => { st.answers = removeAnswer(st.answers, x.id); await save({ answers: st.answers }); renderAnswers(); toast(t('dbAnsDeleted')); } }, icon('trash-2', 15)))),
      ta);
  }));
}

// ---------------- Render all ----------------
function render() {
  applyI18n(document, getLang());
  document.title = `${t('dbTitle')} · ${t('appName')}`;
  renderKpis();
  renderPipeline();
  renderFollowUps();
  renderWeekly();
  renderMatches();
  if (!document.activeElement || !$('#answers').contains(document.activeElement)) renderAnswers();
  applyTheme();
}

function openPanel() {
  // sidePanel.open must run inside the click (user gesture)
  chrome.windows.getCurrent().then((w) => chrome.sidePanel.open({ windowId: w.id })).catch(() => openTab(chrome.runtime.getURL('sidepanel.html')));
}

function showPane(name) {
  document.querySelectorAll('[data-dbtab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.dbtab === name)));
  ['matches', 'answers', 'data'].forEach((p) => { $(`#pane-${p}`).hidden = p !== name; });
}

function closeMenu() { if (!$('#menu').hidden) { $('#menu').hidden = true; $('#menuBtn').setAttribute('aria-expanded', 'false'); } }

function wire() {
  $('#menuBtn').addEventListener('click', (e) => { e.stopPropagation(); const open = $('#menu').hidden; $('#menu').hidden = !open; $('#menuBtn').setAttribute('aria-expanded', String(open)); if (open) $('#menu [role=menuitem]').focus(); });
  $('#menu').addEventListener('click', (e) => { if (e.target.closest('[role=menuitem]')) closeMenu(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#menu').hidden) { closeMenu(); $('#menuBtn').focus(); }
    if (!$('#menu').hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const items = [...document.querySelectorAll('#menu [role=menuitem]')];
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  document.querySelectorAll('[data-dbtab]').forEach((b) => b.addEventListener('click', () => showPane(b.dataset.dbtab)));
  $('#openPanel').addEventListener('click', openPanel);
  $('#welcomeOpen').addEventListener('click', openPanel);
  $('#langToggle').addEventListener('click', async () => {
    setLang(getLang() === 'ar' ? 'en' : 'ar');
    st.settings = { ...st.settings, lang: getLang() };
    await save({ settings: st.settings });
    render();
  });
  $('#themeToggle').addEventListener('click', async () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    st.settings = { ...st.settings, theme: dark ? 'light' : 'dark' };
    await save({ settings: st.settings });
    applyTheme();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  $('#ansSearch').addEventListener('input', renderAnswers);
  $('#ansForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const empty = [$('#ansQ'), $('#ansA')].filter((f) => !f.value.trim());
    [$('#ansQ'), $('#ansA')].forEach((f) => f.toggleAttribute('aria-invalid', empty.includes(f)));
    if (empty.length) { empty[0].focus(); status('#ansStatus', t('needAnswer'), 'err'); return; }
    const r = upsertAnswer(st.answers, { q: $('#ansQ').value, a: $('#ansA').value, source: 'user' });
    if (!r.item) { status('#ansStatus', t('ansRejected'), 'err'); return; }
    st.answers = r.list;
    await save({ answers: st.answers });
    $('#ansQ').value = ''; $('#ansA').value = '';
    status('#ansStatus', r.updated ? t('ansUpdated') : t('ansSaved'), 'ok');
    renderAnswers();
  });
  const day = () => new Date().toISOString().slice(0, 10);
  $('#exportBackup').addEventListener('click', async () => { download(`wazifati-backup-${day()}.json`, JSON.stringify(await exportAll(), null, 2), 'application/json'); status('#dataStatus', t('dbExported'), 'ok'); });
  $('#exportCsv').addEventListener('click', () => { download(`wazifati-tracker-${day()}.csv`, toCSV(st.tracker), 'text/csv;charset=utf-8'); status('#dataStatus', t('dbExported'), 'ok'); });
  $('#importBackup').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { await importAll(JSON.parse(await file.text())); await save({ onboardingDone: true }); await reload(); applyTheme(); render(); status('#dataStatus', t('stRestored'), 'ok'); }
    catch (err) { status('#dataStatus', t('errGeneric', { e: err.message }), 'err'); }
    e.target.value = '';
  });
  $('#importTracker').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      let entries;
      if (/\.json$/i.test(file.name) || /^\s*[[{]/.test(text)) { const data = JSON.parse(text); entries = Array.isArray(data) ? data : data.jobs || data.data?.tracker || []; }
      else entries = fromCSV(text);
      const r = mergeImport(st.tracker, entries);
      await saveTracker(r.list);
      status('#dataStatus', t('imported', { a: r.added, s: r.skipped }), 'ok');
    } catch (err) { status('#dataStatus', t('errGeneric', { e: err.message }), 'err'); }
    e.target.value = '';
  });
  document.querySelectorAll('label.button').forEach((l) => l.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); l.querySelector('input')?.click(); } }));
  let pending;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !['tracker', 'answers', 'profile', 'jobsCache', 'settings'].some((k) => k in changes)) return;
    clearTimeout(pending);
    pending = setTimeout(async () => {
      const langBefore = getLang();
      await reload();
      if (st.settings.lang && st.settings.lang !== langBefore) setLang(st.settings.lang);
      applyTheme();
      render();
    }, 150);
  });
}

async function boot() {
  await migrateStorage();
  await reload();
  setLang(st.settings.lang || detectLang(navigator.language));
  setGender(effectiveGender(st.profile));
  applyTheme();
  wire();
  render();
}

boot().catch((e) => { console.error('[Wazifati] dashboard failed', e); document.body.prepend(h('p', { class: 'status err', text: t('dbBootFail', { e: e.message }, getLang() === 'ar' || detectLang() === 'ar' ? 'ar' : 'en') })); });
