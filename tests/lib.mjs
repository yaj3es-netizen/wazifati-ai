// Shared helpers for the v2.2 browser tests: launch Chromium with the extension, route every network source to recorded or
// synthetic fixtures (job APIs, LinkedIn, Google, WhatsApp Web, Gmail), shift fixture dates so "last 15 days" stays true.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..');
export const EXT = process.env.WAZIFATI_EXT || path.join(root, 'extension');
export const fx = (f) => path.join(here, 'fixtures', f);
export const api = (f) => fs.readFileSync(path.join(here, 'fixtures/api', f), 'utf8');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const LIVE = !!process.env.E2E_LIVE;

export function makeChecker() {
  const results = [];
  const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 500) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + String(detail).slice(0, 500)}`); };
  return { results, check };
}

export const proxy = (() => {
  const pv = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY;
  if (!pv) return undefined;
  const u = new URL(pv);
  return { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' };
})();

// Fixtures were recorded on 2026-12-19; move every date by the same offset so they stay "recent".
const CAPTURED = Date.UTC(2026, 11, 19);
export function shiftDates(text) {
  const off = Date.now() - CAPTURED;
  if (Math.abs(off) < 864e5) return text;
  return text.replace(/\b(20\d\d)-(\d\d)-(\d\d)(T[\d:.]+Z?)?/g, (m, y, mo, d, tm) => {
    const t = Date.UTC(+y, +mo - 1, +d) + off;
    const s = new Date(t).toISOString();
    return tm ? s.slice(0, 10) + tm : s.slice(0, 10);
  });
}
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

/** Synthetic LinkedIn job cards (same markup as the public job search). */
export function linkedinCards(items) {
  return items.map(([id, title, company, loc, ago]) => `<li><div class="base-card base-search-card job-search-card" data-entity-urn="urn:li:jobPosting:${id}"><a class="base-card__full-link absolute" href="https://sa.linkedin.com/jobs/view/${title.toLowerCase().replace(/\W+/g, '-')}-${id}?position=1&amp;refId=x"><span class="sr-only">${title}</span></a><div class="base-search-card__info"><h3 class="base-search-card__title">${title}</h3><h4 class="base-search-card__subtitle"><a class="hidden-nested-link" href="https://www.linkedin.com/company/x">${company}</a></h4><div class="base-search-card__metadata"><span class="job-search-card__location">${loc}</span><time class="job-search-card__listdate" datetime="${daysAgo(ago)}">${ago} days ago</time></div></div></div></li>`).join('\n');
}

const LI_MAKKAH = [
  [4100000001, 'Data Analyst', 'Umm Al-Qura Holding', 'Mecca, Makkah, Saudi Arabia', 2],
  [4100000002, 'Business Intelligence Analyst', 'Makkah Clock Royal Tower', 'Mecca, Makkah, Saudi Arabia', 4],
  [4100000003, 'Junior Software Developer', 'Tawuniya', 'Makkah Region', 6],
  [4100000004, 'IT Support Technician', 'Saudi German Health', 'Mecca, Saudi Arabia', 1],
  [4100000005, 'Reporting Analyst', 'Al Rajhi Bank', 'Makkah, Makkah Province, Saudi Arabia', 9],
  [4100000006, 'Senior Data Engineer', 'Hajj Ministry Partner', 'Mecca, Makkah, Saudi Arabia', 3],
  [4100000007, 'Data Analyst', 'Jeddah Retail Co', 'Jeddah, Makkah, Saudi Arabia', 2],
  [4100000008, 'Software Engineer', 'Taif Tech', 'Taif, Makkah, Saudi Arabia', 5],
  [4100000009, 'Data Analyst', 'Veolia', 'Riyadh, RIYADH, Saudi Arabia', 2],
  [4100000010, 'Housekeeping Supervisor', 'Hilton', 'Mecca, Makkah, Saudi Arabia', 2],
  [4100000011, 'محلل بيانات', 'شركة مكة للتنمية', 'مكة المكرمة، السعودية', 3],
  [4100000012, 'Data Analyst', 'Old Posting Co', 'Mecca, Makkah, Saudi Arabia', 40],
];
const LI_JEDDAH = [
  [4200000001, 'Data Analyst', 'Jeddah Retail Co', 'Jeddah, Makkah, Saudi Arabia', 2],
  [4200000002, 'BI Analyst', 'Red Sea Global', 'Jeddah, Saudi Arabia', 3],
  [4200000003, 'Software Developer', 'Salla', 'Jeddah, Makkah Province, Saudi Arabia', 1],
];

/** Google results page (synthetic, same structure as google.com/search). */
export function googleResults(q) {
  const social = /x\.com|linkedin\.com\/posts/.test(q);
  const items = social
    ? [['https://x.com/makkahjobs/status/1870000000000000001', 'وظائف مكة on X: "نوظف محلل بيانات في مكة المكرمة للتواصل واتساب 0551234567"', `${daysAgo(2)} · نوظف محلل بيانات في مكة المكرمة، خبرة سنة، للتواصل واتساب 0551234567 أو hr@makkah-dev.sa #وظائف_مكة`],
      ['https://www.linkedin.com/posts/hr-lead_hiring-data-analyst-makkah-activity-7270000000000000000', 'We are hiring a Data Analyst in Makkah | LinkedIn', `2 days ago · We are hiring a Data Analyst (Makkah). Send your CV to jobs@haramain-analytics.sa or WhatsApp +966 55 765 4321.`]]
    : [['https://boards.greenhouse.io/makkahco/jobs/9000001', 'Job Application for Data Analyst at Makkah Co', `${daysAgo(3)} · Location: Makkah, Saudi Arabia. We are looking for a Data Analyst with SQL and Power BI.`],
      ['https://www.bayt.com/en/saudi-arabia/jobs/bi-analyst-12345/', 'BI Analyst - Makkah - Bayt.com', `${daysAgo(5)} · Location: Makkah. BI Analyst with Tableau experience.`],
      ['https://jobs.lever.co/aleph/aaaa-bbbb', 'Aleph - Data Analyst', `${daysAgo(4)} · Location: Riyadh, Saudi Arabia.`]];
  return `<!doctype html><html><head><title>${q} - Google Search</title></head><body><div id="search">${items.map(([u, t, s]) => `<div class="MjjYud"><div class="g" data-hveid="1"><a href="${u}"><h3>${t}</h3></a><div class="VwiC3b">${s}</div></div></div>`).join('')}</div></body></html>`;
}

export const WA_HTML = fs.readFileSync(path.join(here, 'fixtures/whatsapp.html'), 'utf8');
export const GMAIL_HTML = fs.readFileSync(path.join(here, 'fixtures/gmail.html'), 'utf8');

/**
 * Route every external source to fixtures. opts.gmailSignedIn (default true), opts.outage {on}.
 * Returns a stats object with request counters per source.
 */
export async function routeAll(ctx, { gmailSignedIn = true, outage = null } = {}) {
  const stats = { linkedin: 0, google: 0, wa: 0, gmail: 0, remote: 0, ats: 0 };
  const down = (r) => (outage && outage.on ? (r.fulfill({ status: 503, body: '' }), true) : false);
  if (LIVE) return stats;
  const starter = JSON.parse(fs.readFileSync(path.join(EXT, 'data/boards.json'), 'utf8')).boards.map((b) => b.token.toLowerCase());
  await ctx.route('https://boards-api.greenhouse.io/**', (r) => { if (down(r)) return; stats.ats++; const u = r.request().url(); const tok = u.split('/boards/')[1].split('/')[0]; if (/\/jobs\/\d+/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: '&lt;p&gt;We need SQL, Python, Power BI and Tableau. Experience with Airflow and Snowflake is a plus.&lt;/p&gt;' }) }); r.fulfill(starter.includes(tok.toLowerCase()) ? { status: 200, contentType: 'application/json', body: tok === 'tamara' ? shiftDates(api('greenhouse-sample.json')) : '{"jobs":[]}' } : { status: 404, body: '' }); });
  await ctx.route('https://api.lever.co/**', (r) => { if (down(r)) return; stats.ats++; const tok = r.request().url().split('/postings/')[1].split('?')[0]; r.fulfill({ status: 200, contentType: 'application/json', body: tok === 'palantir' ? shiftDates(api('lever-palantir.json')) : '[]' }); });
  await ctx.route('https://api.smartrecruiters.com/**', (r) => { if (down(r)) return; stats.ats++; const u = r.request().url(); const tok = u.split('/companies/')[1].split('/')[0]; r.fulfill({ status: 200, contentType: 'application/json', body: tok === 'DeliveryHero' && u.includes('country=sa') ? shiftDates(api('smartrecruiters-deliveryhero-sa.json')) : '{"content":[],"totalFound":0}' }); });
  await ctx.route('https://api.ashbyhq.com/**', (r) => { if (down(r)) return; stats.ats++; const tok = r.request().url().split('/job-board/')[1].split('?')[0]; r.fulfill({ status: 200, contentType: 'application/json', body: tok === 'leantech' ? shiftDates(api('ashby-leantech.json')) : '{"jobs":[]}' }); });
  await ctx.route('https://apply.workable.com/**', (r) => { if (down(r)) return; stats.ats++; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'Salla', jobs: [{ title: 'Data Analyst', shortcode: 'ABC123', url: 'https://apply.workable.com/salla/j/ABC123/', published_on: daysAgo(3), locations: [{ city: 'Makkah', region: 'Makkah Province', country: 'Saudi Arabia', countryCode: 'SA' }] }, { title: 'Product Manager', shortcode: 'DEF456', url: 'https://apply.workable.com/salla/j/DEF456/', published_on: daysAgo(2), locations: [{ city: 'Jeddah', region: 'Makkah Province', country: 'Saudi Arabia', countryCode: 'SA' }] }] }) }); });
  await ctx.route('https://*.recruitee.com/**', (r) => { if (down(r)) return; stats.ats++; r.fulfill({ status: 200, contentType: 'application/json', body: shiftDates(api('recruitee-unifonic.json')) }); });
  for (const host of ['https://remotive.com/**', 'https://himalayas.app/**', 'https://jobicy.com/**', 'https://remoteok.com/**', 'https://www.workingnomads.com/**']) {
    await ctx.route(host, (r) => {
      if (down(r)) return; stats.remote++;
      const u = r.request().url();
      const body = u.includes('remotive') ? api('remotive-data.json') : u.includes('himalayas') ? api('himalayas-data.json') : u.includes('jobicy') ? api('jobicy-data.json') : u.includes('remoteok') ? '[{"legal":"x"}]' : '[]';
      r.fulfill({ status: 200, contentType: 'application/json', body: shiftDates(body) });
    });
  }
  await ctx.route('https://www.linkedin.com/**', (r) => {
    stats.linkedin++;
    const u = new URL(r.request().url());
    if (u.pathname.includes('/jobs-guest/jobs/api/jobPosting/')) return r.fulfill({ status: 200, contentType: 'text/html', body: '<div class="show-more-less-html__markup">Requirements: SQL, Python, Power BI, Excel and Tableau. Nice to have: Airflow, dbt.</div>' });
    if (!u.pathname.includes('seeMoreJobPostings')) return r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' });
    const loc = (u.searchParams.get('location') || '').toLowerCase();
    const start = Number(u.searchParams.get('start') || 0);
    const kw = (u.searchParams.get('keywords') || '').toLowerCase();
    let cards = '';
    if (start === 0 && /mecca|makkah/.test(loc) && (!kw || /data|analyst|محلل|developer|software|it|technician|intelligence|bi/.test(kw))) cards = linkedinCards(LI_MAKKAH);
    if (start === 0 && /jeddah/.test(loc)) cards = linkedinCards(LI_JEDDAH);
    r.fulfill({ status: 200, contentType: 'text/html', body: cards });
  });
  // Workday career sites (POST search filtered to Saudi Arabia): JLL has one Makkah posting, the rest are empty
  await ctx.route('https://*.myworkdayjobs.com/**', (r) => { if (down(r)) return; stats.ats++; const u = r.request().url();
    const jobs = /\/jll\//.test(u) && !/"offset":[1-9]/.test(r.request().postData() || '') ? [{ title: 'IT Support Specialist', externalPath: '/job/Makkah-SAU/IT-Support-Specialist_REQ1', locationsText: 'Makkah, SAU', postedOn: 'Posted 2 Days Ago', bulletFields: ['REQ1'] }] : [];
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ total: jobs.length, jobPostings: jobs, facets: [] }) }); });
  await ctx.route('https://www.google.com/**', (r) => { stats.google++; const q = new URL(r.request().url()).searchParams.get('q') || ''; r.fulfill({ status: 200, contentType: 'text/html', body: googleResults(q) }); });
  await ctx.route('https://web.whatsapp.com/**', (r) => { stats.wa++; r.fulfill({ status: 200, contentType: 'text/html', body: WA_HTML }); });
  await ctx.route('https://mail.google.com/**', (r) => {
    stats.gmail++;
    const u = r.request().url();
    if (u.includes('/feed/atom')) return r.fulfill(gmailSignedIn ? { status: 200, contentType: 'application/atom+xml', body: '<feed><title>Gmail - Inbox for test.user@gmail.com</title></feed>' } : { status: 401, body: '' });
    r.fulfill({ status: 200, contentType: 'text/html', body: gmailSignedIn ? GMAIL_HTML : '<html><body>Sign in</body></html>' });
  });
  for (const pat of ['https://*.indeed.com/**', 'https://www.bayt.com/**', 'https://www.gulftalent.com/**', 'https://www.naukrigulf.com/**', 'https://jadarat.sa/**', 'https://wa.me/**', 'https://boards.greenhouse.io/**', 'https://jobs.lever.co/**', 'https://x.com/**', 'https://sa.linkedin.com/**', 'https://aistudio.google.com/**', 'https://console.groq.com/**', 'https://openrouter.ai/**', 'https://jobs.smartrecruiters.com/**', 'https://job-boards.greenhouse.io/**', 'https://jobs.ashbyhq.com/**']) {
    await ctx.route(pat, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><head><title>Job</title></head><body>stub</body></html>' }));
  }
  return stats;
}

export async function launch(label, { locale = 'en-US', lang = 'en-US', width = 420, height = 860, ext = EXT, dark = false, gmailSignedIn = true, outage = null, extraHosts = [] } = {}) {
  let extDir = ext;
  if (extraHosts.length) {
    extDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati-ext-'));
    fs.cpSync(ext, extDir, { recursive: true });
    const m = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
    m.host_permissions.push(...extraHosts);
    fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(m, null, 2));
  }
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), `wazifati22-${label}-`));
  const ctx = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium', headless: true, acceptDownloads: true, proxy, viewport: { width, height }, locale, colorScheme: dark ? 'dark' : 'light',
    args: ['--no-sandbox', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, `--lang=${lang}`],
  });
  const stats = await routeAll(ctx, { gmailSignedIn, outage });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  await sleep(800);
  return { ctx, extId, sw, stats, extDir };
}

export function watchErrors(page, label, sink, { ignore = [] } = {}) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const txt = `[${label}] ${m.text()} @ ${m.location()?.url || ''}`;
    if (ignore.some((re) => re.test(txt))) return;
    sink.push(txt);
  });
  page.on('pageerror', (e) => sink.push(`[${label}] pageerror: ${e.message}`));
}

/** Text on screen must never show raw null/undefined/NaN or an untranslated key. */
export async function textProblems(P) {
  return P.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      const el = n.parentElement;
      if (!el || el.closest('[hidden], script, style, template') || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      if (/\b(null|undefined|NaN)\b|nullnull|\[object Object\]|\{[a-z]+\}|\{g:/i.test(n.textContent)) out.push(n.textContent.trim().slice(0, 80));
    }
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((e) => { if (/null|undefined/.test(e.placeholder)) out.push(`placeholder: ${e.placeholder}`); });
    return out;
  });
}
