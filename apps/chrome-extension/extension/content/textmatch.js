// Wazifati AI – text normalisation + fuzzy question matching (Arabic + English).
// Plain script with no imports/exports so it can be injected as a content script AND imported as a side-effect
// module by extension pages / Node tests. It exposes globalThis.__wazifatiText.
(function (root) {
  'use strict';
  if (root.__wazifatiText) return;

  const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  const TATWEEL = /\u0640/g;

  /** Normalise Arabic/English text for matching: digits, alef/ya/ta-marbuta variants, diacritics, tatweel, case, punctuation. */
  function normalize(s) {
    return String(s == null ? '' : s)
      .normalize('NFKC')
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
      .replace(DIACRITICS, '')
      .replace(TATWEEL, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const STOP = new Set(('a an the of to in on for and or with is are was be been do does did you your yours i me my we our us it this that these those ' +
    'what which who whom how why when where please kindly any have has had will would can could should may there here if as at by from about ' +
    'ما ماذا هل هو هي في من على الي الى عن او و ان انت انتي لديك لدي هذا هذه ذلك التي الذي يرجي الرجاء رجاء كيف متي اين اي مع ثم قد لا نعم كم لك لكم نقاط نقطه').split(/\s+/).map(normalize));

  // Light bilingual concept map: Arabic (normalised) and English variants -> one canonical token, so a question saved in one
  // language can match the same question asked in the other.
  const CONCEPTS = {
    salary: ['salary', 'salaries', 'pay', 'compensation', 'wage', 'راتب', 'الراتب', 'رواتب', 'الاجر', 'اجر'],
    expected: ['expected', 'expect', 'expecting', 'expectation', 'expectations', 'desired', 'المتوقع', 'متوقع', 'المتوقعه', 'تتوقع'],
    notice: ['notice', 'الاشعار', 'اشعار', 'الانذار'],
    start: ['start', 'join', 'joining', 'المباشره', 'مباشره', 'تبدا', 'البدء', 'الالتحاق'],
    relocate: ['relocate', 'relocation', 'move', 'الانتقال', 'انتقال', 'للانتقال'],
    experience: ['experience', 'experiences', 'خبره', 'الخبره', 'خبرات', 'الخبرات', 'خبرتك'],
    years: ['years', 'year', 'سنوات', 'سنه', 'عام', 'اعوام'],
    why: ['why', 'لماذا', 'لم'],
    want: ['want', 'interested', 'interest', 'apply', 'applying', 'join', 'ترغب', 'تريد', 'مهتم', 'التقديم', 'تتقدم', 'الانضمام', 'انضمام', 'تنضم'],
    valid: ['valid', 'ساري', 'ساريه', 'صالح', 'صالحه'],
    company: ['company', 'organization', 'organisation', 'employer', 'الشركه', 'شركه', 'شركتنا', 'شركتكم', 'الجهه', 'المنظمه'],
    role: ['role', 'position', 'job', 'vacancy', 'الوظيفه', 'وظيفه', 'المنصب', 'الدور'],
    yourself: ['yourself', 'about', 'introduce', 'نفسك', 'عنك', 'عرف', 'نبذه'],
    strength: ['strength', 'strengths', 'strong', 'قوه', 'القوه', 'قوتك', 'قوتي'],
    weakness: ['weakness', 'weaknesses', 'ضعف', 'الضعف', 'ضعفك', 'ضعفي'],
    english: ['english', 'الانجليزيه', 'الانجليزي', 'انجليزي', 'الانكليزيه'],
    arabic: ['arabic', 'العربيه', 'عربي'],
    language: ['language', 'languages', 'لغه', 'اللغه', 'اللغات', 'لغات'],
    license: ['license', 'licence', 'driving', 'رخصه', 'الرخصه', 'قياده', 'القياده'],
    nationality: ['nationality', 'citizenship', 'الجنسيه', 'جنسيه'],
    visa: ['visa', 'sponsorship', 'sponsor', 'iqama', 'تاشيره', 'كفاله', 'الكفاله', 'اقامه', 'الاقامه', 'نقل'],
    available: ['available', 'availability', 'متاح', 'متاحا', 'التفرغ', 'متفرغ'],
    shift: ['shift', 'shifts', 'night', 'weekend', 'weekends', 'مناوبات', 'ورديات', 'نوبات', 'العطل'],
    travel: ['travel', 'السفر', 'سفر'],
    remote: ['remote', 'remotely'],
    hear: ['hear', 'heard', 'found', 'source', 'سمعت', 'عرفت', 'وجدت'],
    graduate: ['graduate', 'graduation', 'graduated', 'التخرج', 'تخرج', 'خريج'],
    degree: ['degree', 'qualification', 'major', 'المؤهل', 'مؤهل', 'التخصص', 'تخصص'],
    skills: ['skills', 'skill', 'المهارات', 'مهارات', 'مهاره'],
    certificate: ['certificate', 'certification', 'certifications', 'شهاده', 'شهادات', 'الشهادات'],
    age: ['age', 'old', 'العمر', 'عمر', 'عمرك'],
    city: ['city', 'location', 'based', 'live', 'المدينه', 'مدينه', 'تسكن', 'تقيم', 'السكن'],
    gender: ['gender', 'sex', 'الجنس'],
    phone: ['phone', 'mobile', 'whatsapp', 'الجوال', 'جوال', 'الهاتف', 'هاتف'],
    email: ['email', 'mail', 'البريد', 'الالكتروني'],
    name: ['name', 'الاسم', 'اسم'],
    date: ['date', 'تاريخ', 'التاريخ'],
    birth: ['birth', 'born', 'الميلاد', 'ميلاد'],
    current: ['current', 'currently', 'present', 'الحالي', 'حاليا', 'الحاليه'],
    employed: ['employed', 'working', 'work', 'employment', 'تعمل', 'موظف', 'العمل'],
    cover: ['cover', 'motivation', 'الدافع', 'التحفيز', 'خطاب'],
  };
  const CANON = new Map();
  for (const [k, words] of Object.entries(CONCEPTS)) for (const w of words) CANON.set(normalize(w), k);

  function stemAr(t) {
    if (!/[\u0600-\u06FF]/.test(t)) return t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;
    let x = t;
    for (const p of ['وال', 'بال', 'كال', 'فال', 'لل', 'ال']) { if (x.startsWith(p) && x.length - p.length >= 3) { x = x.slice(p.length); break; } }
    if (x.length > 4 && x.startsWith('و')) x = x.slice(1);
    for (const s of ['ات', 'ون', 'ين', 'ها', 'هم', 'كم', 'نا', 'ك', 'ه']) { if (x.endsWith(s) && x.length - s.length >= 3) { x = x.slice(0, -s.length); break; } }
    return x;
  }

  /** Meaningful tokens (stop-words removed, bilingual concepts mapped to one canonical token). */
  function tokens(s) {
    const out = [];
    for (const raw of normalize(s).split(' ')) {
      if (!raw || STOP.has(raw)) continue;
      const canon = CANON.get(raw) || CANON.get(stemAr(raw));
      if (canon) { out.push('#' + canon); continue; }
      if (raw.length < 2) continue;
      out.push(stemAr(raw));
    }
    return out;
  }

  function trigrams(s) {
    const x = ` ${normalize(s)} `;
    const set = new Set();
    for (let i = 0; i < x.length - 2; i++) set.add(x.slice(i, i + 3));
    return set;
  }

  /** Similarity 0..1 of two question texts (token Dice blended with character-trigram Jaccard). */
  function similarity(a, b) {
    const na = normalize(a), nb = normalize(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const ta = new Set(tokens(a)), tb = new Set(tokens(b));
    let inter = 0;
    for (const t of ta) if (tb.has(t)) inter++;
    const dice = ta.size + tb.size ? (2 * inter) / (ta.size + tb.size) : 0;
    const ga = trigrams(a), gb = trigrams(b);
    let gi = 0;
    for (const g of ga) if (gb.has(g)) gi++;
    const jac = gi / (ga.size + gb.size - gi || 1);
    let score = 0.65 * dice + 0.35 * jac;
    // one set fully contained in the other (e.g. "Expected salary" vs "What is your expected salary (SAR)?")
    const small = ta.size <= tb.size ? ta : tb, big = small === ta ? tb : ta;
    if (small.size >= 2 && [...small].every((t) => big.has(t))) score = Math.max(score, 0.82);
    return Math.min(1, score);
  }

  /** Best saved answer for a question, or null. items: [{q, a, ...}] */
  function bestMatch(question, items, threshold = 0.6) {
    let best = null, bestScore = 0;
    for (const it of items || []) {
      if (!it || !it.q || it.a == null || it.a === '') continue;
      const s = similarity(question, it.q);
      if (s > bestScore) { best = it; bestScore = s; }
    }
    return best && bestScore >= threshold ? { item: best, score: Math.round(bestScore * 100) / 100 } : null;
  }

  const YES = ['yes', 'y', 'true', 'نعم', 'اجل', 'ايوه', 'موافق'];
  const NO = ['no', 'n', 'false', 'لا', 'كلا', 'غير موافق'];
  const SYN = { yes: YES, no: NO, male: ['male', 'man', 'ذكر', 'رجل'], female: ['female', 'woman', 'انثي', 'امراه'] };
  // Bilingual value groups for common option lists (cities, nationality, notice period, languages, degrees).
  const VALUE_GROUPS = [
    ['riyadh', 'الرياض'], ['jeddah', 'jedda', 'جده'], ['dammam', 'الدمام'], ['makkah', 'mecca', 'مكه', 'مكه المكرمه'], ['madinah', 'medina', 'المدينه', 'المدينه المنوره'],
    ['khobar', 'al khobar', 'الخبر'], ['dhahran', 'الظهران'], ['taif', 'الطايف'], ['abha', 'ابها'], ['tabuk', 'تبوك'], ['jubail', 'الجبيل'], ['yanbu', 'ينبع'],
    ['buraidah', 'بريده'], ['hail', 'حايل'], ['jazan', 'جازان'], ['najran', 'نجران'], ['al ahsa', 'الاحساء'], ['qassim', 'القصيم'],
    ['dubai', 'دبي'], ['abu dhabi', 'ابوظبي', 'ابو ظبي'], ['doha', 'الدوحه'], ['kuwait', 'الكويت'], ['manama', 'المنامه'], ['muscat', 'مسقط'],
    ['saudi', 'saudi arabian', 'saudi arabia', 'ksa', 'سعودي', 'سعوديه', 'السعوديه', 'المملكه العربيه السعوديه'],
    ['immediately', 'immediate', 'now', 'فورا', 'فوري', 'فورا بدون فتره اشعار'], ['1 month', 'one month', 'شهر', 'شهر واحد'], ['2 weeks', 'two weeks', 'اسبوعين'],
    ['english', 'الانجليزيه', 'انجليزي'], ['arabic', 'العربيه', 'عربي'], ['bachelor', 'bachelors', 'bachelor s degree', 'bsc', 'b sc', 'bs', 'ba', 'beng', 'بكالوريوس'], ['master', 'masters', 'msc', 'm sc', 'mba', 'ماجستير'], ['diploma', 'دبلوم'],
  ].map((g) => g.map((x) => normalize(x)));

  /** Pick the option (by label text) that best matches a wanted value. Returns index or -1. */
  function pickOption(want, labels) {
    const w = normalize(want);
    if (!w) return -1;
    const L = labels.map((l) => normalize(l));
    let group = null;
    for (const [k, list] of Object.entries(SYN)) if (k === w || list.map(normalize).includes(w)) group = list.map(normalize);
    if (group) { const i = L.findIndex((l) => group.includes(l) || group.some((g) => g.length > 1 && (l.startsWith(g + ' ') || l === g))); if (i >= 0) return i; }
    for (const g of VALUE_GROUPS) {
      if (!g.some((x) => x === w || w.startsWith(x + ' ') || w.endsWith(' ' + x))) continue;
      const j = L.findIndex((l) => g.some((x) => l === x || l.startsWith(x + ' ') || l.endsWith(' ' + x) || l.includes(' ' + x + ' ')));
      if (j >= 0) return j;
    }
    let i = L.findIndex((l) => l === w);
    if (i >= 0) return i;
    i = L.findIndex((l) => l && (l.includes(w) || (w.includes(l) && l.length > 2)));
    if (i >= 0) return i;
    let best = -1, bs = 0;
    L.forEach((l, j) => { const s = similarity(w, l); if (s > bs) { bs = s; best = j; } });
    return bs >= 0.5 ? best : -1;
  }

  const api = { normalize, tokens, similarity, bestMatch, pickOption, stemAr };
  root.__wazifatiText = api;
})(globalThis);
