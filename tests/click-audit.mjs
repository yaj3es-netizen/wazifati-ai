// v2.2 click audit: clicks EVERY visible button, link, toggle, menu item, tab, chip and select in the side panel (all
// screens), the dashboard, help, welcome and privacy pages, in English and Arabic, light and dark, and asserts that each
// one does something real: the page changes, a sheet/menu opens, a tab or download starts, storage or the clipboard
// changes, a file picker opens or a message goes to the service worker. Dead controls fail the run.
// Usage: node tests/click-audit.mjs   (WAZIFATI_EXT=<dir> to audit an unzipped release)
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep, fx, makeChecker, root, textProblems, watchErrors } from './lib.mjs';

const { results, check } = makeChecker();
const t0 = Date.now();
const errors = [];
const ONLY = process.env.AUDIT_ONLY || '';
const COMBOS = [['en', 'light'], ['ar', 'dark'], ['ar', 'light'], ['en', 'dark']].filter(([l, th]) => !ONLY || ONLY === `${l}-${th}`);
const audited = [];
const dead = [];
const closures = [];
// The last control clicked before each side-panel reload, so a reload that hangs names the control that left the panel
// in that state (AUDIT_VERBOSE=1 prints every reload; a failed reload always prints and rethrows with it).
let lastClicked = '(none)';
const reloadMs = [];
async function reloadLogged(P, why) {
  const t = Date.now();
  if (process.env.AUDIT_VERBOSE) console.log(`  reload (${why}) after ${lastClicked}`);
  try { await P.reload(); reloadMs.push(Date.now() - t); if (process.env.AUDIT_VERBOSE) console.log(`    reloaded in ${Date.now() - t} ms`); }
  catch (e) { console.log(`  RELOAD FAILED (${why}) after ${lastClicked} in ${Date.now() - t} ms: ${e.message.split('\n')[0]}`); e.message = `${e.message}\n  last control clicked before this reload: ${lastClicked}`; throw e; }
}

// ---------- in-page instrumentation ----------
async function instrument(P) {
  await P.evaluate(() => {
    if (window.__audit) return;
    const a = window.__audit = { mut: 0, tabs: 0, msgs: 0, dl: 0, clip: 0, store: 0, events: 0, nav: 0 };
    new MutationObserver((ms) => { a.mut += ms.length; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    if (globalThis.chrome?.tabs?.create) { const c = chrome.tabs.create.bind(chrome.tabs); chrome.tabs.create = async (o) => { a.tabs++; return { id: -1, url: o.url }; }; window.__realTabsCreate = c; }
    if (globalThis.chrome?.tabs?.update) { chrome.tabs.update = async () => { a.tabs++; return {}; }; }
    if (globalThis.chrome?.runtime?.sendMessage) { const s = chrome.runtime.sendMessage.bind(chrome.runtime); chrome.runtime.sendMessage = (m, ...r) => { a.msgs++; return s(m, ...r); }; }
    if (globalThis.chrome?.sidePanel?.open) chrome.sidePanel.open = async () => { a.tabs++; };
    if (globalThis.chrome?.storage?.onChanged) chrome.storage.onChanged.addListener(() => { a.store++; });
    // a real link that opens in a new tab is never dead, even when the new tab is slow to report itself (external sites)
    document.addEventListener('click', (e) => { const l = e.target.closest?.('a[href][target="_blank"]'); if (l && !e.defaultPrevented && /^https?:/.test(l.href)) a.tabs++; }, true);
    const oc = URL.createObjectURL; URL.createObjectURL = (b) => { a.dl++; return oc.call(URL, b); };
    if (navigator.clipboard) { navigator.clipboard.writeText = async () => { a.clip++; }; }
    ['change', 'input', 'toggle'].forEach((ev) => document.addEventListener(ev, () => { a.events++; }, true));
    window.addEventListener('beforeunload', () => { a.nav++; });
  });
}
const snap = (P) => P.evaluate(() => ({ ...window.__audit }));

/** Visible, enabled, clickable controls with a stable selector each (repeated list items: first two of a kind). */
async function controls(P, scope = 'body') {
  return P.evaluate((scopeSel) => {
    const root = document.querySelector(scopeSel) || document.body;
    const sel = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="switch"], input[type="checkbox"], select, summary, label.chip';
    const vis = (el) => { if (el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); const st = getComputedStyle(el); if (el.matches('input[type=checkbox]')) { const lab = el.closest('label'); if (lab) { const lr = lab.getBoundingClientRect(); return lr.width > 0 && lr.height > 0; } } return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
    const path = (el) => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      let e = el;
      while (e && e !== document.body) {
        if (e.id) { parts.unshift(`#${CSS.escape(e.id)}`); break; }
        const p = e.parentElement; if (!p) break;
        const same = [...p.children].filter((c) => c.tagName === e.tagName);
        parts.unshift(`${e.tagName.toLowerCase()}:nth-of-type(${same.indexOf(e) + 1})`);
        e = p;
      }
      return parts.join(' > ');
    };
    const kinds = new Map();
    const out = [];
    for (const el of root.querySelectorAll(sel)) {
      if (!vis(el) || el.disabled || el.closest('[aria-hidden="true"]')) continue;
      if (el.matches('label.chip') && !el.querySelector('input')) continue;
      if (el.matches('[role=button]') && el.tagName === 'LABEL' && el.querySelector('input[type=file]')) { /* file picker label */ }
      const li = el.closest('li');
      const kind = li ? `${li.parentElement?.id || ''}|${el.className}|${el.getAttribute('role') || el.tagName}|${el.dataset.tab || ''}` : '';
      if (kind) { const n = kinds.get(kind) || 0; if (n >= 2) continue; kinds.set(kind, n + 1); }
      const labelEl = el.matches('input') ? (el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('.srow, .row')) : null;
      const label = (el.getAttribute('aria-label') || (labelEl && labelEl.textContent) || el.textContent || el.value || el.title || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50);
      out.push({ key: path(el), label, tag: el.tagName.toLowerCase(), type: el.type || '' });
    }
    return out;
  }, scope);
}

async function clickAndJudge(P, ctx, c, { pageLabel }) {
  lastClicked = `${pageLabel} "${c.label}" (${c.key})`;
  const el = await P.$(c.key);
  if (!el || !(await el.isVisible())) return 'gone';
  await instrument(P);
  const before = await snap(P);
  const pagesBefore = ctx.pages().length;
  let chooser = false, popup = false;
  const onChooser = () => { chooser = true; };
  const onPage = () => { popup = true; };
  P.on('filechooser', onChooser);
  ctx.on('page', onPage);
  const urlBefore = P.url();
  try {
    if (c.tag === 'select') {
      const opts = await el.evaluate((s) => [...s.options].filter((o) => !o.disabled).map((o) => o.value));
      const cur = await el.inputValue();
      const next = opts.find((v) => v !== cur);
      if (next === undefined) return 'single-option';
      await el.selectOption(next);
    } else if (c.tag === 'input' && c.type === 'checkbox') {
      const lab = await el.evaluateHandle((x) => x.closest('label') || x);
      await lab.asElement().click({ timeout: 3000 });
    } else await el.click({ timeout: 3000 });
  } catch (e) {
    P.off('filechooser', onChooser); ctx.off('page', onPage);
    return `click failed: ${e.message.split('\n')[0]}`;
  }
  await sleep(c.tag === 'a' ? 500 : 380);
  P.off('filechooser', onChooser); ctx.off('page', onPage);
  let after;
  try { after = await snap(P); } catch (_) { after = { ...before, nav: before.nav + 1 }; }
  const navigated = P.url() !== urlBefore || after.nav > before.nav;
  const effects = [];
  for (const k of ['mut', 'tabs', 'msgs', 'dl', 'clip', 'store', 'events']) if ((after?.[k] || 0) > (before[k] || 0)) effects.push(k);
  if (chooser) effects.push('filechooser');
  if (popup || ctx.pages().length > pagesBefore) effects.push('page');
  if (navigated) effects.push('nav');
  // close extra pages opened by the click
  for (const p of ctx.pages().slice(pagesBefore)) if (p !== P) await p.close().catch(() => {});
  return effects;
}

async function resetUi(P) {
  await P.keyboard.press('Escape').catch(() => {});
  await P.evaluate(() => { const s = document.querySelector('#sheet'); if (s && !s.hidden) s.querySelector('.sheet-scrim')?.click(); const t = document.querySelector('#tour'); if (t && !t.hidden) document.querySelector('#tourSkip')?.click(); }).catch(() => {});
}

// ---------- side panel screens ----------
const SCREENS = {
  home: async (P) => { await P.click('.tabs [data-tab="home"]'); },
  menu: async (P) => { await P.click('.tabs [data-tab="home"]'); await P.click('#menuBtn'); },
  jobs: async (P) => { await P.click('.tabs [data-tab="jobs"]'); await P.evaluate(() => document.querySelectorAll('#tab-jobs details').forEach((d) => { d.open = true; })); },
  filters: async (P) => { await P.click('.tabs [data-tab="jobs"]'); if (await P.isHidden('#filters')) await P.click('#filterBtn'); },
  job: async (P) => { await P.click('.tabs [data-tab="jobs"]'); await P.click('#jobsList .jrow .jrow-main'); await P.waitForSelector('#jobView:not([hidden])'); await P.waitForFunction(() => !/…/.test(document.querySelector('#gapStatus').textContent), null, { timeout: 8000 }).catch(() => {}); },
  jobPrep: async (P) => { await SCREENS.job(P); await P.click('#insPrepBtn'); },
  kit: async (P) => { await SCREENS.job(P); await P.click('#jvKit'); await P.waitForSelector('#kit:not([hidden])'); },
  keywords: async (P) => { await P.click('.tabs [data-tab="jobs"]'); await P.evaluate(() => { document.querySelector('#kwBox').open = true; }); await P.click('#kwBox .sublink'); },
  tracker: async (P) => { await P.click('.tabs [data-tab="tracker"]'); await P.evaluate(() => { document.querySelector('#trAdd').open = true; }); const m = await P.$('#trList .tr-main'); if (m && (await m.getAttribute('aria-expanded')) !== 'true') await m.click(); },
  outreach: async (P) => { await P.click('.tabs [data-tab="tracker"]'); await P.click('#tab-tracker .sublink'); await P.evaluate(() => document.querySelectorAll('#tab-outreach details').forEach((d) => { d.open = true; })); },
  profile: async (P) => { await P.click('.tabs [data-tab="profile"]'); },
  answers: async (P) => { await P.click('.tabs [data-tab="profile"]'); await P.click('#tab-profile .sublink'); },
  settings: async (P) => { await P.click('.tabs [data-tab="settings"]'); await P.evaluate(() => document.querySelectorAll('#tab-settings details').forEach((d) => { d.open = true; })); },
};
const SCOPE = { menu: '#menu', home: 'body', jobs: 'body', filters: '#filters', job: '#jobView', jobPrep: '#jobView', kit: '#kit', keywords: '#tab-keywords', tracker: '#tab-tracker', outreach: '#tab-outreach', profile: '#tab-profile', answers: '#tab-answers', settings: '#tab-settings' };

async function openPanel(ctx, sw) {
  const wait = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('sidepanel.html') });
  await sw.evaluate(() => chrome.windows.create({ url: chrome.runtime.getURL('sidepanel.html'), type: 'popup', width: 420, height: 860 }));
  const P = await wait;
  await P.setViewportSize({ width: 420, height: 860 });
  return P;
}

async function auditCombo(lang, theme) {
  const ar = lang === 'ar';
  const tag = `${lang}-${theme}`;
  const { ctx, extId, sw } = await launch(`audit-${tag}`, { locale: ar ? 'ar-SA' : 'en-US', lang: ar ? 'ar' : 'en-US', dark: theme === 'dark' });
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().endsWith('/models') ? '{"data":[{"id":"models/gemini-3.5-flash-lite"}]}' : '{"choices":[{"message":{"content":"Draft text."}}]}' }));
  for (const p of ctx.pages()) if (/onboarding/.test(p.url())) await p.close();
  // a job page in the browser window, so "Fill this page" and "Save this job" are live
  await ctx.route('https://careers.example-sa.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><head><title>Data Analyst</title><script type="application/ld+json">{"@type":"JobPosting","title":"Data Analyst","hiringOrganization":{"name":"Example"},"jobLocation":{"address":{"addressLocality":"Makkah"}},"datePosted":"2026-12-18"}</script></head><body><form><label>Name <input name="name"></label><label>Email <input name="email"></label></form></body></html>' }));
  const jobTab = await ctx.newPage();
  await jobTab.goto('https://careers.example-sa.com/jobs/1');

  // ---- wizard (fresh profile) ----
  let W;
  let crashed = false;
  const openW = async () => {
    W = await openPanel(ctx, sw);
    W.setDefaultTimeout(6000);
    watchErrors(W, `audit-${tag}-wizard`, errors);
    W.on('crash', () => { crashed = true; });
  };
  await openW();
  await W.evaluate(async (th) => { await chrome.storage.local.set({ settings: { lang: '', theme: th, liGapMs: 0, webGapMs: 0 } }); }, theme);
  await W.reload();
  await W.waitForSelector('#wizard:not([hidden])');
  const wzSnap = await W.evaluate(() => chrome.storage.local.get(null));
  const wzRestore = async () => { await W.evaluate(async (s) => { await chrome.storage.local.clear(); await chrome.storage.local.set(s); }, wzSnap); await reloadLogged(W, 'wizard restore'); await W.waitForSelector('#wizard [data-step="1"]:not([hidden])'); };
  for (const c of await controls(W, '#wizard [data-step="1"]')) {
    const eff = await clickAndJudge(W, ctx, c, { pageLabel: 'wizard' });
    record(tag, 'wizard', c, eff);
    await resetUi(W);
    await wzRestore();
  }
  // complete the first run through the UI
  await W.setInputFiles('#wzCv', fx('cv-makkah.txt'));
  await W.waitForFunction(() => /ok|err/.test(document.querySelector('#wzCvStatus').className), null, { timeout: 20000 });
  await W.click('#wzGo');
  await W.waitForSelector('#tab-jobs:not([hidden])', { timeout: 90000 });
  await W.waitForSelector('#tour:not([hidden])', { timeout: 5000 }).catch(() => {});
  // tour controls
  const openTour = async (k) => {
    await resetUi(W);
    if (await W.isHidden('#tour')) { await W.click('#menuBtn'); await W.click('#tourBtn'); await W.waitForSelector('#tour:not([hidden])'); }
    for (let i = 0; i < k; i++) { await W.click('#tour button.primary, #tourNext'); await sleep(120); }
  };
  const seenTour = new Set();
  for (let k = 0; k < 5; k++) {
    await openTour(k).catch(() => {});
    if (await W.isHidden('#tour')) break;
    for (const c of await controls(W, '#tour')) {
      if (seenTour.has(c.label + c.key)) continue; seenTour.add(c.label + c.key);
      await openTour(k).catch(() => {});
      const eff = await clickAndJudge(W, ctx, c, { pageLabel: `tour step ${k + 1}` }); record(tag, `tour${k + 1}`, c, eff);
    }
    await resetUi(W);
  }
  await resetUi(W);
  // seed: one applied job with a due follow-up, one answer, one alert
  await W.evaluate(async () => {
    const { tracker = [], jobsCache } = await chrome.storage.local.get(['tracker', 'jobsCache']);
    const j = jobsCache.ranked[0];
    const past = new Date(Date.now() - 864e5).toISOString();
    tracker.unshift({ id: 'auditjob', title: j.title, company: j.company || 'Co', location: j.location, url: j.url, status: 'applied', savedAt: past, appliedAt: past, followUpAt: past, updatedAt: past, contactEmail: 'hr@example.sa', contactPhone: '0551234567', source: j.source, matchScore: 70 });
    await chrome.storage.local.set({ tracker, answers: [{ id: 'ans1', q: 'Why us?', a: 'Because.', uses: 2 }], alerts: [{ id: 'al1', cityId: 'makkah', days: 15, remote: true, seen: [] }], tourDone: true });
  });
  const snapshot = await W.evaluate(() => chrome.storage.local.get(null));
  const restore = async () => { await W.evaluate(async (s) => { await chrome.storage.local.clear(); await chrome.storage.local.set(s); }, snapshot); await fresh(); };
  const fresh = async () => { await reloadLogged(W, 'fresh'); await W.waitForSelector('body[data-ready="1"]'); await sleep(60); };
  await restore();

  for (const [name, nav] of Object.entries(SCREENS)) {
    await restore();
    await nav(W);
    await sleep(200);
    const probs = await textProblems(W);
    check(`${tag} ${name}: no null/undefined/NaN/raw keys on screen`, probs.length === 0, probs.join(' ; '));
    const list = await controls(W, SCOPE[name]);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      try {
        const eff = await clickAndJudge(W, ctx, c, { pageLabel: name });
        record(tag, name, c, eff);
        const changed = Array.isArray(eff) && (eff.includes('store') || eff.includes('nav'));
        if (changed) await restore(); else await fresh();
        await nav(W).catch((e) => console.log(`  nav ${name} failed: ${e.message.split('\n')[0]}`));
        await sleep(80);
      } catch (e) {
        // The side panel page went away. A renderer crash (Chromium, not the extension) is retried once for this control;
        // a page closed for any other reason is recorded and fails the run.
        if (!W.isClosed() || closures.filter((x) => x.tag === tag).length >= 3) throw e;
        closures.push({ tag, screen: name, after: list[i - 1]?.label || '(screen open)', crash: crashed });
        console.log(`  panel page closed on ${tag} ${name} after "${list[i - 1]?.label || '(screen open)'}" (renderer crash: ${crashed}) - reopening`);
        crashed = false;
        await openW(); await restore(); await nav(W).catch(() => {}); i--;
      }
    }
  }
  await W.close();

  // ---- dashboard + static pages ----
  for (const pg of ['dashboard.html', 'help.html', 'onboarding.html', 'privacy.html']) {
    const D = await ctx.newPage();
    D.setDefaultTimeout(6000);
    watchErrors(D, `audit-${tag}-${pg}`, errors);
    await D.goto(`chrome-extension://${extId}/${pg}`);
    await sleep(500);
    const probs = await textProblems(D);
    check(`${tag} ${pg}: no null/undefined/NaN/raw keys on screen`, probs.length === 0, probs.join(' ; '));
    const reopen = async () => { if (!D.url().includes(pg)) await D.goto(`chrome-extension://${extId}/${pg}`); await sleep(150); };
    if (pg === 'dashboard.html') await D.evaluate(() => { document.querySelectorAll('[data-dbtab]').forEach((b) => b.click()); document.querySelector('[data-dbtab]')?.click(); });
    const list = [];
    if (pg === 'dashboard.html') {
      for (const pane of ['matches', 'answers', 'data']) { await D.click(`[data-dbtab="${pane}"]`); await sleep(100); list.push(...(await controls(D)).map((c) => ({ ...c, pane }))); }
    } else list.push(...(await controls(D)));
    const seen = new Set();
    for (const c of list) {
      if (seen.has(c.key)) continue; seen.add(c.key);
      await reopen();
      if (c.pane) { await D.click(`[data-dbtab="${c.pane}"]`); await sleep(80); }
      if (c.key.includes('#menu ') || c.key.startsWith('#dashTheme') || /menu/.test(c.key)) { if (await D.$('#menuBtn') && (await D.isHidden('#menu'))) await D.click('#menuBtn').catch(() => {}); }
      const eff = await clickAndJudge(D, ctx, c, { pageLabel: pg });
      record(tag, pg, c, eff);
      await resetUi(D);
      // a control that changed storage (language, theme, data) is undone before the next one, so every control is
      // judged on the same page state (the language button would otherwise hide the other language's controls)
      if (Array.isArray(eff) && (eff.includes('store') || eff.includes('nav'))) { await D.evaluate(async (s) => { await chrome.storage.local.clear(); await chrome.storage.local.set(s); }, snapshot).catch(() => {}); await D.goto(`chrome-extension://${extId}/${pg}`); await sleep(250); }
    }
    await D.close();
  }
  await jobTab.close();
  await ctx.close();
}

function record(tag, screen, c, eff) {
  const ok = Array.isArray(eff) ? eff.length > 0 : eff === 'single-option';
  const row = { tag, screen, label: c.label, key: c.key, effects: Array.isArray(eff) ? eff.join('+') : eff, ok };
  if (process.env.AUDIT_VERBOSE) console.log(`  ${(Date.now() - t0) / 1000 | 0}s ${screen} "${c.label}" -> ${row.effects}`);
  audited.push(row);
  if (!ok) { dead.push(row); console.log(`DEAD  ${tag} ${screen}: "${c.label}" (${c.key}) -> ${row.effects || 'no effect'}`); }
}

for (const [l, th] of COMBOS) await auditCombo(l, th);
const real = audited.filter((r) => Array.isArray(r.effects.split) && r.effects !== 'gone' && r.effects !== 'single-option');
const perCombo = Object.fromEntries(COMBOS.map(([l, th]) => [`${l}-${th}`, audited.filter((r) => r.tag === `${l}-${th}` && r.effects !== 'gone').length]));
check(`click audit: every control does something (${audited.filter((r) => r.effects !== 'gone').length} clicks, ${JSON.stringify(perCombo)})`, dead.length === 0, dead.map((d) => `${d.tag} ${d.screen} "${d.label}" ${d.key} ${d.effects}`).join('\n'));
check(`click audit: the side panel never closed except by a Chromium renderer crash (${closures.length} reopened: ${JSON.stringify(closures)})`, closures.every((x) => x.crash), JSON.stringify(closures));
// the panel must stay fast to load however often it is reopened (an external-file icon sprite made every load 1–2.5 s
// and slower on each reload until the 6 s timeout ended the run)
const sorted = [...reloadMs].sort((a, b) => a - b);
const median = sorted[sorted.length >> 1] || 0;
check(`click audit: the side panel loads fast on every reload (${reloadMs.length} reloads, median ${median} ms, max ${sorted[sorted.length - 1] || 0} ms)`, reloadMs.length > 0 && median < 1000, `median ${median} ms`);
const relevant = errors.filter((e) => !/Failed to load resource/.test(e));
check('click audit: no console errors while clicking everything', relevant.length === 0, relevant.slice(0, 10).join('\n'));
fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
fs.writeFileSync(path.join(root, 'test-output', 'click-audit.json'), JSON.stringify({ perCombo, total: audited.length, dead, audited }, null, 1));
const failed = results.filter((r) => !r.ok);
console.log(`\nAUDIT: ${results.length - failed.length}/${results.length} checks passed · ${audited.filter((r) => r.effects !== 'gone').length} controls clicked · ${dead.length} dead · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(failed.length ? 1 : 0);
