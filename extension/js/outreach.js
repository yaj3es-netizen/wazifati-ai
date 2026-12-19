// Wazifati – outreach templates (EN/AR) and share texts. Pure functions; nothing is sent without the user's confirmation.
// Arabic is written for the sender's gender ({g:masculine|feminine|neutral} tokens; neutral while the gender is unknown)
// and addresses the recipient respectfully in the plural, so no merged slash forms ever appear.
// Optional parts: "[[text with {var}]]" is dropped when a var inside it is empty, and "[[A||B]]" falls back to B, so a
// missing role, company, degree or city never leaves a broken sentence ("وظيفة المتاحة", "Application for open").
import { renderGendered, genderFromName, effectiveGender, GENDER_TRUST } from './gender.js';
import { transliterateName, degreeToEnglish } from './translit.js';

export const TEMPLATE_IDS = ['application', 'followup', 'thankyou', 'networking'];

export const TEMPLATES = {
  application: {
    en: {
      subject: '[[Application for {role}||Job application]]: {myName}',
      body: `{greeting}

I'd like to apply for [[the {role} role||a role]] at [[{company}||your company]]. [[I have {degreeA}. ]][[I work with {skills}.]]

My CV is attached. I'd be glad to talk whenever suits you.

Thank you for your time.

{signoff}
{myName}
{myPhone}
{myEmail}`,
    },
    ar: {
      subject: '[[التقديم على وظيفة {role}||طلب توظيف]] | {myName}',
      body: `{greeting}

يسرني التقدم إلى [[وظيفة {role}||الوظيفة المتاحة]] لدى [[{company}||جهتكم]]. [[أحمل شهادة {degree}. ]][[ومن مهاراتي {skills}.]]

أرفقت سيرتي الذاتية، {g:وأنا مستعد للمقابلة|وأنا مستعدة للمقابلة|ويسعدني إجراء مقابلة} في الوقت الذي يناسبكم.

{g:شاكرًا لكم وقتكم|شاكرةً لكم وقتكم|شكرًا لوقتكم}.

{signoff}
{myName}
{myPhone}
{myEmail}`,
    },
  },
  followup: {
    en: {
      subject: 'Following up on my [[{role} ]]application',
      body: `{greeting}

I recently applied for [[the {role} role||a role]] at [[{company}||your company]] and wanted to check on its status.

I'm still interested and happy to share anything else you need.

{signoff}
{myName}
{myPhone}`,
    },
    ar: {
      subject: 'متابعة طلب [[وظيفة {role}||التوظيف]]',
      body: `{greeting}

تقدمت مؤخرًا إلى [[وظيفة {role}||الوظيفة المتاحة]] لدى [[{company}||جهتكم]]، وأود الاطمئنان على حالة الطلب.

{g:ما زلت مهتمًا بالوظيفة|ما زلت مهتمةً بالوظيفة|ما زالت الوظيفة تهمّني}، ويسعدني تزويدكم بأي معلومات تحتاجونها.

{signoff}
{myName}
{myPhone}`,
    },
  },
  thankyou: {
    en: {
      subject: 'Thank you for the [[{role} ]]interview',
      body: `{greeting}

Thank you for meeting me about [[the {role} role||the role]] at [[{company}||your company]]. I enjoyed learning about the team, and I'd like to join it.

If you need anything else from me, just let me know.

{signoff}
{myName}`,
    },
    ar: {
      subject: 'شكرًا على مقابلة [[وظيفة {role}||اليوم]]',
      body: `{greeting}

أشكركم على وقتكم في مقابلة [[وظيفة {role}||الوظيفة]] لدى [[{company}||جهتكم]]. سعدتُ بالتعرف على الفريق، وزادت رغبتي في الانضمام إليكم.

يسعدني تزويدكم بأي معلومات أخرى.

{signoff}
{myName}`,
    },
  },
  networking: {
    en: {
      subject: '[[{role} roles||Roles]] at [[{company}||your company]]',
      body: `{greetingShort}

I'm {myName}[[, based in {myCity}]][[, and I have {degreeA}]]. I follow [[{company}'s||your company's]] work[[ and I'm looking at roles like {role}||, and I'd like to work there]].

Could we have a short call, or could you point me to the right person on the team?

Thank you,
{myName}
{myLinkedIn}`,
    },
    ar: {
      subject: '[[وظائف {role}||وظائف]] لدى [[{company}||جهتكم]]',
      body: `{greetingShort}

أنا {myName}[[ من {myCity}]][[، وأحمل شهادة {degree}]]. أتابع أعمال [[{company}||جهتكم]][[، وأبحث عن وظيفة مثل {role}||، وأرغب في الانضمام إليكم]].

هل يمكن أن نتحدث دقائق قليلة، أو ترشدوني إلى الشخص المناسب في الفريق؟

{g:شاكرًا لكم|شاكرةً لكم|مع الشكر}،
{myName}
{myLinkedIn}`,
    },
  },
};

const blank = (v) => v === undefined || v === null || String(v).trim() === '';

/** Replace {var} placeholders; "[[…]]" parts with an empty var are dropped ("[[A||B]]" falls back to B). */
export function fillTemplate(str, vars = {}) {
  const sub = (s) => s.replace(/\{(\w+)\}/g, (m, k) => (blank(vars[k]) ? '' : String(vars[k])));
  const filled = (s) => [...s.matchAll(/\{(\w+)\}/g)].every((m) => !blank(vars[m[1]]));
  return String(str || '')
    .replace(/\[\[([\s\S]*?)(?:\|\|([\s\S]*?))?\]\]/g, (m, a, b) => (filled(a) ? sub(a) : sub(b || '')))
    .replace(/\{(\w+)\}/g, (m, k) => (blank(vars[k]) ? '' : String(vars[k])))
    .replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

/** The sender's grammatical gender: 'm' | 'f' | '' (the user's choice, or a trusted auto-detection ≥ 0.8). */
export function senderGender(profile = {}) {
  return effectiveGender(profile);
}

const hasAr = (s) => /[\u0600-\u06FF]/.test(String(s || ''));
const LANGUAGE_SKILL = /^(arabic|english|french|urdu|hindi|العربية|الإنجليزية|الانجليزية|اللغة العربية|اللغة الإنجليزية|languages?|اللغات)(\s*\(.*\))?$/i;

/** The degree as written in the CV, without the university, city or years ("Bachelor of Science in Computer Science"). */
export function degreeOf(profile = {}) {
  return String(profile.degree || '').split(/[,،|]|\s[–-]\s/)[0].replace(/\(?\b(19|20)\d{2}\b.*$/, '').replace(/[\s(]+$/, '').trim();
}
const DEGREE_WORD = /\b(bachelor|master|b\.?\s?sc|m\.?\s?sc|mba|phd|doctorate|diploma|associate degree)\b/i;
/**
 * The degree for a message in `lang`. An Arabic degree in an English message uses an English line from the education
 * list when the CV has one, else its English form ("بكالوريوس محاسبة" → "Bachelor's degree in Accounting"). An English
 * degree is left out of Arabic copy.
 */
export function degreeFor(profile = {}, lang = 'en') {
  const d = degreeOf(profile);
  if (!d) return '';
  if ((lang === 'ar') === hasAr(d)) return d.replace(/^شهادة\s+/, '');
  if (lang === 'ar') return '';
  const enLine = (profile.education || []).map((x) => degreeOf({ degree: x })).find((x) => x && !hasAr(x) && DEGREE_WORD.test(x));
  return enLine || degreeToEnglish(d);
}
/**
 * The sender's name for a message in `lang`: a name field in that language when there is one (nameEn / nameAr), the
 * profile name when it is already in that script, else (English only) the Arabic name transliterated.
 */
export function nameFor(profile = {}, lang = 'en') {
  const full = String(profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' ')).trim();
  if (lang === 'ar') return String(profile.nameAr || '').trim() || full;
  const en = String(profile.nameEn || '').trim();
  if (en) return en;
  if (full && !hasAr(full)) return full;
  const parts = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
  if (parts && !hasAr(parts)) return parts;
  return transliterateName(full);
}
/** "a Bachelor of …" / "an MBA" for English sentences. */
export function withArticle(d) {
  if (!d) return '';
  const an = /^[aeiou]/i.test(d) || /^(MBA|MSc|MS|MA|MPH|LLM|M\.)/.test(d);
  return `${an ? 'an' : 'a'} ${d}`;
}
/** The field of study ("Computer Science", "المحاسبة"). */
export function fieldOf(profile = {}, lang = 'en') {
  const d = degreeFor(profile, lang);
  if (!d) return '';
  if (lang === 'ar') {
    const f = d.replace(/^(درجة\s+)?(ال)?(بكالوريوس|ماجستير|دكتوراه|دبلوم)(\s+في)?\s*/, '').trim();
    if (!f) return '';
    return /\s/.test(f) || /^ال/.test(f) ? f : `ال${f}`;
  }
  return d.replace(/^(bachelor('?s)?|master('?s)?|doctor(ate)?|diploma|associate)(\s+degree)?(\s+of\s+(science|arts|engineering|business administration))?(\s+(in|of))?\s*/i, '')
    .replace(/^(b\.?\s?sc|b\.?\s?eng|b\.?\s?a|bs|ba|m\.?\s?sc|ms|ma|mba|phd)\.?(\s+(in|of))?\s+/i, '').trim();
}
/** Up to n real skills in the message's script (languages and "Label: value" lines are not skills). */
export function skillsFor(profile = {}, lang = 'en', n = 4) {
  const list = (profile.skills || []).map((s) => String(s).trim()).filter((s) => s && !/[:：]/.test(s) && !LANGUAGE_SKILL.test(s) && s.length <= 40);
  // Arabic copy keeps Latin tool names (SQL, Excel); English copy drops Arabic-only skills
  const usable = lang === 'ar' ? list : list.filter((s) => !hasAr(s));
  const pick = usable.slice(0, n);
  if (!pick.length) return '';
  if (lang === 'ar') return pick.join(' و');
  return pick.length > 1 ? `${pick.slice(0, -1).join(', ')} and ${pick[pick.length - 1]}` : pick[0];
}

function greeting(recipient, lang) {
  const name = String(recipient || '').trim();
  if (lang !== 'ar') return name ? `Dear ${name},` : 'Dear Hiring Team,';
  if (!name) return 'السلام عليكم ورحمة الله وبركاته،';
  const r = genderFromName(name);
  if (r.confidence >= GENDER_TRUST && r.gender === 'f') return `الأستاذة ${name} المحترمة،\nالسلام عليكم ورحمة الله وبركاته،`;
  if (r.confidence >= GENDER_TRUST && r.gender === 'm') return `الأستاذ ${name} المحترم،\nالسلام عليكم ورحمة الله وبركاته،`;
  return `السلام عليكم ورحمة الله وبركاته،`;
}

export function varsFrom(profile = {}, job = {}, recipient = '', lang = 'en') {
  const ar = lang === 'ar';
  const name = String(recipient || '').trim();
  const degree = degreeFor(profile, lang);
  return {
    greeting: greeting(name, lang),
    greetingShort: ar ? (name ? `مرحبًا ${name}،` : 'مرحبًا،') : (name ? `Hi ${name},` : 'Hello,'),
    signoff: ar ? 'مع التحية،' : 'Kind regards,',
    company: String(job.company || '').trim(),
    role: String(job.title || job.role || '').trim(),
    myName: nameFor(profile, lang),
    myPhone: profile.phone || '',
    myEmail: profile.email || '',
    myCity: profile.city || '',
    myLinkedIn: profile.links?.linkedin || '',
    degree,
    degreeA: ar ? degree : withArticle(degree),
    field: fieldOf(profile, lang),
    skills: skillsFor(profile, lang),
  };
}

export function renderTemplate(id, lang, profile, job, recipient, overrides) {
  const t = (overrides && overrides[id] && overrides[id][lang]) || TEMPLATES[id]?.[lang] || TEMPLATES.application.en;
  const vars = varsFrom(profile, job, recipient, lang);
  const g = senderGender(profile);
  return { subject: renderGendered(fillTemplate(t.subject, vars), g), body: renderGendered(fillTemplate(t.body, vars), g) };
}

/** Default (non-AI) cover letter, rendered when it is used so it follows the gender known at that moment. */
export function defaultCoverLetter(profile, lang = 'en', job = {}) {
  return renderTemplate('application', lang, profile, job, '').body;
}

export function jobShareText(job, lang = 'en') {
  const ar = lang === 'ar';
  return [
    `${job.title}${job.company ? (ar ? ' في ' : ' at ') + job.company : ''}`,
    job.location ? `${ar ? 'الموقع' : 'Location'}: ${job.location}` : '',
    job.url || '',
  ].filter(Boolean).join('\n');
}

/** Daily summary for WhatsApp (share to self or a mentor). */
export function dailySummaryText(list, { lang = 'en', goal = 5, now = new Date() } = {}) {
  const ar = lang === 'ar';
  const today = now.toISOString().slice(0, 10);
  const count = (s) => list.filter((j) => j.status === s).length;
  const appliedToday = list.filter((j) => (j.appliedAt || '').slice(0, 10) === today).length;
  const due = list.filter((j) => j.followUpAt && j.followUpAt.slice(0, 10) <= today && ['applied', 'interview'].includes(j.status));
  const lines = ar
    ? [`ملخص اليوم ${today}`, `التقديم اليوم: ${appliedToday} من ${goal}`, `محفوظة ${count('saved')} · مقدّمة ${count('applied')} · مقابلات ${count('interview')} · عروض ${count('offer')}`]
    : [`Today ${today}`, `Applied today: ${appliedToday} of ${goal}`, `Saved ${count('saved')} · Applied ${count('applied')} · Interviews ${count('interview')} · Offers ${count('offer')}`];
  if (due.length) {
    lines.push(ar ? 'متابعات اليوم:' : 'Follow-ups due:');
    due.slice(0, 5).forEach((j) => lines.push(`• ${j.title || (ar ? 'وظيفة بلا مسمى' : 'Untitled role')}${j.company ? `, ${j.company}` : ''}`));
  }
  return lines.join('\n');
}

/** A short WhatsApp message to a recruiter who posted a job. */
export function recruiterMessage(profile = {}, job = {}, lang = 'en') {
  const ar = lang === 'ar';
  const v = varsFrom(profile, job, '', lang);
  const first = nameFor(profile, lang).split(/\s+/)[0];
  const skills = skillsFor(profile, lang, 3);
  const text = ar
    ? fillTemplate(`السلام عليكم[[، معكم {myName}]]. اطلعت على إعلانكم عن [[وظيفة {role}||الوظيفة]][[ لدى {company}]]، وأرغب في التقديم.${v.degree || skills ? ` ${[v.degree ? `أحمل شهادة ${v.degree}` : '', skills ? `${v.degree ? 'ومن' : 'من'} مهاراتي ${skills}` : ''].filter(Boolean).join('، ')}.` : ''} هل يمكنني إرسال سيرتي الذاتية؟ شكرًا لكم.`, v)
    : fillTemplate(`Hello[[, this is {first}]]. I saw your post about [[the {role} role||the role]][[ at {company}]] and I'd like to apply.${v.degreeA || skills ? ` ${v.degreeA ? `I have ${v.degreeA}` : ''}${v.degreeA && skills ? ' and work with ' : skills ? 'I work with ' : ''}${skills}.` : ''} May I send you my CV? Thank you.`, { ...v, first: first || v.myName || '' });
  return renderGendered(text.replace(/\s+\./g, '.').replace(/\s{2,}/g, ' ').trim(), senderGender(profile));
}
