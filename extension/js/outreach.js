// Wazifati – outreach templates (EN/AR) and share texts. Pure functions; nothing is sent without the user's confirmation.
// Arabic is written for the sender's gender ({g:masculine|feminine} tokens) and addresses the recipient respectfully in the
// plural, so no merged slash forms ever appear.
import { renderGendered, genderFromName } from './gender.js';

export const TEMPLATE_IDS = ['application', 'followup', 'thankyou', 'networking'];

export const TEMPLATES = {
  application: {
    en: {
      subject: 'Application for {role}: {myName}',
      body: `{greeting}

I'm applying for the {role} role at {company}. I studied {degree}, and I work with {skills}, which fits what the role asks for.

My CV is attached. I'd be glad to talk whenever suits you.

Thank you for your time.

{signoff}
{myName}
{myPhone}
{myEmail}`,
    },
    ar: {
      subject: 'التقديم على وظيفة {role} | {myName}',
      body: `{greeting}

يسرني التقدم لوظيفة {role} لدى {company}. درست {degree}، وأعمل بمهارات مثل {skills} تتوافق مع متطلبات الوظيفة.

أرفقت سيرتي الذاتية، {g:وأنا مستعد|وأنا مستعدة} للمقابلة في الوقت الذي يناسبكم.

{g:شاكرًا|شاكرةً} لكم وقتكم.

{signoff}
{myName}
{myPhone}
{myEmail}`,
    },
  },
  followup: {
    en: {
      subject: 'Following up: {role} application',
      body: `{greeting}

I applied for the {role} role at {company} last week and wanted to check on its status.

I'm still very interested and happy to share anything else you need.

{signoff}
{myName}
{myPhone}`,
    },
    ar: {
      subject: 'متابعة طلب وظيفة {role}',
      body: `{greeting}

تقدمت الأسبوع الماضي لوظيفة {role} لدى {company}، وأود الاطمئنان على حالة الطلب.

ما زلت {g:مهتمًا|مهتمةً} بالوظيفة، ويسعدني تزويدكم بأي معلومات تحتاجونها.

{signoff}
{myName}
{myPhone}`,
    },
  },
  thankyou: {
    en: {
      subject: 'Thank you for the {role} interview',
      body: `{greeting}

Thank you for meeting me about the {role} role at {company}. I enjoyed learning about the team, and I'm even more keen to join.

If you need anything else from me, just let me know.

{signoff}
{myName}`,
    },
    ar: {
      subject: 'شكرًا على مقابلة وظيفة {role}',
      body: `{greeting}

أشكركم على وقتكم في مقابلة وظيفة {role} لدى {company}. {g:سعدت|سعدتُ} بالتعرف على الفريق، وزادت رغبتي في الانضمام إليكم.

يسعدني تزويدكم بأي معلومات أخرى.

{signoff}
{myName}`,
    },
  },
  networking: {
    en: {
      subject: '{role} at {company}',
      body: `{greetingShort}

I'm {myName}, based in {myCity}, with a background in {degree}. I follow {company}'s work and I'm looking at roles like {role}.

Could we have a short call, or could you point me to the right person on the team?

Thank you,
{myName}
{myLinkedIn}`,
    },
    ar: {
      subject: 'فرص {role} في {company}',
      body: `{greetingShort}

أنا {myName} من {myCity}، {g:متخصص|متخصصة} في {degree}. أتابع أعمال {company}، وأبحث عن فرص مثل وظيفة {role}.

هل يمكن أن نتحدث دقائق قليلة، أو ترشدوني إلى الشخص المناسب في الفريق؟

{g:شاكرًا|شاكرةً} لكم،
{myName}
{myLinkedIn}`,
    },
  },
};

/** Replace {var} placeholders; unknown/empty vars become a sensible blank. */
export function fillTemplate(str, vars = {}) {
  return String(str || '').replace(/\{(\w+)\}/g, (m, k) => {
    const v = vars[k];
    return v === undefined || v === null ? '' : String(v);
  }).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The sender's grammatical gender: 'm' | 'f' | '' (from profile.gender or the auto-detected genderAuto). */
export function senderGender(profile = {}) {
  if (profile.gender === 'female') return 'f';
  if (profile.gender === 'male') return 'm';
  return profile.genderAuto || '';
}

function greeting(recipient, lang) {
  const name = String(recipient || '').trim();
  if (lang !== 'ar') return name ? `Dear ${name},` : 'Dear Hiring Team,';
  if (!name) return 'السلام عليكم ورحمة الله وبركاته،';
  const g = genderFromName(name).gender;
  if (g === 'f') return `الأستاذة ${name} المحترمة،\nالسلام عليكم ورحمة الله وبركاته،`;
  if (g === 'm') return `الأستاذ ${name} المحترم،\nالسلام عليكم ورحمة الله وبركاته،`;
  return `السلام عليكم ورحمة الله وبركاته،`;
}

export function varsFrom(profile = {}, job = {}, recipient = '', lang = 'en') {
  const ar = lang === 'ar';
  const name = String(recipient || '').trim();
  return {
    greeting: greeting(name, lang),
    greetingShort: ar ? (name ? `مرحبًا ${name}،` : 'مرحبًا،') : (name ? `Hi ${name},` : 'Hello,'),
    signoff: ar ? 'مع التحية،' : 'Kind regards,',
    company: job.company || (ar ? 'شركتكم' : 'your company'),
    role: job.title || job.role || (ar ? 'المتاحة' : 'open'),
    myName: profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' '),
    myPhone: profile.phone || '',
    myEmail: profile.email || '',
    myCity: profile.city || (ar ? 'السعودية' : 'Saudi Arabia'),
    myLinkedIn: profile.links?.linkedin || '',
    degree: profile.degree ? profile.degree.split(/[,،]/)[0].trim() : (ar ? 'مجال الوظيفة' : 'this field'),
    skills: (profile.skills || []).filter((s) => !/[:：]/.test(s)).slice(0, 4).join(ar ? '، ' : ', ') || (ar ? 'مجال الوظيفة' : 'this field'),
  };
}

export function renderTemplate(id, lang, profile, job, recipient, overrides) {
  const t = (overrides && overrides[id] && overrides[id][lang]) || TEMPLATES[id]?.[lang] || TEMPLATES.application.en;
  const vars = varsFrom(profile, job, recipient, lang);
  const g = senderGender(profile);
  return { subject: renderGendered(fillTemplate(t.subject, vars), g), body: renderGendered(fillTemplate(t.body, vars), g) };
}

/** Default (non-AI) cover letter used by autofill when the profile has none. */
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
    due.slice(0, 5).forEach((j) => lines.push(`• ${j.title}${j.company ? `, ${j.company}` : ''}`));
  }
  return lines.join('\n');
}

/** A short WhatsApp message to a recruiter who posted a job. */
export function recruiterMessage(profile = {}, job = {}, lang = 'en') {
  const ar = lang === 'ar';
  const g = senderGender(profile);
  const first = (profile.name || '').split(/\s+/)[0];
  const text = ar
    ? `السلام عليكم، معكم ${profile.name || ''}. رأيت إعلانكم عن وظيفة ${job.title || ''}${job.company ? ` لدى ${job.company}` : ''}، {g:وأنا مهتم|وأنا مهتمة} بالتقديم. ${profile.degree ? `درست ${String(profile.degree).split(/[,،]/)[0]}` : ''}${(profile.skills || []).length ? `، ومن مهاراتي ${(profile.skills || []).slice(0, 3).join('، ')}` : ''}. هل يمكنني إرسال سيرتي الذاتية؟ {g:شاكرًا|شاكرةً} لكم.`
    : `Hello, this is ${first || profile.name || ''}. I saw your post about the ${job.title || ''} role${job.company ? ` at ${job.company}` : ''} and I'd like to apply. ${profile.degree ? `I studied ${String(profile.degree).split(/[,،]/)[0]}` : ''}${(profile.skills || []).length ? ` and work with ${(profile.skills || []).slice(0, 3).join(', ')}` : ''}. May I send you my CV? Thank you.`;
  return renderGendered(text.replace(/\s+\./g, '.').replace(/\s{2,}/g, ' ').trim(), g);
}
