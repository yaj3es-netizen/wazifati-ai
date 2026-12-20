// Local sources for Makkah, Jeddah and Taif: the sourcing lab's parser tests (tests/parsers.test.mjs in the lab), ported
// unchanged into the unit runner. Pages saved live on 2026-12-19 (tests/fixtures/local/samples), Tanqeeb / Naukrigulf /
// Bayt markup rebuilt from the live DOM (tests/fixtures/local/*-synthetic.html), and the lab's page cache for the offline
// fetch walks (tests/fixtures/local/cache/*.html.gz). LIVE=1 also hits Mourjan and Telegram over the network.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { normText, detectCities, resolveCity, parseDate, withinDays, extractContacts, isChallengePage, dedupeReposts, sameJob, countByCity, parseJsonLdJobs } from '../extension/js/local/common.js';
import { parseMourjan, mourjanUrl, mourjanNextUrl, fetchMourjan } from '../extension/js/local/mourjan.js';
import { parseTelegramPage, classifyPost, telegramPostsToJobs, splitDigest, postTitle, postCompany, parseTelegram, fetchTelegramChannel, telegramUrl } from '../extension/js/local/telegram.js';
import { parseTanqeeb, tanqeebUrl, tanqeebItemsToJobs } from '../extension/js/local/tanqeeb.js';
import { parseNaukrigulf, jidDate, naukrigulfUrl } from '../extension/js/local/naukrigulf.js';
import { parseBayt, baytUrl } from '../extension/js/local/bayt.js';
import { parseLinkedinGeo, linkedinGeoUrl, LINKEDIN_GEO } from '../extension/js/local/linkedin-geo.js';
import { fetchLocalSources } from '../extension/js/local/local.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_FX = path.join(HERE, 'fixtures/local');
const S = (f) => fs.readFileSync(path.join(LOCAL_FX, 'samples', f), 'utf8');
const F = (f) => fs.readFileSync(path.join(LOCAL_FX, f), 'utf8');
/** The file name the lab's cache used for a URL. */
export const cacheName = (url) => `${url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 150)}.html`;
/** A saved page for a URL ('' when the cache has none). */
export function cachedPage(url) { const f = path.join(LOCAL_FX, 'cache', `${cacheName(url)}.gz`); return fs.existsSync(f) ? zlib.gunzipSync(fs.readFileSync(f)).toString('utf8') : null; }
export const cachedFetch = async (url) => { const h = cachedPage(url); return h !== null ? { ok: true, status: 200, text: async () => h } : { ok: false, status: 404, text: async () => '' }; };

export async function runLocal(test, assert) {
  const T = async (name, a, b) => { if (typeof a === 'function') return test(`local · ${name}`, a); if (a && a.skip) return undefined; return test(`local · ${name}`, b); };
  // node --test tests/   (LIVE=1 also hits Mourjan and Telegram over the network)

  const NOW = new Date('2026-12-19T19:45:00Z'); // the live samples were saved on 2026-12-19 ~22:30 Riyadh time

  // ---------------- common ----------------
  await T('normText folds Arabic letter variants, diacritics, digits and math-bold Latin', () => {
    assert.equal(normText('مكّة المكرمة'), 'مكه المكرمه');
    assert.equal(normText('إعلان ١٢٣'), 'اعلان 123');
    assert.equal(normText('𝗪𝗲’𝗿𝗲 𝗛𝗶𝗿𝗶𝗻𝗴'), "we're hiring");
  });

  await T('detectCities is strict: whole words, Arabic prefixes, roads/regions ignored', () => {
    const c = (t) => detectCities(t);
    assert.deepEqual(c('مطلوب محاسب بجدة').cities, ['jeddah']);
    assert.deepEqual(c('وظائف في مكة المكرمة').cities, ['makkah']);
    assert.deepEqual(c('فرع الطائف').cities, ['taif']);
    assert.deepEqual(c('فرص عمل في مكة وجدة').cities, ['makkah', 'jeddah']);
    assert.equal(c('فرص عمل في مكة وجدة').city, '');
    assert.deepEqual(c('Sales Executive – Jeddah').cities, ['jeddah']);
    assert.deepEqual(c('Hotel GM (Mecca)').cities, ['makkah']);
    assert.deepEqual(c('Jeddah, Makkah, Saudi Arabia').cities, ['jeddah'], 'LinkedIn province is not the city');
    assert.deepEqual(c('Jiddah, Makkah, Saudi Arabia').cities, ['jeddah']);
    assert.deepEqual(c('Mecca, Makkah, Saudi Arabia').cities, ['makkah']);
    assert.deepEqual(c('Taif, Makkah, Saudi Arabia').cities, ['taif']);
    // traps
    assert.deepEqual(c('الطائفة').cities, [], 'sect ≠ Taif');
    assert.deepEqual(c('رعاية الجدة المسنة').cities, [], 'grandmother ≠ Jeddah');
    assert.deepEqual(c('وجده في المكتب').cities, [], 'verb وجده ≠ Jeddah');
    assert.deepEqual(c('مستودع على طريق مكة القديم في جدة').cities, ['jeddah'], 'Makkah Road is in Jeddah');
    assert.deepEqual(c('Office on Makkah Road, Riyadh').cities, []);
    assert.deepEqual(c('جميع مناطق منطقة مكة المكرمة').cities, [], 'region ≠ city');
    assert.deepEqual(c('Makkah Region').cities, []);
    assert.deepEqual(c('تابعونا: قناة وظائف جدة t.me/jobsjeddah24\nوظيفة في الرياض').cities, [], 'channel signature ignored');
    assert.equal(c('العمل #عن_بعد بالكامل').remote, true);
    assert.deepEqual(c('وظيفة في المدينة المنورة').others, ['المدينه المنوره']);
  });

  await T('resolveCity: declared section city is overridden by a different city in the text', () => {
    assert.equal(resolveCity({ text: 'مطلوب كاشير', declared: 'jeddah' }).city, 'jeddah');
    assert.equal(resolveCity({ text: 'مطلوب كاشير في الطائف', declared: 'makkah' }).city, 'taif');
    assert.equal(resolveCity({ text: 'مطلوب معلم شواية مدينة رابغ', declared: 'jeddah' }).city, '', 'Rabigh ad in the Jeddah section');
    assert.equal(resolveCity({ text: 'Sales', location: 'Riyadh , Jeddah - Saudi Arabia' }).city, 'jeddah');
  });

  await T('parseDate handles ISO, relative English/Arabic, day-month(-year)', () => {
    assert.equal(parseDate('2026-12-18T17:01:01+00:00'), '2026-12-18T17:01:01.000Z');
    assert.equal(parseDate('Fri 2026-12-18 8:01 PM (UTC+03:00)'), '2026-12-18T17:01:00.000Z');
    assert.equal(parseDate('3 hours ago', NOW), '2026-12-19T16:45:00.000Z');
    assert.equal(parseDate('9 hrs ago', NOW), '2026-12-19T10:45:00.000Z');
    assert.equal(parseDate('Yesterday', NOW), '2026-12-18T19:45:00.000Z');
    assert.equal(parseDate('منذ يومين', NOW), '2026-12-17T19:45:00.000Z');
    assert.equal(parseDate('منذ 40 دقيقة', NOW), '2026-12-19T19:05:00.000Z');
    assert.equal(parseDate('18 November 2026'), '2026-11-18T12:00:00.000Z');
    assert.equal(parseDate('١٨ نوفمبر ٢٠٢٦'), '2026-11-18T12:00:00.000Z');
    assert.equal(parseDate('18 Dec', NOW), '2026-12-18T12:00:00.000Z');
    assert.equal(parseDate('25 Dec', NOW), '2025-12-25T12:00:00.000Z', 'no year + future → last year');
  });

  await T('15-day cutoff (12 h grace), undated dropped by default', () => {
    const at = (d) => ({ date: new Date(NOW.getTime() - d * 864e5).toISOString() });
    assert.equal(withinDays(at(14.9), 15, { now: NOW.getTime() }), true);
    assert.equal(withinDays(at(15.4), 15, { now: NOW.getTime() }), true);
    assert.equal(withinDays(at(15.6), 15, { now: NOW.getTime() }), false);
    assert.equal(withinDays({ date: '' }, 15, { now: NOW.getTime() }), false);
    assert.equal(withinDays({ date: '' }, 15, { now: NOW.getTime(), keepUndated: true }), true);
  });

  await T('extractContacts: email, Saudi mobile → WhatsApp, wa.me, bare and short links (case kept)', () => {
    const c = extractContacts('للتقديم: (bit.ly/4jXdlXL) أو أرسل السيرة إلى HR@Company.sa واتساب ٠٥٥١٢٣٤٥٦٧ أو https://wa.me/966501112233 www.joborr.com/t77492-topic تابعنا t.me/makkahjobs', { self: 't.me/makkahjobs' });
    assert.deepEqual(c.emails, ['hr@company.sa']);
    assert.deepEqual(c.phones.sort(), ['966501112233', '966551234567']);
    assert.ok(c.whatsapp.includes('https://wa.me/966551234567'));
    assert.ok(c.links.includes('https://bit.ly/4jXdlXL'), 'short link keeps its case');
    assert.ok(c.links.includes('https://www.joborr.com/t77492-topic'));
    assert.ok(!c.links.some((l) => /t\.me/.test(l)), 'own channel link ignored');
    assert.equal(c.apply, 'https://bit.ly/4jXdlXL');
    assert.deepEqual(extractContacts('http://bit.ly/x', { hrefs: ['http://bit.ly/x'] }).links.length, 1, 'http/https copies collapse');
  });

  await T('isChallengePage on the saved AWS WAF and Cloudflare pages', () => {
    assert.equal(isChallengePage(S('tq.html')), true);
    assert.equal(isChallengePage(S('bayt.html')), true);
    assert.equal(isChallengePage('', 202), true);
    assert.equal(isChallengePage(S('live/mj_jed_en.html')), false);
  });

  await T('parseJsonLdJobs reads schema.org JobPosting', () => {
    const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Nurse","datePosted":"2026-12-15","url":"https://x.sa/j/1","hiringOrganization":{"name":"Clinic"},"jobLocation":{"address":{"addressLocality":"Jeddah"}}}</script>';
    const [j] = parseJsonLdJobs(html, { source: 'tanqeeb' });
    assert.equal(j.city, 'jeddah'); assert.equal(j.company, 'Clinic'); assert.equal(j.date.slice(0, 10), '2026-12-15');
  });

  // ---------------- dedupe ----------------
  const J = (o) => ({ id: o.id, title: o.title, company: o.company || '', url: o.url || `https://x/${o.id}`, date: o.date || '2026-12-18T10:00:00Z', snippet: o.snippet || '', source: o.source, city: o.city || '', cities: o.city ? [o.city] : [], contact: o.contact, kind: o.kind });
  await T('dedupeReposts merges reposts across Mourjan, Tanqeeb and Telegram, keeps distinct jobs apart', () => {
    const long = 'مطلوب مندوب توصيل للعمل في جدة حي الفيصلية براتب أساسي 2000 ريال والهدف الشهري 460 طلبا يتم توفير سيارة وسكن وانترنت وبنزين وتأمين طبي';
    const jobs = [
      J({ id: 'mj:1', source: 'mourjan', title: 'تعلن شركة توصيل في جدة، حي الفيصلية، عن توفر', snippet: long, city: 'jeddah', date: '2026-12-15T10:00:00Z' }),
      J({ id: 'tq:9', source: 'tanqeeb', title: 'تعلن شركة توصيل في جدة، حي الفيصلية، عن توفر', snippet: long.slice(0, 120), city: 'jeddah', date: '2026-12-19T10:00:00Z' }),
      J({ id: 'tg:a/1', source: 'telegram', title: 'فرص عمل مأمور سنترال في شركة تركي بن مقرن براتب 4000', snippet: 'فرص عمل مأمور سنترال في شركة تركي بن مقرن براتب 4000 ريال شهريا للتقديم bit.ly/4jQ1eMk', contact: { links: ['https://bit.ly/4jQ1eMk'], phones: [], emails: [] } }),
      J({ id: 'tg:b/7', source: 'telegram', title: 'فرص عمل مأمور سنترال في شركة تركي بن مقرن براتب 4000', snippet: 'نفس الاعلان', contact: { links: ['http://bit.ly/4jQ1eMk'], phones: [], emails: [] } }),
      // two different "محاسب – Jeddah" items of a Tanqeeb digest: own links, must stay apart
      J({ id: 'tg:T/5#1', source: 'telegram', kind: 'digest', title: 'محاسب', snippet: 'محاسب\nJeddah', city: 'jeddah', url: 'https://t.me/T/5', contact: { links: ['https://tnqb.me/ss8/a1'], phones: [], emails: [] } }),
      J({ id: 'tg:T/5#2', source: 'telegram', kind: 'digest', title: 'محاسب', snippet: 'محاسب\nJeddah', city: 'jeddah', url: 'https://t.me/T/5', contact: { links: ['https://tnqb.me/ss8/a2'], phones: [], emails: [] } }),
      // same title, different city → different jobs
      J({ id: 'mj:2', source: 'mourjan', title: 'مطلوب باريستا خبرة لكوفي نسائي', city: 'makkah' }),
      J({ id: 'mj:3', source: 'mourjan', title: 'مطلوب باريستا خبرة لكوفي نسائي', city: 'taif' }),
      // same phone + similar title → same job
      J({ id: 'mj:4', source: 'mourjan', title: 'مطلوب سائق خاص لعائلة في مكة', city: 'makkah', contact: { phones: ['966551234567'], emails: [], links: [] } }),
      J({ id: 'tg:c/2', source: 'telegram', title: 'مطلوب سائق خاص لعائلة بمكة المكرمة', city: 'makkah', contact: { phones: ['966551234567'], emails: [], links: [] } }),
    ];
    const out = dedupeReposts(jobs);
    const byId = Object.fromEntries(out.map((j) => [j.id, j]));
    assert.equal(out.length, 7, '10 posts, 3 reposts');
    assert.deepEqual(byId['mj:1'].alsoOn, ['tanqeeb']);
    assert.equal(byId['mj:1'].date, '2026-12-19T10:00:00Z', 'latest repost date');
    assert.equal(byId['mj:1'].firstSeen, '2026-12-15T10:00:00Z');
    assert.equal(byId['tg:a/1'].dupes[0].why, 'url');
    assert.ok(byId['tg:T/5#1'] && byId['tg:T/5#2'], 'digest items kept apart');
    assert.ok(byId['mj:2'] && byId['mj:3']);
    assert.equal(byId['mj:4'].dupes[0].why, 'contact');
    assert.deepEqual(byId['mj:4'].alsoOn, ['telegram']);
  });
  await T('sameJob refuses generic one-word titles from different employers', () => {
    assert.equal(sameJob(J({ id: 1, title: 'Accountant', company: 'Kazak', source: 'naukrigulf', city: 'jeddah' }), J({ id: 2, title: 'Accountant', company: 'Almarai', source: 'bayt', city: 'jeddah' })), '');
    assert.equal(sameJob(J({ id: 1, title: 'Accountant', company: 'Kazak', source: 'naukrigulf', city: 'jeddah' }), J({ id: 2, title: 'Accountant', company: 'Kazak Co', source: 'bayt', city: 'jeddah' })), 'title');
  });

  // ---------------- Mourjan (live pages saved 2026-12-19) ----------------
  await T('Mourjan: English Jeddah page', () => {
    const jobs = parseMourjan(S('live/mj_jed_en.html'), { now: NOW });
    assert.equal(jobs.length, 29, '30 articles − 1 partnership offer');
    assert.ok(jobs.every((j) => j.source === 'mourjan' && /^mj:\d+$/.test(j.id) && j.url.startsWith('https://www.mourjan.com/sa/jeddah/') && j.date));
    assert.ok(!jobs.some((j) => j.category === 'partnership'));
    const d = jobs.find((j) => j.id === 'mj:29041644');
    assert.equal(d.title, 'Delivery Driver in Jeddah Al Safa – Experience & Valid License');
    assert.equal(d.city, 'jeddah'); assert.equal(d.date.slice(0, 16), '2026-12-17T10:46');
    assert.equal(jobs.filter((j) => j.premium).length, 11);
    assert.equal(mourjanNextUrl(S('live/mj_jed_en.html'), { city: 'jeddah', lang: 'en', page: 1 }), 'https://www.mourjan.com/sa/jeddah/jobs/vacancies/en/2/');
  });
  await T('Mourjan: Arabic page – ads without h3 use the snippet link as title; Rabigh/Baha ads not placed in Jeddah', () => {
    const jobs = parseMourjan(S('live/mj_jed_ar.html'), { now: NOW });
    assert.equal(jobs.length, 37);
    const noH3 = jobs.find((j) => j.id === 'mj:30850778');
    assert.equal(noH3.title, 'سيارتك فرصتك لزيادة دخلك متوفر يوزرات منصات');
    assert.ok(noH3.snippet.includes('أبراج التحلية'));
    assert.equal(jobs.find((j) => j.id === 'mj:30854616').city, '', 'Rabigh');
    assert.deepEqual(countByCity(jobs), { makkah: 0, jeddah: 35, taif: 0, multi: 0, none: 2, total: 37 });
  });
  await T('Mourjan: Taif page and URLs (Makkah slug is mecca)', () => {
    const jobs = parseMourjan(S('live/mj_taif_en.html'), { now: NOW });
    assert.equal(jobs.length, 18); assert.ok(jobs.every((j) => j.city === 'taif'));
    assert.equal(mourjanUrl({ city: 'makkah', lang: 'en', page: 3 }), 'https://www.mourjan.com/sa/mecca/jobs/vacancies/en/3/');
    assert.equal(mourjanUrl({ city: 'jeddah' }), 'https://www.mourjan.com/sa/jeddah/jobs/vacancies/');
  });
  await T('fetchMourjan pages until the cutoff (cached pages, offline)', async () => {
    const fetchImpl = cachedFetch;
    const r = await fetchMourjan({ city: 'taif', fetchImpl, now: NOW, gapMs: 0 });
    assert.equal(r.stoppedBy.ar, 'cutoff'); assert.equal(r.stoppedBy.en, 'cutoff');
    assert.ok(r.jobs.length > 80, `taif jobs ${r.jobs.length}`);
    assert.ok(r.jobs.every((j) => withinDays(j, 15, { now: NOW.getTime() })));
    assert.equal(new Set(r.jobs.map((j) => j.id)).size, r.jobs.length);
  });

  // ---------------- Telegram ----------------
  await T('Telegram page split: 20 posts, dates, before-id, hrefs', () => {
    const pg = parseTelegramPage(S('live/tg_makkahjobs.html'), { now: NOW });
    assert.equal(pg.posts.length, 20);
    assert.equal(pg.before, '26664');
    assert.ok(pg.posts.every((p) => p.channel === 'makkahjobs' && p.date && p.url.startsWith('https://t.me/makkahjobs/')));
    assert.equal(telegramUrl('@makkahjobs', 26664), 'https://t.me/s/makkahjobs?before=26664');
  });
  await T('classifyPost: jobs vs channel ads, spam, job seekers, courses', () => {
    const k = (t, o) => classifyPost(t, o).kind;
    assert.equal(k('مطلوب محاسب لشركة مقاولات في جدة، التواصل واتساب 0551234567'), 'job');
    assert.equal(k('إعلان وظيفي 📢\nتعلن شركة عن توفر وظيفة كاشير بمكة'), 'job');
    assert.equal(k('اعلان:\nأفضل عروض الشقق المفروشة في جدة، تواصل معنا'), 'ad');
    assert.equal(k('للإعلان في القناة تواصل مع الإدارة @admin'), 'ad');
    assert.equal(k('أبحث عن عمل في جدة، خبرة 5 سنوات محاسبة، سعودي'), 'seeker');
    assert.equal(k('السلام عليكم أنا باحثة عن عمل بمكة المكرمة أي مجال'), 'seeker');
    assert.equal(k("I'm looking for a job in Jeddah as an accountant, my CV attached"), 'seeker');
    assert.equal(k('تمويل شخصي فوري وسداد قروض بدون تحويل راتب'), 'spam');
    assert.equal(k('سيرة ATS بـ27 وتحسين لينكد إن بـ27 لمتابعين القناة'), 'spam');
    assert.equal(k('شركة كاتريون تعلن (برنامج التدريب التعاوني) لطلاب وطالبات الجامعات'), 'training');
    assert.equal(k('السفارة الأمريكية تعلن 4 دورات تدريبية مجانية عن بعد'), 'training');
    assert.equal(k('برنامج تدريب منتهي بالتوظيف الفوري برواتب 12,350'), 'program');
    assert.equal(k('فتح التوظيف لدى (شركة البحر الأحمر الدولية) لحملة (الدبلوم فأعلى) بعدة مدن'), 'job', 'degree requirement ≠ course');
    assert.equal(k('مطلوب مدرب – دورة Workplace Safety and Health\nالتواصل واتس 0562474105'), 'job', '"wanted" title wins');
    assert.equal(k('• #سكرتيرة', { hasMedia: true }), 'job');
    assert.equal(k('• #سكرتيرة'), 'other');
    assert.equal(k('أريد موظف مصمم ومشغل مكائن CNC راوتر التواصل 0537295125'), 'job');
    assert.equal(k('انضموا لقناتنا t.me/jobs'), 'other');
  });
  await T('Telegram digests: Tanqeeb triples, item+link pairs, 📌 lists', () => {
    const tq = splitDigest('محضر قهوة (باريستا)\nSaudi Arabia - Jeddah\nhttps://tnqb.me/ss8/qeupv\nاخصائي جلديه\nSaudi Arabia - Makkah\nhttps://tnqb.me/ss8/qeupu');
    assert.deepEqual(tq.map((x) => x.location), ['Jeddah', 'Makkah']);
    assert.deepEqual(tq[0].hrefs, ['https://tnqb.me/ss8/qeupv']);
    const pairs = splitDigest('وظائف الجمعيات الأهلية 📣\n🔴 جمعية أفانين بمكة المكرمة: مدير تنفيذي\nhttps://linkedksa.com/21281/\n🔴 جمعية البر بجدة: أخصائي تنمية موارد\nhttps://linkedksa.com/21283/');
    assert.equal(pairs.length, 2);
    const pins = splitDigest('💥 عناوين الوظائف المنشورة اليوم 12/19\n📌 وظائف محاسب مخزون في جدة لدى شركة الراشد\n📌 وظائف موظف أمن في الدمام\nhttps://go.jobzsa.net/app', ['https://go.jobzsa.net/app']);
    assert.equal(pins.length, 2); assert.deepEqual(pins[0].hrefs, ['https://go.jobzsa.net/app']);
    assert.deepEqual(splitDigest('مطلوب محاسب\nللتقديم bit.ly/x'), []);
  });
  await T('Telegram jobs from the saved Tanqeeb channel: one job per digest item, city from the item', () => {
    const r = parseTelegram(S('live/tg_TanqeebMakkah.html'), { now: NOW, hint: 'makkah' });
    assert.equal(r.posts, 20);
    assert.ok(r.jobs.length > 150, `items ${r.jobs.length}`);
    const c = countByCity(r.jobs);
    assert.ok(c.makkah > 150 && c.jeddah > 0, JSON.stringify(c));
    assert.ok(r.jobs.every((j) => j.cityHint === 'makkah' && (j.city !== 'makkah' || /makkah|mecca/i.test(j.location))));
    assert.ok(r.jobs.every((j) => j.contact && /^https:\/\/tnqb\.me\//.test(j.contact.apply)));
  });
  await T('Telegram jobs from @makkahjobs: strict city (channel name is not a city), training dropped, contacts', () => {
    const r = parseTelegram(S('live/tg_makkahjobs.html'), { now: NOW, hint: 'makkah' });
    const dropped = r.dropped.map((d) => d.kind);
    assert.ok(dropped.filter((k) => k === 'training').length >= 8);
    assert.equal(r.jobs.filter((j) => j.city === 'makkah').length, 0, 'none of these 20 posts is in Makkah');
    const sheraton = r.jobs.find((j) => /شيراتون/.test(j.title));
    assert.equal(sheraton.city, ''); assert.ok(sheraton.otherCities.includes('المدينه المنوره'));
    assert.ok(r.jobs.every((j) => j.contact && j.contact.apply));
    assert.ok(r.jobs.some((j) => j.remote));
  });
  await T('postTitle / postCompany', () => {
    assert.equal(postTitle('(🌐) وظائف مبيعات عن بعد\n\n▪️ مسؤول مبيعات'), 'وظائف مبيعات عن بعد');
    assert.equal(postTitle('إعلان وظيفي 📢\nمطلوب محاسب'), 'إعلان وظيفي: مطلوب محاسب');
    assert.equal(postCompany('فرص عمل مراقب كاميرات لدى فرع شركة الجميل العالمية برواتب تصل إلى 6500'), '');
    assert.equal(postCompany('فرص عمل مراقب كاميرات لدى شركة الجميل العالمية برواتب تصل إلى 6500'), 'شركة الجميل العالمية');
  });
  await T('fetchTelegramChannel walks ?before= pages to the cutoff (cached pages, offline)', async () => {
    const fetchImpl = cachedFetch;
    const r = await fetchTelegramChannel('makkahjobs', { hint: 'makkah', fetchImpl, now: NOW, gapMs: 0 });
    assert.equal(r.stoppedBy, 'cutoff');
    assert.ok(r.pages >= 5 && r.posts > 100, JSON.stringify({ pages: r.pages, posts: r.posts }));
    assert.ok(r.jobs.every((j) => withinDays(j, 15, { now: NOW.getTime() })));
  });

  // ---------------- Tanqeeb / Naukrigulf / Bayt (synthetic markup from the live DOM) + LinkedIn geo (saved) ----------------
  await T('Tanqeeb: cards, promoted flag, via, relative dates, company / Confidential, next page; WAF pages detected', () => {
    const r = parseTanqeeb(F('tanqeeb-synthetic.html'), { now: NOW });
    assert.equal(r.challenge, false);
    assert.deepEqual(r.jobs.map((j) => j.id), ['tq:021428034', 'tq:021575508', 'tq:021575400']);
    const [top, ray, barber] = r.jobs;
    assert.equal(top.promoted, true); assert.equal(top.date.slice(0, 10), '2026-11-18'); assert.equal(withinDays(top, 15, { now: NOW.getTime() }), false);
    assert.equal(ray.company, 'Raytheon'); assert.equal(ray.via, 'founditgulf'); assert.equal(ray.date, '2026-12-19T16:45:00.000Z'); assert.equal(ray.city, 'jeddah');
    assert.equal(barber.company, 'Confidential'); assert.equal(barber.city, 'makkah'); assert.equal(barber.via, 'mourjan');
    assert.equal(r.next, 'https://saudi.tanqeeb.com/s/jobs/jobs-in-jeddah/page/2?order_by=most_recent');
    assert.equal(parseTanqeeb(S('tq.html')).challenge, true);
    assert.equal(parseTanqeeb('', { status: 202 }).challenge, true);
    assert.equal(tanqeebUrl({ city: 'makkah', page: 3 }), 'https://saudi.tanqeeb.com/s/jobs/jobs-in-Saudi-Arabia/jobs-in-makkah/page/3?order_by=most_recent');
    const viaDom = tanqeebItemsToJobs([{ url: 'https://saudi.tanqeeb.com/jobs-in-saudi/all/jobs/021575669.html', title: 'Sales and Marketing Manager', company: 'Altopaz Holding', text: 'Full Time LinkedIn\nOn-site - Saudi - Makkah\n3 hours ago' }], { now: NOW });
    assert.equal(viaDom[0].city, 'makkah'); assert.equal(viaDom[0].company, 'Altopaz Holding'); assert.equal(viaDom[0].date, '2026-12-19T16:45:00.000Z');
  });
  await T('Naukrigulf: jid date, title/company split, location, experience, total', () => {
    assert.equal(jidDate('191226000042'), '2026-12-19T12:00:00.000Z');
    const r = parseNaukrigulf(F('naukrigulf-synthetic.html'), { now: NOW });
    assert.equal(r.total, 136);
    assert.equal(r.jobs.length, 3);
    const [a, b, c] = r.jobs;
    assert.equal(a.title, 'Pre-Sales Engineer - Solutions Architect'); assert.equal(a.company, 'First National Human Resources Company');
    assert.equal(a.location, 'Riyadh , Jeddah - Saudi Arabia'); assert.equal(a.city, 'jeddah'); assert.deepEqual(a.otherCities, ['riyadh']);
    assert.equal(a.experience, '10 - 12 Years'); assert.equal(a.date, '2026-12-19T10:45:00.000Z');
    assert.equal(b.title, 'Electrical Substation Engineer'); assert.equal(b.company, 'Confidential'); assert.equal(b.date.slice(0, 10), '2026-12-17');
    assert.equal(c.title, 'محاسب مالي'); assert.equal(c.company, 'Kazak');
    assert.equal(naukrigulfUrl({ city: 'jeddah', page: 2 }), 'https://www.naukrigulf.com/jobs-in-jeddah-2?freshness=15');
  });
  await T('Bayt: cards, company (link or text), location links, salary, relative date; Cloudflare page detected', () => {
    const r = parseBayt(F('bayt-synthetic.html'), { now: NOW });
    assert.equal(r.total, 7);
    assert.deepEqual(r.jobs.map((j) => [j.id, j.company, j.city]), [['bt:5520194', 'Confidential Company', 'jeddah'], ['bt:5520070', 'Glow Sanctuary', 'jeddah'], ['bt:5519826', 'Michael Page', 'makkah']]);
    assert.equal(r.jobs[1].salary, 'SAR 11,250 - SAR 15,000');
    assert.equal(r.jobs[0].date, '2026-12-19T17:45:00.000Z');
    assert.equal(r.jobs[0].snippet, 'Prepare lighting estimates and BOQs for tenders.');
    assert.equal(parseBayt(S('bayt.html')).challenge, true);
    assert.equal(baytUrl({ city: 'makkah', page: 2 }), 'https://www.bayt.com/en/saudi-arabia/jobs/jobs-in-mecca/?filters%5Bjb_last_modification_date_interval%5D%5B%5D=1&page=2');
  });
  await T('LinkedIn geo: saved guest-search pages for Jeddah, Mecca, Taif', () => {
    const cases = [['li_102141819.html', 10, 'jeddah'], ['li_102270457.html', 10, 'makkah'], ['li_104028027.html', 7, 'taif']];
    for (const [f, n, city] of cases) { const jobs = parseLinkedinGeo(S(f), { now: NOW }); assert.equal(jobs.length, n, f); assert.ok(jobs.every((j) => j.city === city && j.date && /^li:\d+$/.test(j.id)), f); }
    assert.equal(linkedinGeoUrl({ geoId: LINKEDIN_GEO.makkah }), 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=&geoId=102270457&f_TPR=r1296000&start=0');
  });

  // ---------------- live (opt-in) ----------------
  await T('LIVE: Mourjan and Telegram answer and parse', { skip: !process.env.LIVE }, async () => {
    const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
    const mj = parseMourjan(await (await fetch(mourjanUrl({ city: 'jeddah' }), { headers: UA })).text());
    assert.ok(mj.length >= 20, `mourjan ${mj.length}`);
    const tg = parseTelegram(await (await fetch(telegramUrl('jobsjeddah24'), { headers: UA })).text());
    assert.ok(tg.posts >= 10 && tg.jobs.length >= 5, `telegram posts ${tg.posts} jobs ${tg.jobs.length}`);
  });

  // ---------------- local.js orchestration ----------------
  await T('fetchLocalSources: offline Mourjan+Telegram, Tanqeeb challenge → one warm-up → DOM items; Bayt challenge → needs-visit', async () => {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push([url, init.credentials]);
      if (/tanqeeb|bayt/.test(url)) return { ok: true, status: 202, text: async () => '' };
      return cachedFetch(url);
    };
    const warmups = [];
    const warmup = async (url, kind) => { warmups.push(kind); return kind === 'tanqeeb' ? { ok: true, items: [{ url: 'https://saudi.tanqeeb.com/jobs-in-saudi/all/jobs/021575669.html', title: 'Sales and Marketing Manager', company: 'Altopaz Holding', text: 'LinkedIn\nOn-site - Saudi - Makkah\n3 hours ago' }] } : { ok: false }; };
    const r = await fetchLocalSources({ cityId: 'taif', days: 15, now: NOW, fetchImpl, warmup, sources: { mourjan: true, telegram: true, tanqeeb: true, naukrigulf: false, bayt: true, linkedinGeo: false }, telegramChannels: [{ id: 'makkahjobs', hint: 'makkah' }] });
    assert.ok(r.bySource.mourjan.jobs > 80);
    assert.ok(r.bySource.telegram.jobs > 50);
    assert.equal(r.bySource.tanqeeb.jobs, 1); assert.equal(r.bySource.tanqeeb.status.taif, 'dom');
    assert.equal(r.bySource.bayt.status.taif, 'needs-visit');
    assert.deepEqual(warmups.sort(), ['bayt', 'tanqeeb'], 'one warm-up per guarded source');
    assert.ok(calls.filter(([u]) => /tanqeeb|bayt/.test(u)).every(([, c]) => c === 'include'), 'guarded sources carry cookies');
    assert.ok(calls.filter(([u]) => /mourjan|t\.me/.test(u)).every(([, c]) => c === 'omit'), 'open sources never carry cookies');
    assert.ok(r.jobs.length > 0 && r.jobs.every((j) => withinDays(j, 15, { now: NOW.getTime() })));
  });
}
