// Wazifati – one-click "Apply kit": cover letter + screening answers + follow-up email draft + tracker entry (5-day reminder).
// Pure functions (unit-tested). Nothing is sent or submitted: the user reviews, then clicks Submit / Send themselves.
import { renderTemplate, defaultCoverLetter, senderGender } from './outreach.js';
import { renderGendered } from './gender.js';
import { addJob, updateJob } from './tracker.js';
import { findAnswer } from './answers.js';

export const KIT_FOLLOWUP_DAYS = 5;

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
    ['why', 'لماذا {g:ترغب|ترغبين} في العمل لدى {company}؟'],
    ['about', '{g:عرّفنا|عرّفينا} بنفسك'],
    ['strengths', 'ما نقاط قوتك؟'],
    ['salary', 'ما راتبك المتوقع؟'],
    ['notice', 'متى {g:يمكنك|يمكنكِ} المباشرة؟'],
    ['relocate', 'هل {g:أنت مستعد|أنتِ مستعدة} للانتقال إلى مدينة أخرى؟'],
  ],
};

const NOTICE_AR = { Immediately: 'فورًا', '2 weeks': 'خلال أسبوعين', '1 month': 'خلال شهر', '2 months': 'خلال شهرين', '3 months': 'خلال ثلاثة أشهر' };

function list(arr, ar, n = 4) { return (arr || []).slice(0, n).join(ar ? '، ' : ', '); }

/** Template answer for a common screening question (honest, built only from the profile). */
export function templateAnswer(key, profile = {}, job = {}, lang = 'en') {
  return renderGendered(rawAnswer(key, profile, job, lang), senderGender(profile));
}
function rawAnswer(key, profile = {}, job = {}, lang = 'en') {
  const ar = lang === 'ar';
  const company = job.company || (ar ? 'شركتكم' : 'your company');
  const role = job.title || (ar ? 'هذه الوظيفة' : 'this role');
  const degree = profile.degree ? String(profile.degree).split(/[,،]/)[0].trim() : '';
  const skills = list(profile.skills, ar);
  switch (key) {
    case 'why': return ar
      ? `أرغب في العمل لدى ${company} لأن وظيفة ${role} تتوافق مع ${degree ? `تخصصي في ${degree}` : 'تخصصي'}${skills ? ` ومهاراتي في ${skills}` : ''}، وأتطلع إلى التعلم والإسهام في نجاح الفريق.`
      : `I want to work at ${company} because the ${role} role matches ${degree ? `my background in ${degree}` : 'my background'}${skills ? ` and my skills in ${skills}` : ''}. I am eager to learn and contribute to the team.`;
    case 'about': return ar
      ? `${profile.name ? `اسمي ${profile.name}، ` : ''}${degree ? `{g:خريج|خريجة} ${degree}` : '{g:خريج حديث|خريجة حديثة}'}${profile.university ? ` من ${profile.university}` : ''}${profile.graduationYear ? ` (${profile.graduationYear})` : ''}.${skills ? ` أمتلك مهارات في ${skills}.` : ''}${profile.experience?.[0] ? ` من خبراتي: ${profile.experience[0]}.` : ''}`
      : `${profile.name ? `I am ${profile.name}, ` : ''}${degree ? `a ${degree} graduate` : 'a recent graduate'}${profile.university ? ` from ${profile.university}` : ''}${profile.graduationYear ? ` (${profile.graduationYear})` : ''}.${skills ? ` My skills include ${skills}.` : ''}${profile.experience?.[0] ? ` Experience: ${profile.experience[0]}.` : ''}`;
    case 'strengths': return ar
      ? `${skills ? `إتقان ${skills}، ` : ''}سرعة التعلم، والالتزام، والعمل ضمن فريق.`
      : `${skills ? `Strong ${skills}; ` : ''}fast learner, reliable, and a good team player.`;
    case 'salary': return profile.expectedSalary ? (ar ? `${profile.expectedSalary} ريال شهريًا (قابل للتفاوض)` : `${profile.expectedSalary} SAR per month (negotiable)`) : (ar ? 'قابل للتفاوض حسب سلم الرواتب لديكم' : 'Negotiable, in line with your salary scale');
    case 'notice': return profile.noticePeriod ? (ar ? (NOTICE_AR[profile.noticePeriod] || profile.noticePeriod) : profile.noticePeriod) : (ar ? 'فورًا' : 'Immediately');
    case 'relocate': return profile.relocate === 'no' ? (ar ? 'أفضّل العمل في مدينتي الحالية' : 'I prefer to stay in my current city') : (ar ? 'نعم، {g:مستعد|مستعدة} للانتقال' : 'Yes, I am willing to relocate');
    default: return '';
  }
}

/**
 * Build the kit for one job. answers: the user's answer bank (their own words win over templates).
 * Returns {job, lang, coverLetter, questions:[{key,q,a,source}], email:{subject,body}}
 */
export function buildKit(job = {}, profile = {}, { lang = 'en', answers = [] } = {}) {
  const company = job.company || (lang === 'ar' ? 'شركتكم' : 'your company');
  const questions = Q[lang === 'ar' ? 'ar' : 'en'].map(([key, q]) => {
    const text = renderGendered(q.replace('{company}', company), senderGender(profile));
    const saved = findAnswer(answers, text, 0.62);
    return saved ? { key, q: text, a: saved.item.a, source: 'saved' } : { key, q: text, a: templateAnswer(key, profile, job, lang), source: 'template' };
  });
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
