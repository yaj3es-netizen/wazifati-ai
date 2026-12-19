// Wazifati AI – city names, strict location matching and clean location labels (EN + AR). Pure; unit-tested in Node.
//
// Job boards write the same place many ways: "Mecca, Makkah, Saudi Arabia", "Makkah Al Mukarramah", "مكة المكرمة",
// "Jeddah, Makkah Province" (a Jeddah job whose REGION is Makkah) or "Riyadh, RIYADH, Saudi Arabia". This module reads a
// location string as "city, region, country" so a Jeddah job is never counted as Makkah just because its province is.

/** Saudi + GCC cities. region = the province id; near = cities shown only when the user turns on "Nearby". */
export const CITIES = [
  { id: 'makkah', en: 'Makkah', ar: 'مكة المكرمة', cc: 'sa', region: 'makkah', near: ['jeddah', 'taif'],
    aliases: ['makkah', 'mecca', 'makka', 'makah', 'meccah', 'mekka', 'mekkah', 'makkah al mukarramah', 'makkah al-mukarramah', 'makkah almukarramah', 'makkah al mukarrama', 'mecca al mukarramah', 'holy makkah', 'holy mecca', 'umm al qura', 'مكة', 'مكه', 'مكة المكرمة', 'مكه المكرمه', 'مكة المكرّمة', 'العاصمة المقدسة'] },
  { id: 'jeddah', en: 'Jeddah', ar: 'جدة', cc: 'sa', region: 'makkah', near: ['makkah', 'rabigh', 'kaec', 'thuwal'],
    aliases: ['jeddah', 'jiddah', 'jedda', 'jidda', 'djeddah', 'jeddah city', 'جدة', 'جده'] },
  { id: 'taif', en: 'Taif', ar: 'الطائف', cc: 'sa', region: 'makkah', near: ['makkah'],
    aliases: ['taif', 'al taif', 'at taif', 'al-taif', 'altaif', "ta'if", 'taef', 'الطائف', 'طائف'] },
  { id: 'rabigh', en: 'Rabigh', ar: 'رابغ', cc: 'sa', region: 'makkah', near: ['jeddah', 'kaec'], aliases: ['rabigh', 'رابغ'] },
  { id: 'kaec', en: 'King Abdullah Economic City', ar: 'مدينة الملك عبدالله الاقتصادية', cc: 'sa', region: 'makkah', near: ['jeddah', 'rabigh'], aliases: ['king abdullah economic city', 'kaec', 'مدينة الملك عبدالله الاقتصادية'] },
  { id: 'thuwal', en: 'Thuwal', ar: 'ثول', cc: 'sa', region: 'makkah', near: ['jeddah'], aliases: ['thuwal', 'kaust', 'ثول'] },
  { id: 'riyadh', en: 'Riyadh', ar: 'الرياض', cc: 'sa', region: 'riyadh', near: ['diriyah', 'kharj'],
    aliases: ['riyadh', 'riyad', 'ar riyadh', 'ar riyad', 'ar-riyadh', 'al riyadh', 'alriyadh', 'riyadh city', 'الرياض', 'رياض'] },
  { id: 'diriyah', en: 'Diriyah', ar: 'الدرعية', cc: 'sa', region: 'riyadh', near: ['riyadh'], aliases: ['diriyah', 'diriya', 'ad diriyah', 'الدرعية'] },
  { id: 'kharj', en: 'Al Kharj', ar: 'الخرج', cc: 'sa', region: 'riyadh', near: ['riyadh'], aliases: ['al kharj', 'alkharj', 'kharj', 'الخرج'] },
  { id: 'dammam', en: 'Dammam', ar: 'الدمام', cc: 'sa', region: 'eastern', near: ['khobar', 'dhahran', 'qatif', 'jubail'],
    aliases: ['dammam', 'ad dammam', 'ad-dammam', 'al dammam', 'الدمام', 'دمام'] },
  { id: 'khobar', en: 'Al Khobar', ar: 'الخبر', cc: 'sa', region: 'eastern', near: ['dammam', 'dhahran', 'qatif'],
    aliases: ['khobar', 'al khobar', 'al-khobar', 'alkhobar', 'alkhubar', 'al khubar', 'el khobar', 'الخبر'] },
  { id: 'dhahran', en: 'Dhahran', ar: 'الظهران', cc: 'sa', region: 'eastern', near: ['dammam', 'khobar'], aliases: ['dhahran', 'az zahran', 'الظهران'] },
  { id: 'qatif', en: 'Qatif', ar: 'القطيف', cc: 'sa', region: 'eastern', near: ['dammam', 'khobar'], aliases: ['qatif', 'al qatif', 'القطيف'] },
  { id: 'jubail', en: 'Jubail', ar: 'الجبيل', cc: 'sa', region: 'eastern', near: ['dammam'], aliases: ['jubail', 'al jubail', 'al-jubail', 'aljubail', 'الجبيل'] },
  { id: 'ahsa', en: 'Al Ahsa', ar: 'الأحساء', cc: 'sa', region: 'eastern', near: [], aliases: ['al ahsa', 'al-ahsa', 'alahsa', 'ahsa', 'al hasa', 'hofuf', 'al hofuf', 'hufuf', 'الأحساء', 'الاحساء', 'الهفوف'] },
  { id: 'madinah', en: 'Madinah', ar: 'المدينة المنورة', cc: 'sa', region: 'madinah', near: ['yanbu'],
    aliases: ['madinah', 'medina', 'madina', 'al madinah', 'al-madinah', 'almadinah', 'al madinah al munawwarah', 'madinah al munawwarah', 'medina al munawwarah', 'المدينة المنورة', 'المدينه المنوره', 'المدينة'] },
  { id: 'yanbu', en: 'Yanbu', ar: 'ينبع', cc: 'sa', region: 'madinah', near: ['madinah'], aliases: ['yanbu', 'yanbu al bahr', 'ينبع'] },
  { id: 'abha', en: 'Abha', ar: 'أبها', cc: 'sa', region: 'asir', near: ['khamis'], aliases: ['abha', 'أبها', 'ابها'] },
  { id: 'khamis', en: 'Khamis Mushait', ar: 'خميس مشيط', cc: 'sa', region: 'asir', near: ['abha'], aliases: ['khamis mushait', 'khamis mushayt', 'khamis', 'خميس مشيط'] },
  { id: 'tabuk', en: 'Tabuk', ar: 'تبوك', cc: 'sa', region: 'tabuk', near: [], aliases: ['tabuk', 'tabouk', 'تبوك'] },
  { id: 'neom', en: 'NEOM', ar: 'نيوم', cc: 'sa', region: 'tabuk', near: [], aliases: ['neom', 'نيوم'] },
  { id: 'alula', en: 'AlUla', ar: 'العلا', cc: 'sa', region: 'madinah', near: [], aliases: ['alula', 'al ula', 'al-ula', 'العلا'] },
  { id: 'buraidah', en: 'Buraidah', ar: 'بريدة', cc: 'sa', region: 'qassim', near: ['unaizah'], aliases: ['buraidah', 'buraydah', 'buraida', 'بريدة', 'بريده'] },
  { id: 'unaizah', en: 'Unaizah', ar: 'عنيزة', cc: 'sa', region: 'qassim', near: ['buraidah'], aliases: ['unaizah', 'unayzah', 'onaizah', 'عنيزة'] },
  { id: 'hail', en: 'Hail', ar: 'حائل', cc: 'sa', region: 'hail', near: [], aliases: ['hail', "ha'il", 'hayil', 'حائل'] },
  { id: 'jazan', en: 'Jazan', ar: 'جازان', cc: 'sa', region: 'jazan', near: [], aliases: ['jazan', 'jizan', 'gizan', 'جازان', 'جيزان'] },
  { id: 'najran', en: 'Najran', ar: 'نجران', cc: 'sa', region: 'najran', near: [], aliases: ['najran', 'نجران'] },
  { id: 'baha', en: 'Al Baha', ar: 'الباحة', cc: 'sa', region: 'baha', near: [], aliases: ['al baha', 'albaha', 'baha', 'الباحة'] },
  { id: 'arar', en: 'Arar', ar: 'عرعر', cc: 'sa', region: 'northern', near: [], aliases: ['arar', 'عرعر'] },
  { id: 'sakaka', en: 'Sakaka', ar: 'سكاكا', cc: 'sa', region: 'jouf', near: [], aliases: ['sakaka', 'skaka', 'سكاكا'] },
  { id: 'dubai', en: 'Dubai', ar: 'دبي', cc: 'ae', region: 'dubai', near: ['sharjah'], aliases: ['dubai', 'dubayy', 'دبي'] },
  { id: 'abudhabi', en: 'Abu Dhabi', ar: 'أبوظبي', cc: 'ae', region: 'abudhabi', near: [], aliases: ['abu dhabi', 'abudhabi', 'abu-dhabi', 'أبوظبي', 'ابوظبي', 'أبو ظبي'] },
  { id: 'sharjah', en: 'Sharjah', ar: 'الشارقة', cc: 'ae', region: 'sharjah', near: ['dubai'], aliases: ['sharjah', 'الشارقة'] },
  { id: 'doha', en: 'Doha', ar: 'الدوحة', cc: 'qa', region: 'doha', near: [], aliases: ['doha', 'الدوحة'] },
  { id: 'kuwait', en: 'Kuwait City', ar: 'مدينة الكويت', cc: 'kw', region: 'kuwait', near: [], aliases: ['kuwait city', 'madinat al kuwayt', 'مدينة الكويت'] },
  { id: 'manama', en: 'Manama', ar: 'المنامة', cc: 'bh', region: 'manama', near: [], aliases: ['manama', 'المنامة'] },
  { id: 'muscat', en: 'Muscat', ar: 'مسقط', cc: 'om', region: 'muscat', near: [], aliases: ['muscat', 'masqat', 'مسقط'] },
];

/** Province names (they double as city names for Makkah, Riyadh, Madinah…, so position in the string decides). */
export const REGIONS = {
  makkah: { en: 'Makkah Region', ar: 'منطقة مكة المكرمة', capital: 'makkah', aliases: ['makkah region', 'makkah province', 'mecca region', 'mecca province', 'makkah al mukarramah province', 'makkah al-mukarramah province', 'western region', 'western province', 'منطقة مكة المكرمة', 'منطقة مكة', 'المنطقة الغربية'] },
  riyadh: { en: 'Riyadh Region', ar: 'منطقة الرياض', capital: 'riyadh', aliases: ['riyadh region', 'riyadh province', 'ar riyad province', 'central region', 'central province', 'منطقة الرياض', 'المنطقة الوسطى'] },
  eastern: { en: 'Eastern Province', ar: 'المنطقة الشرقية', capital: 'dammam', aliases: ['eastern province', 'eastern region', 'ash sharqiyah', 'sharqia', 'المنطقة الشرقية', 'الشرقية'] },
  madinah: { en: 'Madinah Region', ar: 'منطقة المدينة المنورة', capital: 'madinah', aliases: ['madinah region', 'madinah province', 'medina province', 'al madinah province', 'منطقة المدينة المنورة'] },
  asir: { en: 'Asir', ar: 'عسير', capital: 'abha', aliases: ['asir', 'aseer', 'asir province', 'عسير', 'منطقة عسير'] },
  qassim: { en: 'Qassim', ar: 'القصيم', capital: 'buraidah', aliases: ['qassim', 'al qassim', 'al-qassim', 'qassim province', 'القصيم'] },
  tabuk: { en: 'Tabuk Region', ar: 'منطقة تبوك', capital: 'tabuk', aliases: ['tabuk province', 'tabuk region', 'منطقة تبوك'] },
  hail: { en: 'Hail Region', ar: 'منطقة حائل', capital: 'hail', aliases: ['hail province', 'hail region', 'منطقة حائل'] },
  jazan: { en: 'Jazan Region', ar: 'منطقة جازان', capital: 'jazan', aliases: ['jazan province', 'jazan region', 'jizan province', 'منطقة جازان'] },
  najran: { en: 'Najran Region', ar: 'منطقة نجران', capital: 'najran', aliases: ['najran province', 'najran region', 'منطقة نجران'] },
  baha: { en: 'Al Baha Region', ar: 'منطقة الباحة', capital: 'baha', aliases: ['al bahah province', 'al baha province', 'منطقة الباحة'] },
  northern: { en: 'Northern Borders', ar: 'الحدود الشمالية', capital: 'arar', aliases: ['northern borders', 'northern borders province', 'الحدود الشمالية'] },
  jouf: { en: 'Al Jouf', ar: 'الجوف', capital: 'sakaka', aliases: ['al jouf', 'al jawf', 'aljouf', 'الجوف'] },
};

const COUNTRY_WORDS = {
  sa: ['saudi arabia', 'kingdom of saudi arabia', 'ksa', 'saudi', 'k.s.a', 'k.s.a.', 'sa', 'sau', 'المملكة العربية السعودية', 'السعودية', 'المملكة'],
  ae: ['united arab emirates', 'uae', 'u.a.e', 'u.a.e.', 'emirates', 'ae', 'الإمارات', 'الامارات', 'الإمارات العربية المتحدة'],
  qa: ['qatar', 'qa', 'قطر'], kw: ['kuwait', 'kw', 'الكويت'], bh: ['bahrain', 'bh', 'البحرين'], om: ['oman', 'om', 'عمان', 'عُمان', 'سلطنة عمان'],
};
export const COUNTRY_NAMES = { sa: { en: 'Saudi Arabia', ar: 'السعودية' }, ae: { en: 'UAE', ar: 'الإمارات' }, qa: { en: 'Qatar', ar: 'قطر' }, kw: { en: 'Kuwait', ar: 'الكويت' }, bh: { en: 'Bahrain', ar: 'البحرين' }, om: { en: 'Oman', ar: 'عُمان' } };

/** Light normalisation for place names (EN + AR). */
export function normPlace(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[’'`]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

const CITY_BY_ALIAS = new Map();
for (const c of CITIES) for (const a of [c.en, c.ar, c.id, ...c.aliases]) { const n = normPlace(a); if (n && !CITY_BY_ALIAS.has(n)) CITY_BY_ALIAS.set(n, c); }
const REGION_BY_ALIAS = new Map();
for (const [id, r] of Object.entries(REGIONS)) for (const a of [r.en, r.ar, ...r.aliases]) REGION_BY_ALIAS.set(normPlace(a), id);
const COUNTRY_BY_WORD = new Map();
for (const [cc, ws] of Object.entries(COUNTRY_WORDS)) for (const w of ws) COUNTRY_BY_WORD.set(normPlace(w), cc);

/** True when the text is exactly a city name (any spelling), e.g. "Makkah" but not "Makkah Co". */
export function isCityName(text) { return CITY_BY_ALIAS.has(normPlace(text)); }

export function cityById(id) { return CITIES.find((c) => c.id === id) || null; }

/** Map a typed / parsed city (any spelling, EN or AR) or a legacy location id ("mecca", "medina") to a city id. */
export function cityIdOf(text) {
  const legacy = { mecca: 'makkah', medina: 'madinah' };
  if (legacy[text]) return legacy[text];
  if (cityById(text)) return text;
  const n = normPlace(text).replace(/^(city of|مدينة) /, '');
  if (!n) return '';
  if (CITY_BY_ALIAS.has(n)) return CITY_BY_ALIAS.get(n).id;
  // "Riyadh 12345", "Jeddah - Al Rawdah": first matching alias at the start
  for (const [a, c] of CITY_BY_ALIAS) if (a.length > 3 && (n.startsWith(`${a} `) || n.endsWith(` ${a}`))) return c.id;
  return '';
}

const REMOTE_RE = /\b(remote|remotely|work from home|wfh|anywhere|distributed|telecommute|virtual)\b|عن بعد|عن بُعد|من المنزل/i;

/**
 * Parse a job location string into groups. Each group: { city, region, cc, remote, raw }.
 * "Mecca, Makkah, Saudi Arabia" → city makkah · "Jeddah, Makkah Province, Saudi Arabia" → city jeddah, region makkah ·
 * "Makkah Region" → region makkah · "Riyadh; Jeddah" → two groups · "Remote - Saudi Arabia" → remote, cc sa.
 */
export function parseLocation(loc) {
  const raw = String(loc || '').trim().replace(/(Saudi Arabia|United Arab Emirates|Qatar|Kuwait|Bahrain|Oman)\s+(?=[A-Z])/g, '$1; ');
  if (!raw) return [];
  const groups = raw.split(/\s*(?:;|\||\/|\n|\bor\b|\band\b|،\s*أو|\s+·\s+|\s+•\s+)\s*/i).filter(Boolean);
  const out = [];
  for (const gRaw of groups) {
    const remote = REMOTE_RE.test(gRaw);
    const segs = gRaw.split(/\s*(?:,|،|\s-\s|\s–\s|\s—\s|\(|\)|:)\s*/).map((s) => s.trim()).filter(Boolean);
    let city = '', region = '', cc = '';
    segs.forEach((seg, i) => {
      const n = normPlace(seg.replace(REMOTE_RE, ' ')).replace(/\b(hybrid|on ?site|onsite|office|hq|headquarters|metropolitan area|area|governorate)\b/g, ' ').replace(/\s+/g, ' ').trim();
      if (!n) return;
      if (COUNTRY_BY_WORD.has(n)) { cc = cc || COUNTRY_BY_WORD.get(n); return; }
      if (REGION_BY_ALIAS.has(n)) { region = region || REGION_BY_ALIAS.get(n); return; }
      const c = CITY_BY_ALIAS.get(n) || (cityIdOf(n) ? cityById(cityIdOf(n)) : null);
      if (c) {
        if (!city) { city = c.id; cc = cc || c.cc; }
        // "SAU - Makkah - Jiddah", "Saudi Arabia, Makkah, Jeddah": the first name was the province, the later one is the city
        else if (c.id !== city && REGIONS[c.region]?.capital === city && cityById(city)?.region === c.region) { region = c.region; city = c.id; }
        else if (!region && c.id === REGIONS[c.region]?.capital && i > 0) region = c.region; // 2nd segment "Makkah" = province
        else if (!region && REGIONS[cityById(city)?.region]?.capital === c.id) region = cityById(city).region;
        return;
      }
    });
    if (!city && !region && !cc && !remote) {
      // free text such as "Saudi Arabia - Makkah Al Mukarramah Office"
      const n = normPlace(gRaw);
      for (const [a, c] of CITY_BY_ALIAS) if (a.length > 3 && new RegExp(`(^| )${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(n)) { city = c.id; cc = c.cc; break; }
      if (!city) for (const [w, k] of COUNTRY_BY_WORD) if (w.length > 2 && new RegExp(`(^| )${w}( |$)`).test(n)) { cc = k; break; }
    }
    if (city && !region) region = cityById(city)?.region || '';
    if (city && !cc) cc = cityById(city)?.cc || '';
    out.push({ city, region, cc, remote, raw: gRaw.trim() });
  }
  return out;
}

/**
 * How a job's location relates to the chosen city: 'city' | 'region' | 'nearby' | '' (no match).
 * 'region' = the posting names only the province (e.g. "Makkah Region") of the chosen city.
 * Nearby cities count only when opts.nearby is on.
 */
export function cityMatch(job, cityId, { nearby = false } = {}) {
  const c = cityById(cityIdOf(cityId));
  if (!c) return '';
  const groups = parseLocation([job.location, job.city].filter(Boolean).join('; '));
  let best = '';
  for (const g of groups) {
    if (g.city === c.id) return 'city';
    if (!g.city && g.region && g.region === c.region && REGIONS[g.region]?.capital === c.id) best = best || 'region';
    if (nearby && g.city && c.near.includes(g.city)) best = best === 'region' ? 'region' : 'nearby';
    if (nearby && !g.city && g.region && g.region === c.region) best = best || 'region';
  }
  return best;
}

/** All cities named in a location string (ids). */
export function citiesIn(loc) { return [...new Set(parseLocation(loc).map((g) => g.city).filter(Boolean))]; }

const GCC = new Set(['sa', 'ae', 'qa', 'kw', 'bh', 'om']);
// Remote scopes a person living in Saudi Arabia / the GCC can actually take.
const REMOTE_OPEN = /\b(worldwide|world wide|anywhere|global|globally|international|emea|mena|middle east|gcc|gulf|arab world|saudi|ksa|uae|emirates|qatar|kuwait|bahrain|oman|riyadh|jeddah|dammam|khobar|makkah|mecca|madinah|dubai|abu dhabi|doha|all countries|any country|any location|no location restriction)\b|الخليج|السعودية|الشرق الأوسط|المملكة|الإمارات|أي مكان|عن بعد من السعودية/i;
const REMOTE_FOREIGN = /\b(us|usa|u\.s\.a?|united states|canada|uk|u\.k\.|united kingdom|ireland|eu|europe|european|germany|france|spain|portugal|italy|netherlands|poland|romania|india|pakistan|brazil|mexico|argentina|colombia|latam|americas|north america|south america|apac|asia pacific|australia|new zealand|japan|korea|singapore|philippines|indonesia|china|africa|nigeria|kenya|south africa|egypt|turkey|israel|est|pst|cet|gmt-\d|utc-\d)\b/i;

/**
 * Is this a remote job genuinely open to someone in Saudi Arabia / the GCC? `scope`: 'gcc' (GCC/Saudi only), 'emea'
 * (adds EMEA/MENA/Middle East) or 'any' (adds worldwide). A bare "Remote" with no region is NOT accepted: most such
 * postings are limited to the employer's own country.
 */
export function remoteOpenToGcc(job, scope = 'any') {
  const where = `${job.location || ''} ${job.remoteScope || ''}`;
  const cc = String(job.country || '').toLowerCase();
  if (!(job.remote || REMOTE_RE.test(where))) return false;
  const groups = parseLocation(where);
  if (groups.some((g) => g.cc && GCC.has(g.cc))) return true;
  if (cc.length === 2 && GCC.has(cc)) return true;
  if (/\b(saudi|ksa|gcc|gulf)\b|السعودية|الخليج/i.test(where)) return true;
  if (scope === 'gcc') return false;
  if (/\b(emea|mena|middle east)\b|الشرق الأوسط/i.test(where)) return !/\b(excluding|except)\b[^.]*\b(middle east|emea|mena|saudi)\b/i.test(where);
  if (scope === 'emea') return false;
  if (/\b(worldwide|world wide|anywhere|global|globally|international|all countries|any country|any location|no location restriction)\b|أي مكان/i.test(where)) return !REMOTE_FOREIGN.test(where);
  if (cc.length === 2 && !GCC.has(cc)) return false;
  return false;
}

/** "Riyadh, RIYADH, Saudi Arabia" → "Riyadh, Saudi Arabia"; ALL CAPS → Title Case; repeated parts removed. */
export function cleanLocation(loc) {
  const groups = String(loc || '').split(/\s*(?:;|\|)\s*/).filter(Boolean);
  const outGroups = [];
  const seenGroup = new Set();
  for (const grp of groups) {
    const parts = grp.split(/\s*,\s*/).map((p) => p.trim()).filter(Boolean);
    const seen = new Set();
    const keep = [];
    for (let p of parts) {
      if (/^[A-Z\s.'-]{3,}$/.test(p) && !/^(UAE|KSA|USA|UK|EMEA|MENA|GCC|NEOM|KAEC|KAUST)$/.test(p)) p = p.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
      const n = normPlace(p).replace(/\b(province|region|governorate)\b/g, '').trim();
      const cid = cityIdOf(n);
      const key = cid || n;
      if (!n || seen.has(key)) continue;
      // drop a province segment that just repeats the city's own province ("Jeddah, Makkah Province" keeps Jeddah only)
      if (keep.length && REGION_BY_ALIAS.has(normPlace(p))) continue;
      if (keep.length && cid && REGIONS[cityById(cityIdOf(keep[0]))?.region]?.capital === cid) continue;
      seen.add(key);
      keep.push(p);
    }
    const s = keep.join(', ');
    if (s && !seenGroup.has(normPlace(s))) { seenGroup.add(normPlace(s)); outGroups.push(s); }
  }
  return outGroups.slice(0, 3).join(' · ');
}

/** Short label in the UI language: "مكة المكرمة" / "Makkah" (+ "· عن بعد"), or the cleaned string for unknown places. */
export function displayLocation(loc, lang = 'en', { remote = false } = {}) {
  const groups = parseLocation(loc);
  const names = [];
  for (const g of groups) {
    if (g.city) names.push(cityById(g.city)[lang === 'ar' ? 'ar' : 'en']);
    else if (g.region && REGIONS[g.region]) names.push(REGIONS[g.region][lang === 'ar' ? 'ar' : 'en']);
  }
  const uniq = [...new Set(names)];
  const isRemote = remote || groups.some((g) => g.remote);
  const remoteWord = lang === 'ar' ? 'عن بعد' : 'Remote';
  if (uniq.length) return [uniq.slice(0, 2).join(lang === 'ar' ? '، ' : ', ') + (uniq.length > 2 ? ' +' + (uniq.length - 2) : ''), isRemote ? remoteWord : ''].filter(Boolean).join(' · ');
  const cleaned = cleanLocation(loc);
  if (isRemote) {
    let scope = cleaned.replace(REMOTE_RE, '').replace(/^[\s,–—:()-]+|[\s,–—:()-]+$/g, '').trim();
    const scc = COUNTRY_BY_WORD.get(normPlace(scope));
    if (scc && COUNTRY_NAMES[scc]) scope = COUNTRY_NAMES[scc][lang === 'ar' ? 'ar' : 'en'];
    else if (lang === 'ar') scope = ({ emea: 'أوروبا والشرق الأوسط وأفريقيا', mena: 'الشرق الأوسط وشمال أفريقيا', 'middle east': 'الشرق الأوسط', worldwide: 'من أي مكان', anywhere: 'من أي مكان', global: 'من أي مكان', gcc: 'الخليج' })[normPlace(scope)] || scope;
    return scope ? `${remoteWord} · ${scope}` : remoteWord;
  }
  const cc = groups.find((g) => g.cc)?.cc;
  if (cc && COUNTRY_NAMES[cc] && normPlace(cleaned) && [...COUNTRY_BY_WORD.keys()].includes(normPlace(cleaned))) return COUNTRY_NAMES[cc][lang === 'ar' ? 'ar' : 'en'];
  return cleaned;
}

/** Search phrase for a city on boards that take a location string (LinkedIn uses "Mecca"). */
export function boardLocationName(cityId, board = 'linkedin') {
  const c = cityById(cityIdOf(cityId));
  if (!c) return '';
  const country = COUNTRY_NAMES[c.cc]?.en || '';
  const li = { makkah: 'Mecca', madinah: 'Medina', khobar: 'Al Khobar', kuwait: 'Kuwait City' };
  return board === 'linkedin' ? `${li[c.id] || c.en}, ${country === 'UAE' ? 'United Arab Emirates' : country}` : c.en;
}
