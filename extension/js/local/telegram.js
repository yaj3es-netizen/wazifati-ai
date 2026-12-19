// Wazifati AI – public Telegram job channels, read from the channel's public web preview (https://t.me/s/<channel>).
// No account, no API key: the preview is plain HTML, 20 posts per page, older pages with ?before=<post id>.
// Each post → classified (job ad vs. channel ad / spam / job seeker / training) → job object with contacts (email,
// WhatsApp, apply link). The channel's name is only a hint: many "Jeddah" channels post Riyadh and remote jobs, so the
// city comes from the post text (strict), never from the channel.
import { htmlText, one, attr, normText, parseDate, resolveCity, extractContacts, hasContact, withinDays, cutoffMs, DEFAULT_DAYS } from './common.js';

/** Channels checked in Dec 2026 (see FINDINGS.md for activity). hint = the city the channel is named for. */
export const TELEGRAM_CHANNELS = [
  { id: 'makkahjobs', hint: 'makkah' }, { id: 'jobsjeddah24', hint: 'jeddah' }, { id: 'jeddah_job', hint: 'jeddah' },
  { id: 'TanqeebJeddah', hint: 'jeddah' }, { id: 'TanqeebMakkah', hint: 'makkah' }, { id: 'ewdifh', hint: '' },
  { id: 'jobs4ksa', hint: '' }, { id: 'jobz_sa', hint: '' }, { id: 'saudia_jobs', hint: '' },
  // inactive in Dec 2026 (newest post months old) – kept for completeness, skipped by default:
  { id: 'Jdhjob', hint: 'jeddah', inactive: true }, { id: 'makkahjob', hint: 'makkah', inactive: true }, { id: 'qy7_q', hint: '', inactive: true },
];

export function telegramUrl(channel, before) { return `https://t.me/s/${encodeURIComponent(String(channel).replace(/^@/, ''))}${before ? `?before=${before}` : ''}`; }

/**
 * Split a t.me/s page into posts: [{ channel, postId, url, date, text, hrefs, hasMedia, forwarded }] (oldest first, as on
 * the page) plus `before` (the id for the next, older page, or '').
 */
export function parseTelegramPage(html, { now = new Date() } = {}) {
  const h = String(html || '');
  const posts = [];
  const chunks = h.split(/<div class="tgme_widget_message_wrap/).slice(1);
  for (const c of chunks) {
    const post = attr((c.match(/<div class="tgme_widget_message [^"]*"[^>]*>/) || [''])[0], 'data-post');
    if (!post) continue;
    const [channel, postId] = post.split('/');
    // drop the quoted message of a reply and the link-preview card, which carry someone else's text
    const body = c.replace(/<a class="tgme_widget_message_reply[\s\S]*?<\/a>/g, '').replace(/<a class="tgme_widget_message_link_preview[\s\S]*?<\/a>/g, '');
    const m = body.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const inner = m ? m[1] : '';
    const hrefs = [...inner.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((x) => htmlText(x[1])).filter((u) => !/^\?q=|^https?:\/\/t\.me\/s\//.test(u));
    const dt = attr((c.match(/<time\b[^>]*datetime="[^"]*"[^>]*>/) || [''])[0], 'datetime');
    posts.push({
      channel, postId: Number(postId), url: `https://t.me/${channel}/${postId}`, date: parseDate(dt, now), text: htmlText(inner),
      hrefs, hasMedia: /tgme_widget_message_(?:photo|video|document)/.test(c), forwarded: /tgme_widget_message_forwarded_from/.test(c),
    });
  }
  const before = (h.match(/tme_messages_more[^>]*data-before="(\d+)"/) || [])[1] || '';
  return { posts, before, title: one((h.match(/<div class="tgme_channel_info_header_title[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '') };
}

// ---- classification (runs on normText(): أ/إ→ا, ة→ه, ى/ئ→ي) ----
const JOB_RE = /(?<![\p{L}])(?:وظيفه|وظايف|الوظيفه|الوظايف|وظيفيه|مطلوب|مطلوبه|مطلوبين|نوظف|توظيف|التوظيف|بالتوظيف|فرص\s+عمل|فرصه\s+عمل|فرص\s+وظيفيه|فرصه\s+وظيفيه|شاغر|شاغره|شواغر|للتقديم|التقديم|يعلن|تعلن|اعلنت|تحتاج|بحاجه\s+الي|نبحث\s+عن|يبحث\s+عن|تبحث\s+عن|اريد\s+موظف|اريد\s+موظفه|احتاج\s+موظف|احتاج\s+موظفه|نحتاج|ابغي\s+موظف|ابغا\s+موظف|نبغي|مطلوبين)(?![\p{L}])|\b(?:hiring|vacanc(?:y|ies)|job opening|we are looking for|is looking for|position|required|apply)\b/iu;
const SEEKER_RE = /(?<![\p{L}])(?:ابحث\s+عن\s+(?:عمل|وظيفه|شغل|فرصه)|باحث\s+عن\s+عمل|باحثه\s+عن\s+عمل|باحث\s+عن\s+وظيفه|باحثه\s+عن\s+وظيفه|ارغب\s+في\s+(?:العمل|الحصول\s+علي\s+وظيفه)|ابي\s+وظيفه|ابغي\s+وظيفه|ابغا\s+وظيفه|ابغى\s+وظيفه|ودي\s+بوظيفه|احتاج\s+(?:وظيفه|عمل|شغل)|اريد\s+(?:وظيفه|عمل)|مين\s+يعرف\s+وظيفه|عندكم\s+وظيفه|متاح\s+للعمل|جاهز\s+للعمل|سيرتي\s+الذاتيه)(?![\p{L}])|\b(?:i am looking for (?:a )?(?:job|work|position|opportunity)|i'm looking for (?:a )?(?:job|work)|looking for (?:a )?job|seeking (?:a )?(?:job|position|employment)|open to work|job seeker|my cv|my resume|available for (?:work|job))\b/iu;
// channel-ad markers: "إعلان" on its own (a paid ad), "للإعلان", "إعلان مدفوع", "مساحة إعلانية"; "إعلان وظيفي" is a job.
const AD_RE = /(?:^|\n)\s*[^\p{L}\n]{0,6}(?:اعلان|إعلان)\s*(?:[:：!\-–|]|\n|$)|(?<![\p{L}])(?:للاعلان|لاعلانكم|لإعلانكم|اعلان\s+مدفوع|اعلانات\s+مدفوعه|مساحه\s+اعلانيه|اعلانك\s+معنا|للاعلانات|sponsored|advertisement|paid\s+ad)(?![\p{L}])/iu;
const SPAM_RE = /(?<![\p{L}])(?:قرض|قروض|تمويل\s+شخصي|تمويل\s+فوري|سداد\s+(?:قروض|مديونيات|ديون)|تسديد\s+(?:قروض|مديونيات)|مديونيات|عملات\s+رقميه|بيتكوين|كريبتو|فوركس|تداول\s+العملات|ارباح\s+يوميه|ربح\s+يومي|استثمر\s+معنا|حل\s+واجبات|حل\s+الواجبات|بحوث\s+جامعيه|اعذار\s+طبيه|سكليف|تقارير\s+طبيه|اجازه\s+مرضيه|زياده\s+متابعين|متابعين\s+حقيقيين|للبيع|تاشيرات\s+للبيع|تنازل\s+عن\s+(?:عامله|خادمه|سايق)|نقل\s+خدمات\s+للبيع|اشتراك\s+(?:نتفلكس|شاهد)|كوبون|كود\s+خصم|سيره\s+ats|تحسين\s+لينكد\s*ان|كتابه\s+السيره|كتابه\s+سيره|تصميم\s+السيره|تصميم\s+سيره|البكج|باقه\s+السيره|خصم\s+\d+\s*%|سحب\s+على|مسابقه|جوايز)(?![\p{L}])|\b(?:crypto|bitcoin|forex|binary options|casino|betting|onlyfans|followers|loan|loans)\b/iu;
const TRAINING_RE = /(?<![\p{L}])(?:تدريب\s+تعاوني|التدريب\s+التعاوني|(?:ال)?دوره|(?:ال)?دورات|(?:ال)?كورس|(?:ال)?دبلوم|(?:ال)?دبلومات|(?:ال)?ماجستير|(?:ال)?بكالوريوس\s+عن\s+بعد|فتح\s+القبول|القبول\s+في|(?:ال)?منح\s+الدراسيه|منحه\s+دراسيه|(?:ال)?ابتعاث|ورشه\s+عمل|ورش\s+عمل|برنامج\s+تدريبي|البرامج\s+التدريبيه|شهاده\s+معتمده|سجل\s+الان\s+في\s+الدوره)(?![\p{L}])|\b(?:course|webinar|workshop|bootcamp|scholarship|diploma|admission)\b/iu;
const LEADS_TO_JOB_RE = /(?<![\p{L}])(?:منتهي\s+بالتوظيف|المنتهي\s+بالتوظيف|مبتدي\s+بالتوظيف|المبتدي\s+بالتوظيف|مع\s+التوظيف|يليه\s+توظيف|تدريب\s+على\s+راس\s+العمل)(?![\p{L}])|\bjob[- ]guaranteed\b|\bleading to employment\b/iu;
const PROMO_ONLY_RE = /^(?:\s|[^\p{L}\p{N}]|انضم|انضموا|تابع|تابعونا|تابعنا|قناه|قناتنا|رابط|اشترك|join|follow|channel|@\w+|https?:\/\/\S+)*$/iu;

/**
 * What a post is: { kind: 'job' | 'program' | 'seeker' | 'ad' | 'spam' | 'training' | 'other', reason }.
 * 'program' = a training programme that ends in employment (منتهي بالتوظيف), kept as a job by default.
 */
const TITLE_JOB_RE = /^[^\p{L}]*(?:مطلوب|مطلوبه|مطلوبين|وظيفه|وظايف|فرصه\s+وظيفيه|فرص\s+وظيفيه|فرصه\s+عمل|فرص\s+عمل|نوظف|we'?re\s+hiring|we\s+are\s+hiring|hiring|job\s+opportunity|vacancy)(?![\p{L}])/iu;
const HASHTAG_ROLES_RE = /^(?:\s*[•\-–*▪️◾]*\s*\u2060?\s*#[\p{L}\p{N}_]+(?:\s*\([^)]{0,60}\))?\s*)+$/u;

export function classifyPost(text, { hasMedia = false } = {}) {
  const raw = String(text || '').trim();
  // an image post whose caption is only role hashtags ("• #سكرتيرة"): the details are in the picture
  if (hasMedia && raw && HASHTAG_ROLES_RE.test(raw)) return { kind: 'job', reason: 'role hashtags + image', lowDetail: true };
  if (raw.length < 15) return { kind: 'other', reason: 'empty' };
  const t = normText(raw);
  const head = t.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join('\n');
  if (PROMO_ONLY_RE.test(t)) return { kind: 'other', reason: 'promo' };
  if (SPAM_RE.test(t)) return { kind: 'spam', reason: (t.match(SPAM_RE) || [])[0] };
  if (SEEKER_RE.test(t)) return { kind: 'seeker', reason: (t.match(SEEKER_RE) || [])[0] };
  const job = JOB_RE.test(t);
  if (AD_RE.test(t) && !/(?<![\p{L}])(?:اعلان\s+(?:وظيفي|وظايف|توظيف|عن\s+وظايف|عن\s+وظيفه)|الاعلان\s+عن\s+وظايف)(?![\p{L}])/u.test(t)) return { kind: 'ad', reason: (t.match(AD_RE) || [])[0].trim() };
  if (LEADS_TO_JOB_RE.test(t)) return { kind: 'program', reason: (t.match(LEADS_TO_JOB_RE) || [])[0] };
  if (TITLE_JOB_RE.test(head)) return { kind: 'job', reason: (head.match(TITLE_JOB_RE) || [])[0].trim() };
  // "لحملة الدبلوم / الماجستير" is a requirement, not a course
  const tq = t.replace(/(?:لحمله|حمله|حاملي|حامل|حاملات|مؤهل|يشترط|شهاده)\s*[(（]?\s*(?:ال)?(?:دبلوم|ماجستير|بكالوريوس|ثانويه|دكتوراه)/gu, ' ');
  const hq = tq.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join('\n');
  if (/(?<![\p{L}])(?:\d+\s+)?(?:وظيفه|وظايف|وظيفتان|وظيفتين|شاغر|شواغر)(?![\p{L}])/u.test(hq) && !/(?<![\p{L}])(?:التدريب\s+التعاوني|تدريب\s+تعاوني)(?![\p{L}])/u.test(hq.replace(/وظيفه\s+وفرصه\s+تدريب\s+تعاوني/u, ''))) return { kind: 'job', reason: 'job count in title' };
  if (TRAINING_RE.test(hq) || (TRAINING_RE.test(tq) && !JOB_RE.test(hq))) return { kind: 'training', reason: (tq.match(TRAINING_RE) || [])[0] };
  if (job) return { kind: 'job', reason: (t.match(JOB_RE) || [])[0] };
  return { kind: 'other', reason: 'no job words' };
}

const LEAD = /^[\s\p{Extended_Pictographic}\uFE0F\u200d\u20e3()[\]【】«»"'•▪️◾️◽️⚫️⚪️🔹🔸🔴🟠🟡🟢🔵🟣➖—–\-*#|:.،]+/u;
/** First meaningful line of a post, without the leading emoji/brackets, ≤ 140 chars. */
export function postTitle(text) {
  const lines = String(text || '').split('\n').map((l) => l.replace(LEAD, '').replace(/\s+/g, ' ').trim()).filter((l) => l.length > 3 && !/^#\S+(\s+#\S+)*$/.test(l) && !/^(?:https?:\/\/|www\.|bit\.ly)/i.test(l));
  const GENERIC = /^(?:اعلان\s+وظيفي|اعلان\s+توظيف|فرصه\s+وظيفيه|فرص\s+وظيفيه|فرصه\s+عمل|فرص\s+عمل|وظيفه\s+شاغره|وظايف\s+شاغره|وظيفه\s+جديده|مطلوب|مطلوب\s+للعمل|مطلوب\s+عاجل|عاجل|هام|للتوظيف|job\s+opportunity|we'?re\s+hiring|we\s+are\s+hiring|hiring|vacancy|job\s+vacancy)[\s:!.|\-–\p{Extended_Pictographic}\uFE0F]*$/iu;
  let t = (lines[0] || '').replace(/^#/, '').replace(/(?<=\p{L})_(?=\p{L})/gu, ' ');
  if (GENERIC.test(normText(t)) && lines[1]) t = `${t.replace(/[\s:!.|\-–\p{Extended_Pictographic}\uFE0F]+$/u, '')}: ${lines[1]}`;
  return t.length > 140 ? `${t.slice(0, 137).replace(/\s+\S*$/, '')}…` : t;
}
const ORG_RE = /(?:لدى|لدي|في|ب|بـ|من)\s*((?:شركه|شركة|مؤسسه|مؤسسة|مجموعه|مجموعة|مستشفى|مستشفي|فندق|فنادق|مجمع|مركز|مصنع|جامعه|جامعة|بنك|مصرف|هيئه|هيئة|وزاره|وزارة|متجر|مطعم|مطاعم|صيدليات|صيدليه|معهد|مدارس|مدرسه|اكاديميه|أكاديمية)\s+[^\n،,.:()؛!]{2,45})/u;
/** Employer named in a post ("لدى شركة الجميل العالمية برواتب…" → "شركة الجميل العالمية"), or ''. */
export function postCompany(text) {
  const m = String(text || '').match(ORG_RE);
  if (!m) return '';
  return m[1].split(/\s+(?:براتب|برواتب|بدوام|للعمل|في\s|ب(?:مدينه|مدينة)|للجنسين|للرجال|للنساء|عن\s+بعد|لحمله|لحملة|بمكه|بمكة|بجده|بجدة|بالطايف|بالطائف|بالرياض)/u)[0].replace(/\s+/g, ' ').trim();
}

const URL_LINE = /^(?:https?:\/\/|www\.)\S+$|^(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*$/i;
const BULLET = /^[\s\p{Extended_Pictographic}\uFE0F•▪◾\-–*]+/u;
/**
 * Digest posts list several jobs at once. Returns [{ text, hrefs, location }] (one per job) or [] for a normal post.
 *  • Tanqeeb channels: "Title / Saudi Arabia - Jeddah / https://tnqb.me/…" triples
 *  • "item line / link line" pairs (jobs4ksa: "🔴 جمعية البر بجدة: أخصائي… / https://linkedksa.com/21283/")
 *  • "📌 item" lists under a "عناوين الوظائف" header with one shared link (jobz_sa)
 */
export function splitDigest(text, hrefs = []) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const items = [];
  for (let i = 0; i + 2 < lines.length; i++) {
    const loc = lines[i + 1].match(/^(?:saudi arabia|ksa|السعوديه|السعودية|المملكة العربية السعودية)\s*[-–,]\s*(.+)$/i);
    if (loc && URL_LINE.test(lines[i + 2]) && !URL_LINE.test(lines[i])) { items.push({ text: `${lines[i]}\n${loc[1]}`, hrefs: [lines[i + 2]], location: loc[1].trim() }); i += 2; }
  }
  if (items.length >= 2) return items;
  items.length = 0;
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!URL_LINE.test(lines[i]) && URL_LINE.test(lines[i + 1]) && BULLET.test(lines[i]) && lines[i].replace(BULLET, '').length > 6) { items.push({ text: lines[i].replace(BULLET, '').trim(), hrefs: [lines[i + 1]], location: '' }); i++; }
  }
  if (items.length >= 2) return items;
  items.length = 0;
  if (/عناوين\s+الوظائف|وظائف\s+اليوم|الوظائف\s+المنشورة|today'?s\s+jobs/i.test(lines[0] || '')) {
    const shared = hrefs.length ? [hrefs[hrefs.length - 1]] : lines.filter((l) => URL_LINE.test(l)).slice(-1);
    for (const l of lines.slice(1)) if (/^\s*📌|^\s*🔹|^\s*🔸|^\s*•/u.test(l)) items.push({ text: l.replace(BULLET, '').trim(), hrefs: shared, location: '' });
  }
  return items.length >= 2 ? items : [];
}

/**
 * Posts → jobs. Keeps 'job' (and 'program' unless includePrograms is false); everything else is returned in `dropped`
 * with its kind, so the UI/tests can show why. Digest posts become one job per listed item (id tg:<ch>/<post>#<n>).
 * City: strict from the post (or item) text; the channel's city only in `cityHint`.
 */
export function telegramPostsToJobs(posts, { hint = '', includePrograms = true } = {}) {
  const jobs = []; const dropped = [];
  const salaryOf = (txt) => (normText(txt).match(/(?:براتب|برواتب|الراتب|راتب)\s*(?:يصل\s+الي|تصل\s+الي|يبدا\s+من|تتراوح\s+من|من|اكثر\s+من)?\s*\(?\s*([\d.,]+(?:\s*(?:الي|-|–)\s*[\d.,]+)?)/) || [])[1] || '';
  const make = (p, { text, hrefs, location = '', n = 0, kind, lowDetail }) => {
    const where = resolveCity({ text, location });
    const contact = extractContacts(text, { hrefs, self: `t.me/${p.channel}` });
    return {
      id: `tg:${p.channel}/${p.postId}${n ? `#${n}` : ''}`, title: postTitle(text) || text.slice(0, 80), company: postCompany(text),
      location: location || (where.city ? where.city[0].toUpperCase() + where.city.slice(1) : ''), url: p.url, date: p.date, remote: where.remote,
      salary: salaryOf(text), snippet: text.slice(0, 600), source: 'telegram', host: 't.me', channel: p.channel, kind, lowDetail: lowDetail || undefined,
      city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined, cityHint: hint, contact: hasContact(contact) ? contact : undefined,
    };
  };
  for (const p of posts) {
    const cls = classifyPost(p.text, { hasMedia: p.hasMedia });
    // a digest is judged item by item (a bare "Graphic Designer / Saudi Arabia - Jeddah / link" has no job words), but a
    // digest of courses or a spam list is still dropped as a whole
    const items = ['spam', 'seeker', 'ad', 'training'].includes(cls.kind) ? [] : splitDigest(p.text, p.hrefs);
    if (items.length) {
      let n = 0;
      for (const it of items) { n++; const c = classifyPost(it.text); if (['spam', 'seeker', 'ad', 'training'].includes(c.kind) || (c.kind === 'program' && !includePrograms)) { dropped.push({ url: `${p.url}#${n}`, kind: c.kind, reason: c.reason }); continue; } jobs.push(make(p, { ...it, n, kind: 'digest' })); }
      continue;
    }
    if (!(cls.kind === 'job' || (includePrograms && cls.kind === 'program'))) { dropped.push({ url: p.url, kind: cls.kind, reason: cls.reason }); continue; }
    jobs.push(make(p, { text: p.text, hrefs: p.hrefs, kind: cls.kind, lowDetail: cls.lowDetail }));
  }
  return { jobs, dropped };
}

/** Parse one t.me/s page straight to jobs (convenience for tests and the side panel). */
export function parseTelegram(html, opts = {}) {
  const { posts, before } = parseTelegramPage(html, opts);
  return { ...telegramPostsToJobs(posts, opts), before, posts: posts.length };
}

/**
 * Read a channel back to the cutoff: newest page, then ?before=<id> until a page's oldest post is older than `days`
 * (or maxPages). Returns { channel, jobs, dropped, pages, posts, newest, oldest, stoppedBy }.
 */
export async function fetchTelegramChannel(channel, { hint = '', days = DEFAULT_DAYS, maxPages = 15, gapMs = 800, fetchImpl = globalThis.fetch, now = new Date(), includePrograms = true } = {}) {
  const cut = cutoffMs(days, now.getTime());
  const all = []; let before = ''; let pages = 0; let stoppedBy = 'maxPages';
  for (; pages < maxPages;) {
    if (pages) await new Promise((r) => setTimeout(r, gapMs));
    let html;
    try { const res = await fetchImpl(telegramUrl(channel, before), { credentials: 'omit', headers: { Accept: 'text/html' } }); if (!res.ok) { stoppedBy = `HTTP ${res.status}`; break; } html = await res.text(); } catch (e) { stoppedBy = e.message; break; }
    pages++;
    const pg = parseTelegramPage(html, { now });
    if (!pg.posts.length) { stoppedBy = pages === 1 ? 'no posts (private/unknown channel)' : 'end'; break; }
    all.push(...pg.posts);
    const oldest = Math.min(...pg.posts.map((p) => (p.date ? new Date(p.date).getTime() : Infinity)));
    if (oldest < cut) { stoppedBy = 'cutoff'; break; }
    if (!pg.before) { stoppedBy = 'end'; break; }
    before = pg.before;
  }
  const seen = new Set();
  const fresh = all.filter((p) => !seen.has(p.postId) && seen.add(p.postId) && withinDays(p, days, { now: now.getTime() }));
  const { jobs, dropped } = telegramPostsToJobs(fresh, { hint, includePrograms });
  const dates = all.map((p) => p.date).filter(Boolean).sort();
  return { channel, jobs, dropped, pages, posts: fresh.length, newest: dates[dates.length - 1] || '', oldest: dates[0] || '', stoppedBy };
}
