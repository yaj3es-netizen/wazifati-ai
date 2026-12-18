// Wazifati AI – outreach templates (EN/AR) and share texts. Pure functions; nothing is ever sent automatically.

export const TEMPLATE_IDS = ['application', 'followup', 'thankyou', 'networking'];

export const TEMPLATES = {
  application: {
    en: {
      subject: 'Application for {role} – {myName}',
      body: `Dear {name},

I hope you are well. I am writing to apply for the {role} position at {company}. I recently graduated in {degree}, and my skills in {skills} match what the role needs.

I would welcome the chance to discuss how I can contribute to {company}. My CV is attached, and I am available for an interview at your convenience.

Thank you for your time and consideration.

Kind regards,
{myName}
{myPhone}
{myEmail}`,
    },
    ar: {
      subject: 'طلب التقديم على وظيفة {role} – {myName}',
      body: `السلام عليكم ورحمة الله وبركاته
الأستاذ/ة {name} المحترم/ة،

يسعدني التقدم لشغل وظيفة {role} لدى {company}. تخرجت حديثًا في تخصص {degree}، وأمتلك مهارات في {skills} تتوافق مع متطلبات الوظيفة.

أتطلع إلى فرصة لمناقشة كيف يمكنني الإسهام في نجاح {company}. أرفقت سيرتي الذاتية، وأنا مستعد/ة للمقابلة في الوقت الذي يناسبكم.

شاكرًا لكم وقتكم واهتمامكم.

مع خالص التحية،
{myName}
{myPhone}
{myEmail}`,
    },
  },
  followup: {
    en: {
      subject: 'Following up on my application – {role}',
      body: `Dear {name},

I hope you are doing well. I applied for the {role} position at {company} about a week ago and wanted to follow up on my application.

I remain very interested in the role and would be glad to provide any further information you need.

Thank you, and I look forward to hearing from you.

Best regards,
{myName}
{myPhone}`,
    },
    ar: {
      subject: 'متابعة طلب التقديم – {role}',
      body: `السلام عليكم ورحمة الله وبركاته
الأستاذ/ة {name} المحترم/ة،

أرجو أن تكونوا بخير. تقدمت قبل نحو أسبوع لوظيفة {role} لدى {company}، وأود متابعة حالة طلبي.

ما زلت مهتمًا/ة جدًا بالوظيفة، ويسعدني تزويدكم بأي معلومات إضافية.

شكرًا لكم، وأتطلع إلى ردكم.

مع التحية،
{myName}
{myPhone}`,
    },
  },
  thankyou: {
    en: {
      subject: 'Thank you – {role} interview',
      body: `Dear {name},

Thank you for taking the time to meet with me about the {role} position at {company}. I enjoyed learning more about the team, and the conversation strengthened my interest in joining you.

Please let me know if you need anything else from me.

Kind regards,
{myName}`,
    },
    ar: {
      subject: 'شكرًا لكم – مقابلة وظيفة {role}',
      body: `الأستاذ/ة {name} المحترم/ة،

أشكركم على وقتكم في مقابلة وظيفة {role} لدى {company}. سعدت بالتعرف أكثر على الفريق، وزاد الحديث من رغبتي في الانضمام إليكم.

يسعدني تزويدكم بأي معلومات أخرى تحتاجونها.

مع خالص التحية،
{myName}`,
    },
  },
  networking: {
    en: {
      subject: 'Exploring {role} opportunities at {company}',
      body: `Hi {name},

I am {myName}, a recent {degree} graduate based in {myCity}. I admire the work {company} is doing and I am exploring opportunities such as {role}.

Would you be open to a short 15-minute chat, or could you point me to the right person on the team? Any advice would mean a lot.

Thank you,
{myName}
{myLinkedIn}`,
    },
    ar: {
      subject: 'استفسار عن فرص {role} في {company}',
      body: `مرحبًا {name}،

أنا {myName}، خريج/ة حديث/ة في تخصص {degree} من {myCity}. أتابع بإعجاب أعمال {company}، وأبحث عن فرص مثل وظيفة {role}.

هل يمكن أن نتحدث لمدة ١٥ دقيقة، أو ترشدني إلى الشخص المناسب في الفريق؟ أي نصيحة منك ستكون مفيدة جدًا.

شكرًا لك،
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

export function varsFrom(profile = {}, job = {}, recipient = '', lang = 'en') {
  const ar = lang === 'ar';
  return {
    name: recipient || (ar ? 'مسؤول التوظيف' : 'Hiring Manager'),
    company: job.company || (ar ? 'شركتكم' : 'your company'),
    role: job.title || job.role || (ar ? 'الوظيفة المتاحة' : 'the open position'),
    myName: profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' '),
    myPhone: profile.phone || '',
    myEmail: profile.email || '',
    myCity: profile.city || (ar ? 'المملكة العربية السعودية' : 'Saudi Arabia'),
    myLinkedIn: profile.links?.linkedin || '',
    degree: profile.degree ? profile.degree.split(/[,،]/)[0].trim() : (ar ? 'تخصصي' : 'my field'),
    skills: (profile.skills || []).slice(0, 4).join(ar ? '، ' : ', ') || (ar ? 'مجالي' : 'my field'),
  };
}

export function renderTemplate(id, lang, profile, job, recipient, overrides) {
  const t = (overrides && overrides[id] && overrides[id][lang]) || TEMPLATES[id]?.[lang] || TEMPLATES.application.en;
  const vars = varsFrom(profile, job, recipient, lang);
  return { subject: fillTemplate(t.subject, vars), body: fillTemplate(t.body, vars) };
}

/** Default (non-AI) cover letter used by autofill when the profile has none. */
export function defaultCoverLetter(profile, lang = 'en', job = {}) {
  return renderTemplate('application', lang, profile, job, '').body;
}

export function jobShareText(job, lang = 'en') {
  const ar = lang === 'ar';
  return [
    ar ? '📌 فرصة وظيفية عبر وظيفتي AI' : '📌 Job opportunity (via Wazifati AI)',
    `${job.title}${job.company ? (ar ? ' – ' : ' at ') + job.company : ''}`,
    job.location ? `📍 ${job.location}` : '',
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
    ? [`📊 ملخص وظيفتي AI اليوم (${today})`, `✅ قدّمت اليوم: ${appliedToday}/${goal}`, `🗂️ محفوظة: ${count('saved')} · مُقدَّم: ${count('applied')} · مقابلات: ${count('interview')} · عروض: ${count('offer')}`]
    : [`📊 Wazifati AI daily summary (${today})`, `✅ Applied today: ${appliedToday}/${goal}`, `🗂️ Saved: ${count('saved')} · Applied: ${count('applied')} · Interviews: ${count('interview')} · Offers: ${count('offer')}`];
  if (due.length) {
    lines.push(ar ? '⏰ متابعات مستحقة:' : '⏰ Follow-ups due:');
    due.slice(0, 5).forEach((j) => lines.push(`• ${j.title} – ${j.company || ''}`));
  }
  return lines.join('\n');
}
