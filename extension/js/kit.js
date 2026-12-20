// Wazifati – one-click "Apply kit": cover letter + screening answers + follow-up email draft + tracker entry (5-day reminder).
// Pure functions (unit-tested). Nothing is sent or submitted: the user reviews, then sends or submits it.
import { renderTemplate, defaultCoverLetter, senderGender, fieldOf, skillsFor } from './outreach.js';
import { renderGendered } from './gender.js';
import { addJob, updateJob } from './tracker.js';
import { findAnswer } from './answers.js';

export const KIT_FOLLOWUP_DAYS = 5;

// The Arabic questions are worded neutrally (no gendered "you" forms), so they read right before the gender is known.
const Q = {
  en: [
    ['why', 'Why do you want to work for {company}?'],
    ['about', 'Tell us about yourself'],
    ['strengths', 'What are your strengths?'],
    ['salary', 'What is your expected salary?'],
    ['notice', 'When can you start?'],
    ['relocate', 'Are you willing to relocate?'],
  ],
  ar: [
    ['why', 'لماذا العمل لدى {company}؟'],
    ['about', 'نبذة عنك'],
    ['strengths', 'ما نقاط قوتك؟'],
    ['salary', 'ما راتبك المتوقع؟'],
    ['notice', 'متى يمكنك المباشرة؟'],
    ['relocate', 'هل يمكنك الانتقال إلى مدينة أخرى؟'],
  ],
};

const NOTICE_AR = { Immediately: 'فورًا', '2 weeks': 'خلال أسبوعين', '1 month': 'خلال شهر', '2 months': 'خلال شهرين', '3 months': 'خلال ثلاثة أشهر' };
const NOTICE_EN = { Immediately: 'Immediately', '2 weeks': 'In 2 weeks', '1 month': 'In 1 month', '2 months': 'In 2 months', '3 months': 'In 3 months' };

/** Template answer for a common screening question, built only from the profile ('' when the profile has no answer). */
export function templateAnswer(key, profile = {}, job = {}, lang = 'en') {
  return renderGendered(rawAnswer(key, profile, job, lang), senderGender(profile));
}
function rawAnswer(key, profile = {}, job = {}, lang = 'en') {
  const ar = lang === 'ar';
  const company = String(job.company || '').trim();
  const role = String(job.title || '').trim();
  const field = fieldOf(profile, lang);
  const skills = skillsFor(profile, lang);
  const year = Number(profile.graduationYear) || 0;
  const future = year > new Date().getFullYear();
  const exp = String(profile.experience?.[0] || '').trim();
  switch (key) {
    case 'why': {
      if (!field && !skills) return '';
      if (ar) {
        const what = [field ? `تخصصي في ${field}` : '', skills ? `مهاراتي في ${skills}` : ''].filter(Boolean).join(' و');
        return `${role ? `وظيفة ${role}` : 'هذه الوظيفة'}${company ? ` لدى ${company}` : ''} قريبة من ${what}.`;
      }
      const what = [field ? `my studies in ${field}` : '', skills ? `my skills in ${skills}` : ''].filter(Boolean).join(' and ');
      return `The ${role ? `${role} role` : 'role'}${company ? ` at ${company}` : ''} builds on ${what}.`;
    }
    case 'about': {
      const parts = [];
      if (ar) {
        if (profile.name) parts.push(`اسمي ${profile.name}.`);
        if (field || profile.university) parts.push(`${future ? 'أدرس' : 'درستُ'}${field ? ` ${field}` : ''}${profile.university ? ` في ${profile.university}` : ''}${year ? (future ? ` وأتخرج عام ${year}` : ` وتخرجتُ عام ${year}`) : ''}.`);
        if (skills) parts.push(`من مهاراتي ${skills}.`);
        if (exp) parts.push(`من خبراتي: ${exp}.`);
      } else {
        if (profile.name) parts.push(`I'm ${profile.name}.`);
        if (field || profile.university) parts.push(`I ${future ? 'study' : 'studied'}${field ? ` ${field}` : ''}${profile.university ? ` at ${profile.university}` : ''}${year ? (future ? ` and graduate in ${year}` : ` and graduated in ${year}`) : ''}.`);
        if (skills) parts.push(`I work with ${skills}.`);
        if (exp) parts.push(`Experience: ${exp}.`);
      }
      return parts.join(' ').replace(/\.\./g, '.');
    }
    case 'strengths': {
      if (!skills) return '';
      if (ar) return `أبرز مهاراتي ${skills}${exp ? `، واستخدمتها في: ${exp}` : ''}.`;
      return `My main skills are ${skills}${exp ? `, which I used in: ${exp}` : ''}.`;
    }
    case 'salary': return profile.expectedSalary ? (ar ? `${profile.expectedSalary} ريال شهريًا (قابل للتفاوض)` : `${profile.expectedSalary} SAR per month (negotiable)`) : (ar ? 'قابل للتفاوض حسب سلم الرواتب لديكم' : 'Negotiable, in line with your salary scale');
    case 'notice': return profile.noticePeriod ? (ar ? (NOTICE_AR[profile.noticePeriod] || profile.noticePeriod) : (NOTICE_EN[profile.noticePeriod] || profile.noticePeriod)) : '';
    case 'relocate': return profile.relocate === 'yes' ? (ar ? 'نعم، يمكنني الانتقال إلى مدينة أخرى.' : 'Yes, I can relocate.') : profile.relocate === 'no' ? (ar ? 'أفضّل البقاء في مدينتي الحالية.' : 'I prefer to stay in my current city.') : '';
    default: return '';
  }
}

/**
 * Build the kit for one job. answers: the user's answer bank (their own words win over templates).
 * Returns {job, lang, coverLetter, questions:[{key,q,a,source}], email:{subject,body}}
 */
export function buildKit(job = {}, profile = {}, { lang = 'en', answers = [] } = {}) {
  const company = job.company || (lang === 'ar' ? 'هذه الجهة' : 'this company');
  // A question the profile cannot answer honestly (no notice period, no relocation choice…) is left out, unless the
  // user saved their own answer to it.
  const questions = Q[lang === 'ar' ? 'ar' : 'en'].map(([key, q]) => {
    const text = renderGendered(q.replace('{company}', company), senderGender(profile));
    const saved = findAnswer(answers, text, 0.62);
    return saved ? { key, q: text, a: saved.item.a, source: 'saved' } : { key, q: text, a: templateAnswer(key, profile, job, lang), source: 'template' };
  }).filter((x) => x.a);
  const email = renderTemplate('followup', lang, profile, job, job.contactName || '');
  return { job, lang, coverLetter: defaultCoverLetter(profile, lang, job), questions, email };
}

/** Add (or reuse) the tracker entry and set a follow-up reminder KIT_FOLLOWUP_DAYS days from now. */
export function kitTrackerEntry(tracker, job, now = new Date()) {
  const followUpAt = new Date(now.getTime() + KIT_FOLLOWUP_DAYS * 864e5).toISOString();
  const r = addJob(tracker, { ...job, followUpAt }, now);
  if (r.added) return { list: r.list, entry: r.entry, added: true };
  const list = updateJob(tracker, r.entry.id, { followUpAt: r.entry.followUpAt || followUpAt, notifiedAt: '' }, now);
  return { list, entry: list.find((j) => j.id === r.entry.id), added: false };
}

/** Plain-text bundle for copying the whole kit. */
export function kitText(kit) {
  const ar = kit.lang === 'ar';
  return [
    `${kit.job.title || ''}${kit.job.company ? `, ${kit.job.company}` : ''}`,
    '',
    ar ? 'خطاب التقديم' : 'Cover letter', kit.coverLetter, '',
    ar ? 'إجابات الأسئلة' : 'Screening answers',
    ...kit.questions.map((x) => `• ${x.q}\n${x.a}`), '',
    ar ? 'بريد المتابعة' : 'Follow-up email', kit.email.subject, '', kit.email.body,
  ].join('\n');
}
