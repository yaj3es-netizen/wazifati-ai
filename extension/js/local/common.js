// Wazifati AI – shared helpers for the local job sources (Mourjan, Telegram, Tanqeeb, Naukrigulf, Bayt, LinkedIn geo).
// Plain string code (no DOMParser, no imports), so it runs in the side panel, the service worker and Node, like sources.js.
// Job shape (same as sources.js, plus `city`/`cities` and a richer `contact`):
//   { id, title, company, location, url, date (ISO), remote, salary, snippet, source, host, city, cities, contact? }

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'", '#x2F': '/', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»' };
/** Decode HTML entities and strip tags from a fragment of markup (text only, never rendered as HTML). */
export function htmlText(s) {
  return String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>|<\/h\d>|<\/d[dlt]>|<\/ul>|<\/tr>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
    }).replace(/[ \t\u00A0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
/** Same, on one line. */
export const one = (s) => htmlText(s).replace(/\s+/g, ' ').trim();
export const attr = (tag, name) => { const m = String(tag || '').match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? htmlText(m[1] ?? m[2] ?? m[3] ?? '') : ''; };
export const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch (_) { return ''; } };
export const absUrl = (href, base) => { try { return (base ? new URL(htmlText(href), base) : new URL(htmlText(href))).href; } catch (_) { return ''; } };

// ---------------- Arabic normalisation ----------------
const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
/** Lower-case, Arabic letter variants folded (أإآٱ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي), diacritics/tatweel removed, Eastern digits → 0-9. */
export function normText(s) {
  return String(s || '').normalize('NFKC').replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d]).replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[’‘`´]/g, "'").toLowerCase();
}

// ---------------- Strict city detection (Makkah / Jeddah / Taif) ----------------
export const CITY_IDS = ['makkah', 'jeddah', 'taif'];
const L = '\\p{L}'; // any letter (Arabic or Latin)
const AR_PRE = '(?:[بلف]|وب|ول|وف)?'; // single-letter prefixes glued to the city word: بجدة، لمكة، فالطائف…
// Patterns run on normText() output.
const CITY_RE = {
  makkah: [
    new RegExp(`(?<![${L}])${AR_PRE}و?(?:مكه)(?:\\s+المكرمه)?(?![${L}])`, 'gu'),
    new RegExp(`(?<![${L}])${AR_PRE}العاصمه\\s+المقدسه(?![${L}])`, 'gu'),
    /\b(?:makkah|mecca|makka|makah|mekkah|mekka|meccah)\b/g,
  ],
  jeddah: [
    // "وجده" is also a verb ("found it"), so the bare و-prefix only counts after another city or a list comma
    new RegExp(`(?<![${L}])${AR_PRE}جده(?![${L}])`, 'gu'),
    new RegExp(`(?:مكه|المكرمه|الرياض|الطايف|المنوره|المدينه|الدمام|الخبر|[،,/-])\\s*و\\s?جده(?![${L}])`, 'gu'),
    /\b(?:jeddah|jiddah|jedda|jidda|djeddah)\b/g,
  ],
  taif: [
    new RegExp(`(?<![${L}])${AR_PRE}و?(?:ال)?طايف(?![${L}])`, 'gu'),
    /\b(?:taif|ta'if|altaif|al-taif|at-taif|taef)\b/g,
  ],
};
// Phrases that name a city but do not place the job there (a road, a region, a university brand…), removed first.
const NOT_A_CITY = [
  new RegExp(`(?:طريق|شارع|خط|بوابه|منطقه|امانه\\s+منطقه|امانه|اماره\\s+منطقه|امير\\s+منطقه|اماره|محافظه)\\s+(?:مكه|جده|الطايف)(?:\\s+المكرمه)?(?:\\s+القديم|\\s+السريع)?(?![${L}])`, 'gu'),
  /\b(?:makkah|mecca|jeddah|jiddah|taif)[ -](?:road|rd|street|st|highway|hwy|gate|province|region|governorate|emirate|mall)\b/g,
  /\b(?:province|region|emirate|governorate)\s+of\s+(?:makkah|mecca)\b/g,
  /\b(?:makkah|mecca)\s+al[ -]?mukarramah?\s+(?:province|region)\b/g,
];
// Other Saudi cities: a post that names one of these and none of ours is not placed in Makkah/Jeddah/Taif, even when
// it sits in a Jeddah section or channel. (الخبر / المدينة alone are common words, so they need a qualifier.)
const OTHER_RE = new RegExp([
  `(?<![${L}])${AR_PRE}و?(?:الرياض|المدينه\\s+المنوره|الدمام|رابغ|ينبع|تبوك|ابها|خميس\\s+مشيط|جازان|جيزان|نجران|حايل|القصيم|بريده|عنيزه|الاحساء|الهفوف|الجبيل|القنفذه|الليث|خليص|الباحه|القطيف|الخرج|حفر\\s+الباطن|عرعر|سكاكا|الظهران|نيوم|العلا)(?![${L}])`,
  '\\b(?:riyadh|madinah|medina|dammam|khobar|al khobar|dhahran|rabigh|yanbu|tabuk|abha|khamis mushait|jazan|jizan|najran|hail|qassim|buraydah|unaizah|al ahsa|hofuf|jubail|qunfudhah|al lith|khulais|al baha|qatif|al kharj|neom|alula|dubai|abu dhabi|doha|kuwait|bahrain|muscat|cairo|amman)\\b',
].join('|'), 'gu');

/** LinkedIn / boards write "<City>, Makkah, Saudi Arabia" – the middle "Makkah" is the province. */
const LI_PROVINCE = /\b(jeddah|jiddah|mecca|makkah|taif|rabigh|thuwal|al lith|al qunfudhah|khulais|[a-z' -]+?),\s*makkah(?:\s+(?:province|region))?,\s*saudi arabia\b/g;

/**
 * Cities named in a text. Strict: whole words only (Arabic prefixes ب/ل/ف allowed), roads/regions/channel hashtags ignored.
 * Returns { city: the only city named (or ''), cities: every city named, in order of first mention, remote }.
 */
export function detectCities(text, { ignoreLines = /t\.me\/|تابعونا|تابعنا|انضم|اشترك|قناتنا|قناه\s+وظايف|للاشتراك|join (?:our|the) channel/i } = {}) {
  let t = normText(text).split('\n').filter((l) => !ignoreLines.test(l)).join('\n');
  t = t.replace(LI_PROVINCE, (m, c) => (/^(?:mecca|makkah)$/.test(c.trim()) ? ' makkah ' : ` ${c} `));
  for (const re of NOT_A_CITY) t = t.replace(re, ' ');
  const hits = [];
  for (const id of CITY_IDS) {
    let first = Infinity;
    for (const re of CITY_RE[id]) { re.lastIndex = 0; const m = re.exec(t); if (m && m.index < first) first = m.index; }
    if (first < Infinity) hits.push([first, id]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  const cities = hits.map((h) => h[1]);
  OTHER_RE.lastIndex = 0;
  const others = [...new Set((t.match(OTHER_RE) || []).map((x) => x.trim()))];
  const remote = /(?<![\p{L}])(?:عن\s?بعد|عن_بعد|من\s+المنزل)(?![\p{L}])|\bremote(?:ly)?\b|\bwork from home\b|\bwfh\b/u.test(t);
  return { city: cities.length === 1 ? cities[0] : '', cities, remote, others };
}

/** City id from a source's own URL slug (Mourjan /sa/mecca/, Bayt jobs-in-mecca, Naukrigulf jobs-in-jeddah…). */
export function cityFromSlug(slug) {
  const s = String(slug || '').toLowerCase();
  if (/^(?:mecca|makkah|makka|mekkah)$/.test(s)) return 'makkah';
  if (/^(?:jeddah|jiddah|jedda)$/.test(s)) return 'jeddah';
  if (/^(?:taif|al-taif)$/.test(s)) return 'taif';
  return '';
}

/**
 * Final city for a job: the text wins when it names exactly one city; a city declared by the source (URL section,
 * location field) is used when the text names none or names it among others. A remote job keeps city '' unless placed.
 */
export function resolveCity({ text = '', location = '', declared = '' } = {}) {
  const loc = location ? detectCities(location) : { cities: [] };
  const txt = detectCities(`${location}\n${text}`);
  const cities = [...new Set([...loc.cities, ...txt.cities])];
  let city = '';
  if (loc.cities.length === 1) city = loc.cities[0];
  else if (txt.cities.length === 1 && (!declared || txt.cities[0] === declared || !loc.cities.length)) city = txt.cities[0];
  else if (declared && cities.includes(declared)) city = declared;
  else if (declared && cities.length === 0 && !txt.others.length) city = declared; // the source's own section, nothing contradicts it
  if (declared && txt.cities.length === 1 && txt.cities[0] !== declared && !loc.cities.length) city = txt.cities[0];
  return { city, cities: city && !cities.includes(city) ? [city, ...cities] : cities, remote: txt.remote, others: txt.others };
}

// ---------------- Dates ----------------
const MONTHS = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
  يناير: 0, فبراير: 1, مارس: 2, ابريل: 3, مايو: 4, يونيو: 5, يوليو: 6, اغسطس: 7, سبتمبر: 8, اكتوبر: 9, نوفمبر: 10, ديسمبر: 11 };
const UNIT_MS = { minute: 6e4, min: 6e4, mins: 6e4, hour: 36e5, hr: 36e5, hrs: 36e5, day: 864e5, week: 6048e5, month: 2592e6, دقيقه: 6e4, دقايق: 6e4, دقيقتين: 12e4, ساعه: 36e5, ساعات: 36e5, ساعتين: 72e5, يوم: 864e5, ايام: 864e5, يومين: 1728e5, اسبوع: 6048e5, اسابيع: 6048e5, اسبوعين: 12096e5, شهر: 2592e6, اشهر: 2592e6, شهرين: 5184e6 };

/**
 * Any date a job page shows → ISO string ('' if unknown):
 *  ISO ("2026-12-18T17:01:00+00:00"), Telegram/Mourjan as rewritten by some proxies ("Fri 2026-12-18 8:01 PM (UTC+03:00)"),
 *  "18 November 2026", "Dec 18, 2026", "18 Dec" (no year: this year, or last year if that would be in the future),
 *  "3 hours ago", "9 hrs ago", "Yesterday", "Today", "Just now", "منذ 3 ساعات", "منذ يومين", "أمس", "اليوم".
 */
export function parseDate(v, now = new Date()) {
  if (v === undefined || v === null || v === '') return '';
  const nowMs = typeof now === 'number' ? now : now.getTime();
  if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString();
  const s = normText(String(v)).replace(/\s+/g, ' ').trim();
  let m = s.match(/^(?:[a-z]{3},? )?(\d{4})-(\d\d)-(\d\d) (\d{1,2}):(\d\d)(?::(\d\d))? ?(am|pm)? ?\(?(?:utc|gmt)?([+-]\d\d):?(\d\d)?\)?/);
  if (m) {
    let h = Number(m[4]) % 12; if (m[7] === 'pm') h += 12; if (!m[7]) h = Number(m[4]);
    const off = (Number(m[8] || 0) * 60 + Math.sign(Number(m[8] || 0) || 1) * Number(m[9] || 0)) * 6e4;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], h, +m[5], +(m[6] || 0)) - off).toISOString();
  }
  if (/^\d{4}-\d\d-\d\d(?:t[\d:.]+(?:z|[+-]\d\d:?\d\d)?)?$/.test(s)) { const d = new Date(String(v).trim()); return Number.isNaN(d.getTime()) ? '' : d.toISOString(); }
  if (/^(?:just now|now|الان|منذ لحظات|قبل لحظات)$/.test(s)) return new Date(nowMs).toISOString();
  if (/^(?:today|اليوم)\b/.test(s)) return new Date(nowMs).toISOString();
  if (/^(?:yesterday|امس|البارحه)\b/.test(s)) return new Date(nowMs - 864e5).toISOString();
  m = s.match(/(\d+)\+?\s*(minute|min|mins|hour|hr|hrs|day|week|month)s?\s+ago/);
  if (m) return new Date(nowMs - Number(m[1]) * UNIT_MS[m[2]]).toISOString();
  m = s.match(/(?:منذ|قبل)\s+(\d+)?\s*(دقيقتين|دقيقه|دقايق|ساعتين|ساعه|ساعات|يومين|يوم|ايام|اسبوعين|اسبوع|اسابيع|شهرين|شهر|اشهر)/);
  if (m) return new Date(nowMs - Number(m[1] || 1) * UNIT_MS[m[2]]).toISOString();
  m = s.match(/(?:^|[^\d])(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9}|[\u0600-\u06FF]{3,7})\.?,? (\d{4})/);
  if (m && MONTHS[m[2]] !== undefined) return new Date(Date.UTC(+m[3], MONTHS[m[2]], +m[1], 12)).toISOString();
  m = s.match(/\b([a-z]{3,9})\.? (\d{1,2}),? (\d{4})/);
  if (m && MONTHS[m[1]] !== undefined) return new Date(Date.UTC(+m[3], MONTHS[m[1]], +m[2], 12)).toISOString();
  m = s.match(/(?:^|[^\d])(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12)).toISOString();
  m = s.match(/(?:^|[^\d])(\d{1,2}) ([a-z]{3,9}|[\u0600-\u06FF]{3,7})\b/);
  if (m && MONTHS[m[2]] !== undefined) {
    const y = new Date(nowMs).getUTCFullYear();
    let d = Date.UTC(y, MONTHS[m[2]], +m[1], 12);
    if (d > nowMs + 2 * 864e5) d = Date.UTC(y - 1, MONTHS[m[2]], +m[1], 12);
    return new Date(d).toISOString();
  }
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export const DEFAULT_DAYS = 15;
/** Epoch ms of the cutoff: now − days (with 12 h grace for time-zone and "N days ago" rounding, as in sources.js). */
export const cutoffMs = (days = DEFAULT_DAYS, now = Date.now()) => (typeof now === 'number' ? now : now.getTime()) - days * 864e5 - 12 * 3600e3;
/** Posted within the last `days` days. Undated jobs are dropped unless keepUndated (local sources always carry a date). */
export function withinDays(job, days = DEFAULT_DAYS, { now = Date.now(), keepUndated = false } = {}) {
  if (!job || !job.date) return keepUndated;
  const t = new Date(job.date).getTime();
  if (Number.isNaN(t)) return keepUndated;
  const n = typeof now === 'number' ? now : now.getTime();
  return t >= cutoffMs(days, n) && t <= n + 2 * 864e5;
}

// ---------------- Contacts ----------------
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const SA_MOBILE_RE = /(?:\+|00)?\s?(?:966)[\s-]?0?5\d(?:[\s-]?\d){7}|(?<!\d)05\d(?:[\s-]?\d){7}(?!\d)|(?<!\d)5\d{8}(?!\d)/g;
const WA_LINK_RE = /(?:https?:\/\/)?(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|chat\.whatsapp\.com\/)([A-Za-z0-9+]+)/gi;
const URL_RE = /\bhttps?:\/\/[^\s<>"'()]+|\b(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|net|org|sa|ly|me|io|co|info|jobs|careers|app|link|site|online|gl)(?:\/[^\s<>"'()]*)?/gi;
const LINK_NOISE = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)?(?:telegram\.org|telesco\.pe|cdn\d*\.telesco\.pe|t\.me\/s\/|w3\.org|schema\.org|google-analytics|googletagmanager|cloudfront\.net|gstatic)/i;
/** Saudi mobile → 9665XXXXXXXX ('' if not one). */
export function saMobile(p) { const d = String(p || '').replace(/\D/g, '').replace(/^00/, '').replace(/^9660?/, '').replace(/^0/, ''); return /^5\d{8}$/.test(d) ? `966${d}` : ''; }
/**
 * Contacts in a post: { emails, phones (9665…), whatsapp (wa.me links), links (apply links), apply (best single target) }.
 * `hrefs` are the <a href> targets of the post when parsed from HTML. `self` (e.g. 't.me/makkahjobs') is ignored.
 */
export function extractContacts(text, { hrefs = [], self = '' } = {}) {
  // digits folded but case kept: short links (bit.ly/4jXdlXL) are case-sensitive
  const raw = String(text || '').replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d]).replace(/[\u200e\u200f\u202a-\u202e]/g, '');
  const emails = [...new Set((raw.match(EMAIL_RE) || []).map((e) => e.toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/example\.|sentry|noreply|no-reply/.test(e)))];
  const wa = new Set();
  const phones = new Set();
  for (const src of [raw, ...hrefs]) for (const m of String(src).matchAll(WA_LINK_RE)) { const n = m[1].replace(/\D/g, ''); if (n.length >= 9) { wa.add(`https://wa.me/${saMobile(n) || n}`); if (saMobile(n)) phones.add(saMobile(n)); } else if (/chat\.whatsapp/i.test(m[0])) wa.add(`https://${m[0].replace(/^https?:\/\//, '')}`); }
  const noEmail = raw.replace(EMAIL_RE, ' ');
  for (const m of noEmail.matchAll(SA_MOBILE_RE)) { const p = saMobile(m[0]); if (p) phones.add(p); }
  for (const p of phones) wa.add(`https://wa.me/${p}`);
  const links = new Set();
  const selfN = String(self || '').toLowerCase().replace(/^https?:\/\//, '');
  const addLink = (u) => {
    let x = String(u || '').trim().replace(/[.,،؛;:!?)\]»”]+$/, '');
    if (!x || /^mailto:|^tel:|^javascript:/i.test(x) || LINK_NOISE.test(x) || /wa\.me|whatsapp\.com/i.test(x) || /@/.test(x.replace(/^https?:\/\/[^/]*@/, ''))) return;
    if (!/^https?:\/\//i.test(x)) x = `https://${x}`;
    const n = x.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (selfN && (n === selfN || n.startsWith(`${selfN}/`))) return;
    if (/^t\.me\/[a-z0-9_]+$/i.test(n)) return; // a bare channel link is a promo, not an apply link
    try { new URL(x); if (![...links].some((y) => y.replace(/^https?:\/\//i, '') === x.replace(/^https?:\/\//i, ''))) links.add(x); } catch (_) { /* skip */ }
  };
  hrefs.forEach(addLink);
  for (const m of noEmail.matchAll(URL_RE)) addLink(m[0]);
  const out = { emails, phones: [...phones], whatsapp: [...wa], links: [...links] };
  out.apply = out.links[0] || (out.emails[0] ? `mailto:${out.emails[0]}` : '') || out.whatsapp[0] || '';
  return out;
}
export const hasContact = (c) => !!(c && (c.emails.length || c.phones.length || c.whatsapp.length || c.links.length));

// ---------------- WAF / challenge pages ----------------
/** True when a response body is a bot-challenge page instead of content (AWS WAF, Cloudflare, Akamai). */
export function isChallengePage(html, status = 200) {
  const h = String(html || '');
  if (status === 202 && h.length < 200) return true; // AWS WAF silent challenge (empty 202)
  return /gokuProps|awswaf|challenge\.js|AwsWafIntegration|<title>Just a moment\.\.\.<\/title>|cf-chl|challenges\.cloudflare\.com|_Incapsula_|Access Denied<\/H1>|px-captcha/i.test(h.slice(0, 20000)) && !/<article|jobPosting|data-job-id/i.test(h);
}

// ---------------- schema.org JobPosting (generic fallback for any board) ----------------
/** Jobs from <script type="application/ld+json"> JobPosting / ItemList blocks. */
export function parseJsonLdJobs(html, { source = 'web', base = '', now = new Date() } = {}) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n['@graph']) walk(n['@graph']);
    if (n.itemListElement) walk(n.itemListElement.map((x) => x.item || x));
    const type = [].concat(n['@type'] || []);
    if (!type.includes('JobPosting')) return;
    const place = [].concat(n.jobLocation || []).map((l) => { const a = (l && l.address) || {}; return [a.addressLocality, a.addressRegion].filter(Boolean).join(', '); }).filter(Boolean).join('; ');
    const url = absUrl(n.url || n.sameAs || '', base);
    if (!n.title || !url) return;
    const desc = one(n.description || '');
    const where = resolveCity({ text: `${n.title}\n${desc}`, location: place });
    out.push({ id: `${source}:${url}`, title: one(n.title), company: one((n.hiringOrganization && n.hiringOrganization.name) || ''), location: place, url, date: parseDate(n.datePosted, now), remote: n.jobLocationType === 'TELECOMMUTE' || where.remote, salary: '', snippet: desc.slice(0, 500), source, host: hostOf(url), city: where.city, cities: where.cities });
  };
  for (const m of String(html || '').matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].trim())); } catch (_) { /* bad block */ } }
  return out;
}

// ---------------- Dedupe of reposts across Tanqeeb, Mourjan, Telegram (and the other local sources) ----------------
const STOP = new Set(('وظيفه وظايف وظيفي وظيفيه مطلوب مطلوبه مطلوبين نوظف توظيف فرص فرصه عمل للعمل في لدي لدى من علي على الي الى عن مع و او ل ب شركه مؤسسه براتب رواتب راتب تصل يصل '
  + 'للجنسين للرجال للنساء سعودي سعوديين سعوديات بدوام دوام كامل جزيي ريال شهريا شهري حديثي التخرج تعلن يعلن اعلان التقديم للتقديم رابط الرابط '
  + 'job jobs vacancy vacancies required hiring urgent urgently for in at the a an and or of to with we are is our saudi ksa sar full time part').split(/\s+/));
/** Meaningful word tokens of a text (normalised; stop words, digits-only and 1-letter tokens dropped). */
export function tokens(s) { return normText(s).replace(/https?:\/\/\S+/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w)); }
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };
const containment = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / Math.min(a.size, b.size); };
const shingles = (toks, k = 3) => { const s = new Set(); for (let i = 0; i + k <= toks.length; i++) s.add(toks.slice(i, i + k).join(' ')); return s; };
/** URL identity: host+path+query (tracking params and fragment dropped) – LinkedIn search links differ only by query. */
const canonUrl = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/([?&])(?:utm_[a-z]+|fbclid|gclid|ref|refId|trackingId|trk)=[^&]*/gi, '$1').replace(/[?&]+$/, '').replace(/\/$/, '').replace(/^([^/]*)/, (h) => h.toLowerCase());
const SOURCE_RANK = { mourjan: 1, tanqeeb: 2, naukrigulf: 2, bayt: 2, linkedin: 2, telegram: 3 };

function keysOf(j, generic = new Set()) {
  const tt = tokens(j.title);
  const sn = String(j.snippet || '');
  const body = tokens(sn && normText(sn).includes(normText(j.title).slice(0, 25)) ? sn : `${j.title} ${sn}`);
  const c = j.contact || {};
  const links = (c.links || []).map(canonUrl).filter((u) => u && !generic.has(u));
  const contacts = [...(c.phones || []), ...(c.emails || [])].filter((x) => !generic.has(x));
  // a digest item's own url is the Telegram post shared by every item of the digest, so it identifies nothing
  const own = j.kind === 'digest' ? [] : [canonUrl(j.url)];
  return { title: new Set(tt), body: shingles(body), bodyN: body.length, urls: new Set([...own, ...links].filter(Boolean)), contacts: new Set(contacts), apply: new Set([...links, ...contacts]) };
}
/**
 * Links/phones that appear in many unrelated posts (a channel's app link, a recruiter's catch-all number) – they do not
 * identify a posting. Counted per post (digest items of one post count once).
 */
export function genericKeys(jobs, min = 4) {
  const seen = new Map();
  for (const j of jobs) {
    const post = String(j.id || '').replace(/#\d+$/, '');
    const c = j.contact || {};
    for (const k of new Set([...(c.links || []).map(canonUrl), ...(c.phones || []), ...(c.emails || [])])) { if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(post); }
  }
  return new Set([...seen].filter(([k, posts]) => posts.size >= min || /\/app$|^linktr\.ee|^t\.me\/[^/]+$/.test(k)).map(([k]) => k));
}
/** Why two jobs are the same posting ('' if they are not). */
const near = (a, b, days = 3) => !a.date || !b.date || Math.abs(new Date(a.date) - new Date(b.date)) <= days * 864e5;
export function sameJob(a, b, ka = keysOf(a), kb = keysOf(b)) {
  if (a.id && a.id === b.id) return 'id';
  if (a.city && b.city && a.city !== b.city) return '';
  for (const u of ka.urls) if (kb.urls.has(u) && !/^(?:bit\.ly|t\.me|wa\.me)\/?$/.test(u)) return 'url';
  const tSim = Math.max(jaccard(ka.title, kb.title), ka.title.size >= 2 && kb.title.size >= 2 ? containment(ka.title, kb.title) * 0.9 : 0);
  const bSim = ka.bodyN >= 6 && kb.bodyN >= 6 ? containment(ka.body, kb.body) : 0;
  let shared = false; for (const x of ka.contacts) if (kb.contacts.has(x)) { shared = true; break; }
  if (shared && (tSim >= 0.5 || bSim >= 0.4)) return 'contact';
  if (bSim >= 0.7) return 'text';
  if (tSim < 0.85) return '';
  // same title: with real bodies on both sides the bodies must agree too
  if (ka.bodyN > 12 && kb.bodyN > 12) return bSim >= 0.35 ? 'title' : '';
  // both carry their own apply link / phone / email and none is shared → two different postings with the same title
  // ("محاسب – Jeddah" twice in a Tanqeeb digest, each with its own link)
  if (ka.apply.size && kb.apply.size) return '';
  const coSim = a.company && b.company ? jaccard(new Set(tokens(a.company)), new Set(tokens(b.company))) : -1;
  if (coSim >= 0 && coSim < 0.5) return '';
  // a generic one- or two-word title ("سائق", "Sales Executive") needs the same employer to count as the same job
  if (Math.min(ka.title.size, kb.title.size) <= 2 && coSim < 0.5) return '';
  if (!a.city || !b.city) return a.city === b.city && near(a, b) ? 'title' : '';
  // a short copy (Tanqeeb's "كابتن صالة وويتر" of Mourjan's "كابتن صالة وويتر في لاونج بجدة…") is only trusted when
  // both were posted within 3 days of each other
  return near(a, b) ? 'title' : '';
}
/**
 * One record per posting across reposts: Mourjan bumps, the same Telegram post in several channels, Tanqeeb's copies of
 * Mourjan/LinkedIn ads. The original (Mourjan, then boards, then Telegram) is kept; the others become alsoOn/dupes, their
 * contacts are merged in, `date` becomes the latest repost and `firstSeen` the earliest.
 */
export function dedupeReposts(jobs = []) {
  const generic = genericKeys(jobs);
  const list = [...jobs].filter(Boolean).sort((a, b) => (SOURCE_RANK[a.source] || 5) - (SOURCE_RANK[b.source] || 5) || String(b.date).localeCompare(String(a.date)));
  const kept = [];
  const index = new Map(); // title token / url / contact → kept entries (candidates only, so this stays fast on thousands of posts)
  const put = (key, k) => { if (!index.has(key)) index.set(key, new Set()); index.get(key).add(k); };
  const reg = (k) => { for (const t of k.keys.title) put(`t:${t}`, k); for (const u of k.keys.urls) put(`u:${u}`, k); for (const c of k.keys.contacts) put(`c:${c}`, k); for (const b of k.keys.body) { put(`b:${b}`, k); break; } };
  for (const j of list) {
    const kj = keysOf(j, generic);
    const cands = new Set();
    for (const key of [...[...kj.title].map((t) => `t:${t}`), ...[...kj.urls].map((u) => `u:${u}`), ...[...kj.contacts].map((c) => `c:${c}`), ...[...kj.body].slice(0, 1).map((b) => `b:${b}`)]) for (const k of index.get(key) || []) cands.add(k);
    let hit = null; let why = '';
    for (const k of cands) { why = sameJob(k.job, j, k.keys, kj); if (why) { hit = k; break; } }
    if (!hit) { const k = { job: { ...j, firstSeen: j.date || '', cities: [...(j.cities || [])] }, keys: kj }; kept.push(k); reg(k); continue; }
    const p = hit.job;
    p.alsoOn = [...new Set([...(p.alsoOn || []), j.source])].filter((s) => s !== p.source);
    p.dupes = [...(p.dupes || []), { id: j.id, url: j.url, source: j.source, why }];
    if (j.date && (!p.date || j.date > p.date)) p.date = j.date;
    if (j.date && (!p.firstSeen || j.date < p.firstSeen)) p.firstSeen = j.date;
    if (!p.city && j.city) { p.city = j.city; p.cities = j.cities; }
    if (!p.company && j.company) p.company = j.company;
    if (!p.salary && j.salary) p.salary = j.salary;
    if (j.contact) {
      const c = p.contact ? { ...p.contact } : { emails: [], phones: [], whatsapp: [], links: [], apply: '' }; // never mutate the caller's objects
      for (const f of ['emails', 'phones', 'whatsapp', 'links']) c[f] = [...new Set([...(c[f] || []), ...(j.contact[f] || [])])];
      c.apply = c.apply || j.contact.apply || '';
      p.contact = c;
      for (const x of [...c.phones, ...c.emails].filter((y) => !generic.has(y))) { hit.keys.contacts.add(x); put(`c:${x}`, hit); }
      for (const u of c.links.filter((y) => !generic.has(canonUrl(y)))) { hit.keys.urls.add(canonUrl(u)); put(`u:${canonUrl(u)}`, hit); }
    }
    if (j.kind !== 'digest') { hit.keys.urls.add(canonUrl(j.url)); put(`u:${canonUrl(j.url)}`, hit); }
  }
  return kept.map((k) => k.job);
}

/** Count jobs by city (strict) – { makkah, jeddah, taif, multi, none, total }. */
export function countByCity(jobs = []) {
  const c = { makkah: 0, jeddah: 0, taif: 0, multi: 0, none: 0, total: jobs.length };
  for (const j of jobs) { if (j.city) c[j.city] = (c[j.city] || 0) + 1; else if ((j.cities || []).length > 1) c.multi++; else c.none++; }
  return c;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
