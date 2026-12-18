// Wazifati AI – UI strings (English / Arabic) and DOM localisation helpers.

export const STRINGS = {
  en: {
    appName: 'Wazifati AI', tagline: 'One CV, one location, one click',
    tabProfile: 'Profile', tabKeywords: 'Keywords', tabJobs: 'Jobs', tabTracker: 'Tracker', tabOutreach: 'Outreach', tabSettings: 'Settings',
    fillBtn: 'Fill form on this page', fillHint: 'Fills the application; you review and press Submit.',
    langToggle: 'العربية', themeToggle: 'Toggle theme', help: 'Help',
    obPrivacy: 'Your data stays in this browser. No account, no tracking, no servers.',
    // profile
    cvTitle: 'Your CV', cvDrop: 'Drop your CV here or click to choose (PDF, DOCX or TXT)', cvParsing: 'Reading your CV on this device…',
    cvParsed: 'CV read: {n} fields found. Check the details below and correct anything that is wrong.', cvError: 'Could not read this file: {e}',
    profileTitle: 'Profile details', completeness: 'Profile {n}% complete', saved: 'Saved', save: 'Save',
    fName: 'Full name', fFirst: 'First name', fLast: 'Last name', fEmail: 'Email', fPhone: 'Mobile', fCity: 'City', fCountry: 'Country',
    fNationality: 'Nationality', fIdType: 'ID / Iqama type', fNotice: 'Notice period', fSalary: 'Expected salary (SAR / month)', fRelocate: 'Willing to relocate',
    fGender: 'Gender (optional)', fUniversity: 'University', fDegree: 'Degree / major', fGradYear: 'Graduation year', fGpa: 'GPA', fLinkedin: 'LinkedIn', fGithub: 'GitHub',
    fPortfolio: 'Portfolio / website', fSkills: 'Skills (comma separated)', fExperience: 'Experience and internships (one per line)', fEducation: 'Education (one per line)',
    fSummary: 'Summary', fCover: 'Default cover letter (used by autofill)', fCoverGen: 'Generate from template', gcc: 'Gulf application details', links: 'Links', education: 'Education', more: 'Skills and experience',
    optNone: '—', optYes: 'Yes', optNo: 'No', optMale: 'Male', optFemale: 'Female', optPreferNot: 'Prefer not to say',
    idSaudi: 'Saudi National ID', idIqamaT: 'Iqama (transferable)', idIqamaNT: 'Iqama (not transferable)', idGcc: 'GCC National ID', idVisa: 'Visit visa / Passport', idOther: 'Other',
    nImmediate: 'Immediately', n2w: '2 weeks', n1m: '1 month', n2m: '2 months', n3m: '3 months',
    // keywords
    kwTitle: 'Search keywords', kwSuggest: 'Suggest from my CV', kwAi: 'Broaden with AI', kwAdd: 'Add', kwPlaceholder: 'Add a job title, e.g. محاسب or Data Analyst',
    kwEmpty: 'No keywords yet. Upload your CV or add a job title.', kwSuggested: '{n} keywords added from your CV.', kwSynonyms: 'Related titles (tap to add):',
    kwOnHint: 'Tap a keyword to switch it on or off. Only active keywords are used in searches.', locTitle: 'Locations', locCustom: 'Add another city', kwAiNeed: 'Turn on AI in Settings first.',
    kwAiAdded: '{n} AI keywords added.', srcCv: 'CV', srcDictionary: 'dictionary', srcGraduate: 'graduate', srcAi: 'AI', srcManual: 'you', remove: 'Remove',
    // jobs
    jobsSearchTitle: 'Search job boards', jobsSearchHint: 'Opens the board in a new tab with your keyword and location. Wazifati does not read or automate these sites.',
    keyword: 'Keyword', location: 'Location', jadaratCopied: 'Keyword copied. Paste it into the Jadarat job title filter.',
    liveTitle: 'Live jobs from company career pages', liveHint: 'Public job feeds from {n} companies (Greenhouse, Lever, SmartRecruiters). Filtered by your active keywords and locations.',
    fetchJobs: 'Find matching jobs', fetching: 'Checking {done}/{total} company boards…', results: '{n} matching jobs', noResults: 'No matches. Try more keywords, add “Remote”, or remove a location.',
    hideSenior: 'Hide senior roles', filterPh: 'Filter results…', open: 'Open', saveTracker: 'Save', savedTracker: 'Saved ✓', shareWa: 'WhatsApp', match: 'match',
    boardsTitle: 'Company boards', boardsHint: 'Add a company that uses Greenhouse, Lever or SmartRecruiters: paste its board URL or type provider:token (e.g. greenhouse:stripe).',
    boardAdd: 'Add board', boardAdded: 'Board added ({n} jobs).', boardBad: 'Board not found or not public.', boardRemove: 'Remove', boardsReset: 'Reset to starter list', lastUpdated: 'Updated {t}',
    fetchErrors: '{n} boards could not be reached.',
    // tracker
    trTitle: 'Applications', trGoal: 'Applied today: {n} of {g}', trAddTitle: 'Add a job', trJobTitle: 'Job title', trCompany: 'Company', trUrl: 'Job link',
    trAddCurrent: 'Use current tab', trAdd: 'Add', trDuplicate: 'Already in your tracker.', trAdded: 'Added to tracker.', trEmpty: 'Nothing here yet. Save jobs from the Jobs tab or add one above.',
    stSaved: 'Saved', stApplied: 'Applied', stInterview: 'Interview', stOffer: 'Offer', stRejected: 'Rejected', all: 'All',
    trNotes: 'Notes', trFollow: 'Follow-up', trRemind: 'Remind me', trReminderSet: 'Reminder set for {d}.', trDelete: 'Delete', trConfirmDelete: 'Delete this job from your tracker?',
    trEmail: 'Email', trSavedOn: 'Saved {d}', trAppliedOn: 'Applied {d}', exportJson: 'Export JSON', exportCsv: 'Export CSV', importFile: 'Import JSON/CSV', imported: 'Imported: {a} new · {s} already tracked (skipped).',
    // outreach
    orTitle: 'Outreach', orJob: 'Job', orManual: '— Type company and role —', orCompany: 'Company', orRole: 'Role', orRecipient: 'Recipient name', orEmail: 'Recipient email',
    orTemplate: 'Template', tplApplication: 'Application email', tplFollowup: 'Follow-up after 7 days', tplThankyou: 'Thank-you after interview', tplNetworking: 'Networking message',
    orLang: 'Language', orSubject: 'Subject', orBody: 'Message', orGmail: 'Open in Gmail', orMailto: 'Open email app', orCopy: 'Copy', orCopied: 'Copied.', orWa: 'Share on WhatsApp',
    orAiCover: 'Write cover letter with AI', orAiWorking: 'Writing…', orSendNote: 'Wazifati only opens a draft. You check it and press Send yourself.',
    orSummaryTitle: 'Daily summary', orSummaryHint: 'Send today’s progress to yourself or a mentor on WhatsApp.', orMyWa: 'WhatsApp number (optional, e.g. 9665XXXXXXXX)', orSummaryBtn: 'Share daily summary', orUseAsCover: 'Use as default cover letter', orCoverSaved: 'Saved as your default cover letter.',
    // settings
    stTitle: 'Settings', stLanguage: 'Language', stTheme: 'Theme', thSystem: 'System', thLight: 'Light', thDark: 'Dark', stGoal: 'Daily application goal', stReminder: 'Follow-up reminder after (days)',
    stAutofill: 'Autofill', stOverwrite: 'Overwrite fields that already have a value', stAts: 'Allow one-click fill on Greenhouse, Lever, Workday and SmartRecruiters', stAtsBtn: 'Allow', stAtsOk: 'Allowed ✓',
    stShortcut: 'Keyboard shortcut: Alt+Shift+F (change it at chrome://extensions/shortcuts)',
    stAiFail: 'Connection failed: {e}',
    stData: 'Your data', stExportAll: 'Download backup (JSON)', stImportAll: 'Restore backup', stDeleteAll: 'Delete all my data', stConfirmDelete: 'Delete your profile, keywords, tracker and settings? This cannot be undone.', stDeleted: 'All data deleted.', stRestored: 'Backup restored.',
    stPrivacy: 'Privacy', stPrivacyText: 'Wazifati keeps everything in chrome.storage on this device. It has no servers, no analytics and no ads. Job feeds are fetched from public company APIs. Email and WhatsApp only open a draft for you to send. Autofill runs only when you ask, and never submits.',
    stHelp: 'Help & FAQ', stPrivacyPolicy: 'Privacy policy', version: 'Version {v}',
    // fill
    fillDone: '{n} fields filled. Please review and submit.', fillNone: 'No fillable fields found on this page.', fillBlocked: 'Wazifati does not autofill on job boards such as LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf or Jadarat. Apply on the site yourself.',
    fillNoAccess: 'Wazifati needs permission for this site first.', fillGrant: 'Allow on this site', fillNoTab: 'Open the application page in the current tab first.', fillNoProfile: 'Add your profile first (Profile tab).',
    toastFilled: '{n} fields filled. Please review and submit.', notifTitle: 'Follow-up reminder', notifBody: 'Time to follow up: {role} at {company}.',
    errGeneric: 'Something went wrong: {e}', offline: 'You seem to be offline.',
  },
  ar: {
    appName: 'وظيفتي', tagline: 'سيرة واحدة، مدينة واحدة، ضغطة واحدة',
    tabProfile: 'الملف', tabKeywords: 'الكلمات', tabJobs: 'الوظائف', tabTracker: 'المتابعة', tabOutreach: 'التواصل', tabSettings: 'الإعدادات',
    fillBtn: 'املأ نموذج هذه الصفحة', fillHint: 'يملأ نموذج التقديم، وأنت تراجعه وتضغط إرسال.',
    langToggle: 'English', themeToggle: 'تبديل المظهر', help: 'مساعدة',
    obPrivacy: 'بياناتك تبقى في هذا المتصفح. بلا حساب ولا تتبّع ولا خوادم.',
    cvTitle: 'سيرتك الذاتية', cvDrop: 'اسحب سيرتك الذاتية هنا أو انقر للاختيار (PDF أو DOCX أو TXT)', cvParsing: 'جارٍ قراءة سيرتك الذاتية على جهازك…',
    cvParsed: 'تمت القراءة: وجدنا {n} حقلًا. راجع البيانات بالأسفل وصحّح ما يلزم.', cvError: 'تعذّرت قراءة الملف: {e}',
    profileTitle: 'بيانات الملف', completeness: 'اكتمال الملف {n}٪', saved: 'تم الحفظ', save: 'حفظ',
    fName: 'الاسم الكامل', fFirst: 'الاسم الأول', fLast: 'اسم العائلة', fEmail: 'البريد الإلكتروني', fPhone: 'الجوال', fCity: 'المدينة', fCountry: 'الدولة',
    fNationality: 'الجنسية', fIdType: 'نوع الهوية / الإقامة', fNotice: 'فترة الإشعار', fSalary: 'الراتب المتوقع (ريال شهريًا)', fRelocate: 'مستعد للانتقال',
    fGender: 'الجنس (اختياري)', fUniversity: 'الجامعة', fDegree: 'الدرجة / التخصص', fGradYear: 'سنة التخرج', fGpa: 'المعدل', fLinkedin: 'لينكدإن', fGithub: 'جيت هب',
    fPortfolio: 'معرض الأعمال / الموقع', fSkills: 'المهارات (افصل بينها بفاصلة)', fExperience: 'الخبرات والتدريب (سطر لكل خبرة)', fEducation: 'التعليم (سطر لكل مؤهل)',
    fSummary: 'نبذة', fCover: 'خطاب التقديم الافتراضي (يُستخدم في التعبئة)', fCoverGen: 'إنشاء من القالب', gcc: 'بيانات التقديم الخليجية', links: 'الروابط', education: 'التعليم', more: 'المهارات والخبرات',
    optNone: '—', optYes: 'نعم', optNo: 'لا', optMale: 'ذكر', optFemale: 'أنثى', optPreferNot: 'أفضّل عدم الذكر',
    idSaudi: 'هوية وطنية سعودية', idIqamaT: 'إقامة (قابلة للنقل)', idIqamaNT: 'إقامة (غير قابلة للنقل)', idGcc: 'هوية خليجية', idVisa: 'تأشيرة زيارة / جواز سفر', idOther: 'أخرى',
    nImmediate: 'فورًا', n2w: 'أسبوعان', n1m: 'شهر', n2m: 'شهران', n3m: '٣ أشهر',
    kwTitle: 'كلمات البحث', kwSuggest: 'اقترح من سيرتي', kwAi: 'وسّع بالذكاء الاصطناعي', kwAdd: 'إضافة', kwPlaceholder: 'أضف مسمى وظيفيًا، مثل: محاسب أو Data Analyst',
    kwEmpty: 'لا توجد كلمات بعد. ارفع سيرتك أو أضف مسمى وظيفيًا.', kwSuggested: 'أضيفت {n} كلمة من سيرتك.', kwSynonyms: 'مسميات مرتبطة (انقر للإضافة):',
    kwOnHint: 'انقر على الكلمة لتفعيلها أو إيقافها. تُستخدم الكلمات المفعّلة فقط في البحث.', locTitle: 'المواقع', locCustom: 'أضف مدينة أخرى', kwAiNeed: 'فعّل الذكاء الاصطناعي من الإعدادات أولًا.',
    kwAiAdded: 'أضيفت {n} كلمة بالذكاء الاصطناعي.', srcCv: 'السيرة', srcDictionary: 'القاموس', srcGraduate: 'خريج', srcAi: 'ذكاء', srcManual: 'أنت', remove: 'حذف',
    jobsSearchTitle: 'ابحث في مواقع التوظيف', jobsSearchHint: 'يفتح الموقع في تبويب جديد بكلمتك وموقعك. وظيفتي لا تقرأ هذه المواقع ولا تؤتمتها.',
    keyword: 'الكلمة', location: 'الموقع', jadaratCopied: 'نُسخت الكلمة. الصقها في خانة المسمى الوظيفي في جدارات.',
    liveTitle: 'وظائف مباشرة من صفحات الشركات', liveHint: 'مصادر وظائف عامة من {n} شركة (Greenhouse وLever وSmartRecruiters)، مفلترة بكلماتك ومواقعك المفعّلة.',
    fetchJobs: 'ابحث عن وظائف مناسبة', fetching: 'جارٍ فحص {done} من {total} صفحة شركة…', results: '{n} وظيفة مناسبة', noResults: 'لا توجد نتائج. جرّب كلمات أكثر، أو أضف «عن بعد»، أو احذف أحد المواقع.',
    hideSenior: 'إخفاء الوظائف القيادية', filterPh: 'فلترة النتائج…', open: 'فتح', saveTracker: 'حفظ', savedTracker: 'محفوظة ✓', shareWa: 'واتساب', match: 'تطابق',
    boardsTitle: 'صفحات الشركات', boardsHint: 'أضف شركة تستخدم Greenhouse أو Lever أو SmartRecruiters: الصق رابط صفحة الوظائف أو اكتب provider:token (مثل greenhouse:stripe).',
    boardAdd: 'إضافة', boardAdded: 'أضيفت الصفحة ({n} وظيفة).', boardBad: 'الصفحة غير موجودة أو غير عامة.', boardRemove: 'حذف', boardsReset: 'استعادة القائمة الأساسية', lastUpdated: 'آخر تحديث {t}',
    fetchErrors: 'تعذّر الوصول إلى {n} صفحة.',
    trTitle: 'طلباتي', trGoal: 'قدّمت اليوم: {n} من {g}', trAddTitle: 'أضف وظيفة', trJobTitle: 'المسمى الوظيفي', trCompany: 'الشركة', trUrl: 'رابط الوظيفة',
    trAddCurrent: 'استخدم التبويب الحالي', trAdd: 'إضافة', trDuplicate: 'هذه الوظيفة موجودة في قائمتك.', trAdded: 'أضيفت إلى المتابعة.', trEmpty: 'لا شيء هنا بعد. احفظ وظائف من تبويب الوظائف أو أضف واحدة بالأعلى.',
    stSaved: 'محفوظة', stApplied: 'تم التقديم', stInterview: 'مقابلة', stOffer: 'عرض', stRejected: 'مرفوضة', all: 'الكل',
    trNotes: 'ملاحظات', trFollow: 'المتابعة', trRemind: 'ذكّرني', trReminderSet: 'تم ضبط التذكير في {d}.', trDelete: 'حذف', trConfirmDelete: 'حذف هذه الوظيفة من المتابعة؟',
    trEmail: 'بريد', trSavedOn: 'حُفظت {d}', trAppliedOn: 'قُدّمت {d}', exportJson: 'تصدير JSON', exportCsv: 'تصدير CSV', importFile: 'استيراد JSON/CSV', imported: 'تم استيراد {a} وظيفة (تُجوهل {s} مكرر).',
    orTitle: 'التواصل', orJob: 'الوظيفة', orManual: '— اكتب الشركة والوظيفة —', orCompany: 'الشركة', orRole: 'الوظيفة', orRecipient: 'اسم المستلم', orEmail: 'بريد المستلم',
    orTemplate: 'القالب', tplApplication: 'رسالة تقديم', tplFollowup: 'متابعة بعد ٧ أيام', tplThankyou: 'شكر بعد المقابلة', tplNetworking: 'رسالة تواصل مهني',
    orLang: 'اللغة', orSubject: 'الموضوع', orBody: 'الرسالة', orGmail: 'افتح في Gmail', orMailto: 'افتح تطبيق البريد', orCopy: 'نسخ', orCopied: 'تم النسخ.', orWa: 'مشاركة عبر واتساب',
    orAiCover: 'اكتب خطاب تقديم بالذكاء الاصطناعي', orAiWorking: 'جارٍ الكتابة…', orSendNote: 'وظيفتي تفتح مسودة فقط، وأنت تراجعها وتضغط إرسال بنفسك.',
    orSummaryTitle: 'الملخص اليومي', orSummaryHint: 'أرسل تقدّم اليوم لنفسك أو لمرشدك عبر واتساب.', orMyWa: 'رقم واتساب (اختياري، مثل 9665XXXXXXXX)', orSummaryBtn: 'مشاركة الملخص اليومي', orUseAsCover: 'استخدمه كخطاب افتراضي', orCoverSaved: 'تم حفظه كخطاب التقديم الافتراضي.',
    stTitle: 'الإعدادات', stLanguage: 'اللغة', stTheme: 'المظهر', thSystem: 'حسب النظام', thLight: 'فاتح', thDark: 'داكن', stGoal: 'هدف التقديم اليومي', stReminder: 'تذكير المتابعة بعد (أيام)',
    stAutofill: 'التعبئة التلقائية', stOverwrite: 'استبدال الحقول التي تحتوي على قيمة', stAts: 'السماح بالتعبئة بنقرة على Greenhouse وLever وWorkday وSmartRecruiters', stAtsBtn: 'سماح', stAtsOk: 'مسموح ✓',
    stShortcut: 'اختصار لوحة المفاتيح: Alt+Shift+F (يمكن تغييره من chrome://extensions/shortcuts)',
    stAiFail: 'فشل الاتصال: {e}',
    stData: 'بياناتك', stExportAll: 'تنزيل نسخة احتياطية (JSON)', stImportAll: 'استعادة نسخة احتياطية', stDeleteAll: 'حذف جميع بياناتي', stConfirmDelete: 'حذف ملفك وكلماتك وطلباتك وإعداداتك؟ لا يمكن التراجع.', stDeleted: 'تم حذف جميع البيانات.', stRestored: 'تمت استعادة النسخة الاحتياطية.',
    stPrivacy: 'الخصوصية', stPrivacyText: 'تحفظ وظيفتي كل شيء في chrome.storage على جهازك. لا خوادم ولا تحليلات ولا إعلانات. تُجلب الوظائف من واجهات عامة للشركات. البريد وواتساب يفتحان مسودة فقط لترسلها بنفسك. التعبئة تعمل عند طلبك فقط ولا ترسل الطلب أبدًا.',
    stHelp: 'المساعدة والأسئلة الشائعة', stPrivacyPolicy: 'سياسة الخصوصية', version: 'الإصدار {v}',
    fillDone: 'تمت تعبئة {n} حقول. راجعها ثم أرسل الطلب.', fillNone: 'لم نجد حقولًا قابلة للتعبئة في هذه الصفحة.', fillBlocked: 'وظيفتي لا تعبّئ تلقائيًا في مواقع التوظيف مثل LinkedIn وIndeed وبيت.كوم وGulfTalent وNaukrigulf وجدارات. قدّم بنفسك على الموقع.',
    fillNoAccess: 'تحتاج وظيفتي إذنًا لهذا الموقع أولًا.', fillGrant: 'اسمح على هذا الموقع', fillNoTab: 'افتح صفحة التقديم في التبويب الحالي أولًا.', fillNoProfile: 'أضف بيانات ملفك أولًا (تبويب الملف).',
    toastFilled: 'تمت تعبئة {n} حقول – راجعها ثم أرسل الطلب.', notifTitle: 'تذكير بالمتابعة', notifBody: 'حان وقت المتابعة: {role} في {company}.',
    errGeneric: 'حدث خطأ: {e}', offline: 'يبدو أنك غير متصل بالإنترنت.',
  },
};

let current = 'en';

export function detectLang(navLang) {
  return /^ar\b/i.test(navLang || (typeof navigator !== 'undefined' ? navigator.language : 'en')) ? 'ar' : 'en';
}

export function setLang(lang) { current = STRINGS[lang] ? lang : 'en'; return current; }
export function getLang() { return current; }

export function t(key, vars = {}, lang = current) {
  let s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Apply translations to [data-i18n], [data-i18n-placeholder], [data-i18n-title], [data-i18n-aria] and set dir/lang. */
export function applyI18n(root = document, lang = current) {
  const html = root.documentElement || document.documentElement;
  html.lang = lang;
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n, {}, lang); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder, {}, lang); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle, {}, lang); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria, {}, lang)); });
}

// ---------------- v1.1 strings: simple mode, wizard, answers, free AI, apply kit, auto-step, nudge ----------------
Object.assign(STRINGS.en, {
  tabAnswers: 'Answers', modeSimple: 'Simple mode', toAdvanced: 'Advanced mode ⚙', back: '← Back',
  // wizard
  wzSkip: 'Skip',
  wzNoCv: 'I don’t have a CV file – continue',
  wzConfirm: 'Check your details', wzName: 'Your full name', wzPhone: 'Mobile number', wzEmail: 'Email',
  wzJobs: 'What jobs do you want?',
  wzNeedName: 'Please write your name.',
  // simple home
  homeHello: 'Hello {name} 👋', homeHelloAnon: 'Hello 👋', bigFind: 'Find jobs', bigFindSub: 'Jobs that match you, from company career pages',
  bigFill: 'Fill this page', bigFillSub: 'Fills the open application form – you press Submit', bigTrack: 'My applications', bigTrackSub: '{n} saved · {d} follow-ups due',
  autoStep: 'Auto-fill each step on this tab', autoStepTip: 'When you press Next on a multi-page form, Wazifati fills the new fields too. Wazifati never presses Next or Submit.',
  autoStepOn: 'Auto-fill each step is ON for this tab.', autoStepOff: 'Auto-fill each step is off.', toastStep: 'Wazifati filled {n} new fields – please review them.',
  aiDrafts: 'Draft answers to open questions (AI)', aiDraftsTip: 'Writes a draft for long questions on this page from your CV. Drafts are highlighted in orange – read and edit them.',
  aiDraftsDone: '{n} AI drafts added (orange). Read and edit them before you submit.', aiDraftsNone: 'No open questions found on this page.', aiNone: 'Set up free AI first: Advanced mode → Settings → Free AI.',
  simpleJobsTitle: 'Jobs for you', simpleJobsEmpty: 'Tap “Find jobs” to see matches.', moreBoards: 'Search more sites', simpleTrackTitle: 'My applications', dueNow: 'Follow up now',
  applyKit: 'Prepare my application', open: 'Open',
  // kit
  kitTitle: 'Application kit', kitSaved: 'Saved to your applications. Reminder to follow up in {d} days.', kitCover: 'Cover letter', kitQs: 'Answers to common questions',
  kitEmail: 'Follow-up email (send in 5 days)', kitImprove: 'Improve with AI', kitCopy: 'Copy', kitCopyAll: 'Copy everything', kitCopied: 'Copied ✓', kitOpenJob: 'Open job page',
  kitApplied: 'I applied ✓', kitAppliedDone: 'Marked as applied. We will remind you to follow up.', kitSaveAnswer: 'Save to my answers', kitDraft: 'AI draft – please review', kitTemplate: 'Template – edit if needed', kitFromSaved: 'Your saved answer',
  kitNote: 'Wazifati prepares everything. You check it and press Submit/Send yourself.',
  // answers
  ansTitle: 'My answers', ansHint: 'Wazifati reuses these answers when a form asks a similar question (Arabic or English).', ansQ: 'Question', ansA: 'Your answer', ansAdd: 'Save answer',
  ansEmpty: 'No saved answers yet. Answer a few common questions below, or let Wazifati offer to save answers you type in forms.', ansCommon: 'Common questions (tap to answer):',
  ansSaved: 'Answer saved.', ansUpdated: 'Answer updated.', ansRejected: 'Not saved: this looks like private data (password, card or ID number).', ansDelete: 'Delete', ansUses: 'used {n}×',
  ansCapture: 'When I type an answer Wazifati didn’t fill', capAsk: 'Ask me before saving', capAuto: 'Save automatically', capOff: 'Never save',
  ansAi: 'Write with AI', aiSummaryBtn: 'Rewrite summary (AI)', aiTranslateBtn: 'Translate AR ⇄ EN (AI)',
  // settings v1.1
  stSimple: 'Simple mode (big buttons)', stNudge: 'Daily message when new jobs match me', stNudgeNow: 'Check now', nudgeTitle: '{n} new jobs match you', nudgeBody: 'Open Wazifati to see them.', nudgeResult: '{n} new matching jobs.',
  stFreeAi: 'Free AI (optional)', stFreeAiHint: 'Wazifati works without AI. If you add AI, it tries these in order and switches automatically when one is busy or out of free quota.',
  aiChromeLabel: 'Chrome built-in AI (on this device, free, no key)', aiStatus_available: 'Ready ✓', aiStatus_downloadable: 'Available – downloads on first use', aiStatus_downloading: 'Downloading…',
  aiStatus_unavailable: 'Not available on this device', aiStatus_missing: 'Not available in this Chrome version', 'aiStatus_unsupported-language': 'English only for now',
  aiKeyFor: 'API key', aiModelFor: 'Model', aiGetKey: 'Get a free key', aiFree_free: 'free tier', aiFree_trial: 'trial credit', aiFree_paid: 'paid', aiFree_unknown: 'your endpoint', aiBaseFor: 'Base URL',
  aiErr_rate: 'busy or free limit reached', aiErr_auth: 'key rejected – check it', aiErr_server: 'service down', aiErr_timeout: 'too slow', aiErr_network: 'no connection', aiErr_empty: 'empty answer', aiErr_bad: 'model or request not accepted', aiErr_error: 'error',
  aiUsage: 'Used today: {n}', aiCooling: 'resting until {t}', aiTestAll: 'Test AI', aiOkFrom: 'AI works ✓ (answered by {p})', aiAllFail: 'No AI provider answered: {e}', aiKeyNote: 'Keys stay in this browser and are sent only to that provider, only when you use an AI button.',
});

Object.assign(STRINGS.ar, {
  tabAnswers: 'إجاباتي', modeSimple: 'الوضع البسيط', toAdvanced: 'وضع متقدم ⚙', back: '→ رجوع',
  wzSkip: 'تخطَّ',
  wzNoCv: 'ليس لدي ملف – أكمل',
  wzConfirm: 'تأكد من بياناتك', wzName: 'اسمك الكامل', wzPhone: 'رقم الجوال', wzEmail: 'البريد الإلكتروني',
  wzJobs: 'ما الوظائف التي تريدها؟',
  wzNeedName: 'اكتب اسمك من فضلك.',
  homeHello: 'مرحبًا {name} 👋', homeHelloAnon: 'مرحبًا 👋', bigFind: 'ابحث عن وظائف', bigFindSub: 'وظائف تناسبك من صفحات توظيف الشركات',
  bigFill: 'عبّئ هذه الصفحة', bigFillSub: 'يعبّئ نموذج التقديم المفتوح – وأنت تضغط إرسال', bigTrack: 'تابع طلباتي', bigTrackSub: '{n} محفوظة · {d} متابعات مستحقة',
  autoStep: 'عبّئ كل خطوة تلقائيًا في هذا التبويب', autoStepTip: 'عندما تضغط "التالي" في نموذج من عدة صفحات، تعبّئ وظيفتي الحقول الجديدة أيضًا. وظيفتي لا تضغط "التالي" ولا "إرسال" أبدًا.',
  autoStepOn: 'التعبئة التلقائية لكل خطوة مفعّلة لهذا التبويب.', autoStepOff: 'التعبئة التلقائية لكل خطوة متوقفة.', toastStep: 'عبّأت وظيفتي {n} حقول جديدة – راجعها من فضلك.',
  aiDrafts: 'اكتب مسودات للأسئلة المفتوحة (ذكاء اصطناعي)', aiDraftsTip: 'يكتب مسودة للأسئلة الطويلة في هذه الصفحة من سيرتك. تظهر المسودات باللون البرتقالي – اقرأها وعدّلها.',
  aiDraftsDone: 'أُضيفت {n} مسودات (باللون البرتقالي). اقرأها وعدّلها قبل الإرسال.', aiDraftsNone: 'لم نجد أسئلة مفتوحة في هذه الصفحة.', aiNone: 'فعّل الذكاء الاصطناعي المجاني أولًا: الوضع المتقدم ← الإعدادات ← ذكاء اصطناعي مجاني.',
  simpleJobsTitle: 'وظائف لك', simpleJobsEmpty: 'اضغط "ابحث عن وظائف" لرؤية النتائج.', moreBoards: 'ابحث في مواقع أخرى', simpleTrackTitle: 'طلباتي', dueNow: 'تابع الآن',
  applyKit: 'جهّز طلبي', open: 'افتح',
  kitTitle: 'حقيبة التقديم', kitSaved: 'حُفظت في طلباتك. سنذكّرك بالمتابعة بعد {d} أيام.', kitCover: 'خطاب التقديم', kitQs: 'إجابات الأسئلة الشائعة',
  kitEmail: 'بريد المتابعة (أرسله بعد 5 أيام)', kitImprove: 'حسّن بالذكاء الاصطناعي', kitCopy: 'نسخ', kitCopyAll: 'انسخ الكل', kitCopied: 'تم النسخ ✓', kitOpenJob: 'افتح صفحة الوظيفة',
  kitApplied: 'قدّمت ✓', kitAppliedDone: 'سُجّل أنك قدّمت. سنذكّرك بالمتابعة.', kitSaveAnswer: 'احفظ في إجاباتي', kitDraft: 'مسودة ذكاء اصطناعي – راجعها', kitTemplate: 'نموذج جاهز – عدّله إن لزم', kitFromSaved: 'إجابتك المحفوظة',
  kitNote: 'وظيفتي تجهّز كل شيء، وأنت تراجع وتضغط إرسال بنفسك.',
  ansTitle: 'إجاباتي', ansHint: 'تستخدم وظيفتي هذه الإجابات عندما يسأل نموذجٌ سؤالًا مشابهًا (بالعربية أو الإنجليزية).', ansQ: 'السؤال', ansA: 'إجابتك', ansAdd: 'احفظ الإجابة',
  ansEmpty: 'لا توجد إجابات محفوظة بعد. أجب عن بعض الأسئلة الشائعة بالأسفل، أو دع وظيفتي تعرض حفظ إجاباتك التي تكتبها في النماذج.', ansCommon: 'أسئلة شائعة (اضغط للإجابة):',
  ansSaved: 'حُفظت الإجابة.', ansUpdated: 'حُدّثت الإجابة.', ansRejected: 'لم تُحفظ: تبدو بيانات خاصة (كلمة مرور أو بطاقة أو رقم هوية).', ansDelete: 'حذف', ansUses: 'استُخدمت {n} مرة',
  ansCapture: 'عندما أكتب إجابة لم تعبّئها وظيفتي', capAsk: 'اسألني قبل الحفظ', capAuto: 'احفظ تلقائيًا', capOff: 'لا تحفظ أبدًا',
  ansAi: 'اكتب بالذكاء الاصطناعي', aiSummaryBtn: 'أعد صياغة النبذة (ذكاء اصطناعي)', aiTranslateBtn: 'ترجم عربي ⇄ إنجليزي (ذكاء اصطناعي)',
  stSimple: 'الوضع البسيط (أزرار كبيرة)', stNudge: 'رسالة يومية عند وجود وظائف جديدة تناسبني', stNudgeNow: 'افحص الآن', nudgeTitle: '{n} وظائف جديدة تناسبك', nudgeBody: 'افتح وظيفتي لرؤيتها.', nudgeResult: '{n} وظائف جديدة مناسبة.',
  stFreeAi: 'ذكاء اصطناعي مجاني (اختياري)', stFreeAiHint: 'وظيفتي تعمل بدون ذكاء اصطناعي. إذا أضفته، تجرّب هذه الخدمات بالترتيب وتنتقل تلقائيًا عندما تكون إحداها مشغولة أو انتهت حصتها المجانية.',
  aiChromeLabel: 'ذكاء Chrome المدمج (على جهازك، مجاني، بلا مفتاح)', aiStatus_available: 'جاهز ✓', aiStatus_downloadable: 'متاح – يُنزَّل عند أول استخدام', aiStatus_downloading: 'جارٍ التنزيل…',
  aiStatus_unavailable: 'غير متاح على هذا الجهاز', aiStatus_missing: 'غير متاح في هذا الإصدار من Chrome', 'aiStatus_unsupported-language': 'بالإنجليزية فقط حاليًا',
  aiKeyFor: 'مفتاح API', aiModelFor: 'النموذج', aiGetKey: 'احصل على مفتاح مجاني', aiFree_free: 'مجاني', aiFree_trial: 'رصيد تجريبي', aiFree_paid: 'مدفوع', aiFree_unknown: 'خدمتك', aiBaseFor: 'رابط الخدمة',
  aiErr_rate: 'مشغول أو انتهت الحصة المجانية', aiErr_auth: 'المفتاح مرفوض – تحقق منه', aiErr_server: 'الخدمة متوقفة', aiErr_timeout: 'بطيء جدًا', aiErr_network: 'لا يوجد اتصال', aiErr_empty: 'إجابة فارغة', aiErr_bad: 'النموذج أو الطلب غير مقبول', aiErr_error: 'خطأ',
  aiUsage: 'استُخدم اليوم: {n}', aiCooling: 'في استراحة حتى {t}', aiTestAll: 'اختبر الذكاء الاصطناعي', aiOkFrom: 'الذكاء الاصطناعي يعمل ✓ (أجاب {p})', aiAllFail: 'لم تُجب أي خدمة: {e}', aiKeyNote: 'المفاتيح تبقى في هذا المتصفح وتُرسل فقط للخدمة نفسها، وفقط عندما تستخدم زر الذكاء الاصطناعي.',
});

// ---------------- v2.0 strings: one-click first run, dashboard ----------------
Object.assign(STRINGS.en, {
  ocTitle: 'One CV, one location, one click', ocIntro: 'Wazifati AI reads your CV on this device, builds Arabic and English job titles, and ranks live jobs from company career pages for your city.',
  ocCv: 'Your CV', ocCvDrop: 'Choose or drop your CV (PDF, Word or text)', ocLoc: 'Where do you want to work?', ocGo: 'Find my jobs', ocRestore: 'Restore a backup (Wazifati AI or Fursa)',
  ocAllOf: 'All of {c}', ocOther: 'Other', ocNeedCv: 'Choose your CV first – or use “No CV file? Enter your details”.', ocNeedFamily: 'Pick at least one job type.',
  ocWorking: 'Finding your jobs…', ocStageCv: 'Reading your CV', ocStageKw: 'Building keywords in Arabic and English', ocStageFetch: 'Searching company career pages', ocStageRank: 'Ranking matches for your location',
  ocSkipped: 'Using the details you entered', ocCvFail: 'Could not read this CV.', ocNoKeywords: 'We could not find job titles or skills. Pick your job types instead.', ocKwDone: '{n} active: {ex}',
  ocFetchProgress: '{done} of {total} boards', ocFetchDone: '{n} open roles from {b} boards', ocFetchFail: 'No company board could be reached. Check your connection and try again.', ocRetry: 'Try again',
  ocManualHint: 'No CV file? Tell us who you are and what you are looking for.', ocWhere: 'Best matches in {place}.', ocWidened: 'Few roles in {place} right now, so we added the rest of {country} and remote roles below them.',
  emptyJobsHint: 'Try “Search more sites” below, or add job titles in Advanced mode → Keywords.',
  detailsNeed: 'Add your phone and email so application forms fill in one click.', detailsBtn: 'Add details',
  wzNoCv: 'No CV file? Enter your details', wzSkip: 'Skip – I’ll set up later', wzConfirm: 'Your details', wzJobs: 'What jobs do you want?', wzName: 'Your full name', wzPhone: 'Mobile number', wzEmail: 'Email', wzNeedName: 'Please write your name.',
  dashOpen: 'Dashboard', dashSub: 'Pipeline, follow-ups, weekly progress and answers', dbTitle: 'Dashboard', dbOpenPanel: 'Open side panel', dbKpis: 'Key numbers',
  kpiApplied: 'Applications', kpiWeek: 'Applied this week', kpiInterviews: 'Interviews', kpiOffers: 'Offers', kpiResponse: 'Response rate', kpiDue: 'Follow-ups due',
  dbPipeline: 'Pipeline', dbTracked: '{n} jobs', dbColEmpty: 'Nothing here yet.', dbStatusFor: 'Status of {role}', dbMoved: 'Moved to {s}.',
  dbFollow: 'Follow-ups', dbDue: 'Due now', dbDueN: '{n} due', dbUpcoming: 'Next 7 days', dbFollowOn: 'follow up {d}', dbWriteFollow: 'Write follow-up', dbSnooze: '+3 days', dbDone: 'Done', dbFollowDone: 'Follow-up marked as done.',
  dbFollowEmpty: 'No follow-ups due. When you mark a job as Applied, Wazifati AI reminds you to follow up.',
  dbWeekly: 'Applications per week', dbWeeklyTotal: '{n} in the last 8 weeks', dbWeeklyEmpty: 'No applications in the last 8 weeks yet. Mark jobs as Applied to see your progress here.', dbWeekOf: 'Week of {d}',
  dbMatches: 'Top matches', dbMatchesAt: 'From your search · {d}', dbMatchesEmpty: 'No matches yet – run a search in the side panel.', dbMatchesAllSaved: 'All your top matches are already in the tracker.',
  dbAnswers: 'Answer bank', dbAnsSearch: 'Search your answers…', dbNoAnsMatch: 'No answer matches your search.', dbAnsDeleted: 'Answer deleted.',
  dbData: 'Export & import', dbDataNote: 'Everything stays on this device. Backups never include your AI keys.', dbExportBackup: 'Download full backup (JSON)', dbExportCsv: 'Export tracker (CSV)',
  dbImportBackup: 'Restore backup (Wazifati AI or Fursa)', dbImportTracker: 'Import jobs (CSV or JSON)', dbExported: 'File downloaded.', dbUpdated: 'Updated {t}',
  dbWelcomeTitle: 'Your job search at a glance', dbWelcomeText: 'Start in the side panel: upload your CV, pick your city and press one button. Your pipeline and progress appear here.',
});

Object.assign(STRINGS.ar, {
  ocTitle: 'سيرة واحدة، مدينة واحدة، ضغطة واحدة', ocIntro: 'تقرأ وظيفتي سيرتك على جهازك، وتبني مسميات وظيفية بالعربية والإنجليزية، وترتّب الوظائف المتاحة من صفحات توظيف الشركات حسب مدينتك.',
  ocCv: 'سيرتك الذاتية', ocCvDrop: 'اختر سيرتك أو اسحبها هنا (PDF أو Word أو نص)', ocLoc: 'أين تريد أن تعمل؟', ocGo: 'ابحث عن وظائفي', ocRestore: 'استرجع نسخة احتياطية (وظيفتي أو فرصة)',
  ocAllOf: 'كل {c}', ocOther: 'أخرى', ocNeedCv: 'اختر سيرتك أولًا – أو استخدم «ليس لديك ملف سيرة؟ أدخل بياناتك».', ocNeedFamily: 'اختر نوع وظيفة واحدًا على الأقل.',
  ocWorking: 'نبحث عن وظائفك…', ocStageCv: 'قراءة سيرتك الذاتية', ocStageKw: 'بناء الكلمات بالعربية والإنجليزية', ocStageFetch: 'البحث في صفحات توظيف الشركات', ocStageRank: 'ترتيب الوظائف حسب مدينتك',
  ocSkipped: 'نستخدم البيانات التي أدخلتها', ocCvFail: 'تعذّرت قراءة هذه السيرة.', ocNoKeywords: 'لم نجد مسميات أو مهارات. اختر أنواع الوظائف بدلًا من ذلك.', ocKwDone: '{n} كلمات مفعّلة: {ex}',
  ocFetchProgress: '{done} من {total} صفحة', ocFetchDone: '{n} وظيفة متاحة من {b} صفحة', ocFetchFail: 'تعذّر الوصول إلى صفحات الشركات. تحقّق من الاتصال وحاول مجددًا.', ocRetry: 'حاول مجددًا',
  ocManualHint: 'ليس لديك ملف سيرة؟ أخبرنا من أنت وما الذي تبحث عنه.', ocWhere: 'أفضل الوظائف في {place}.', ocWidened: 'الوظائف في {place} قليلة حاليًا، لذلك أضفنا تحتها وظائف من باقي {country} ووظائف عن بعد.',
  emptyJobsHint: 'جرّب «ابحث في مواقع أخرى» بالأسفل، أو أضف مسميات من الوضع المتقدم ← الكلمات.',
  detailsNeed: 'أضف جوالك وبريدك لتُعبّأ نماذج التقديم بضغطة واحدة.', detailsBtn: 'أضف البيانات',
  wzNoCv: 'ليس لديك ملف سيرة؟ أدخل بياناتك', wzSkip: 'تخطَّ – سأُكمل لاحقًا', wzConfirm: 'بياناتك', wzJobs: 'ما الوظائف التي تريدها؟', wzName: 'اسمك الكامل', wzPhone: 'رقم الجوال', wzEmail: 'البريد الإلكتروني', wzNeedName: 'اكتب اسمك من فضلك.',
  dashOpen: 'لوحة المتابعة', dashSub: 'مراحل طلباتك والمتابعات والتقدّم الأسبوعي والإجابات', dbTitle: 'لوحة المتابعة', dbOpenPanel: 'افتح اللوحة الجانبية', dbKpis: 'الأرقام الرئيسية',
  kpiApplied: 'طلبات مقدّمة', kpiWeek: 'قدّمت هذا الأسبوع', kpiInterviews: 'مقابلات', kpiOffers: 'عروض', kpiResponse: 'نسبة الرد', kpiDue: 'متابعات مستحقة',
  dbPipeline: 'مراحل الطلبات', dbTracked: '{n} وظيفة', dbColEmpty: 'لا شيء هنا بعد.', dbStatusFor: 'حالة {role}', dbMoved: 'نُقلت إلى «{s}».',
  dbFollow: 'المتابعات', dbDue: 'مستحقة الآن', dbDueN: '{n} مستحقة', dbUpcoming: 'خلال 7 أيام', dbFollowOn: 'المتابعة {d}', dbWriteFollow: 'اكتب رسالة متابعة', dbSnooze: '+3 أيام', dbDone: 'تمت', dbFollowDone: 'سُجّلت المتابعة كمنجزة.',
  dbFollowEmpty: 'لا توجد متابعات مستحقة. عندما تحوّل وظيفة إلى «تم التقديم» تذكّرك وظيفتي بالمتابعة.',
  dbWeekly: 'الطلبات أسبوعيًا', dbWeeklyTotal: 'المجموع {n} خلال آخر 8 أسابيع', dbWeeklyEmpty: 'لا توجد طلبات خلال آخر 8 أسابيع بعد. حوّل الوظائف إلى «تم التقديم» لترى تقدّمك هنا.', dbWeekOf: 'أسبوع {d}',
  dbMatches: 'أفضل الوظائف لك', dbMatchesAt: 'من بحثك · {d}', dbMatchesEmpty: 'لا توجد نتائج بعد – ابحث من اللوحة الجانبية.', dbMatchesAllSaved: 'كل أفضل الوظائف محفوظة في متابعتك.',
  dbAnswers: 'بنك الإجابات', dbAnsSearch: 'ابحث في إجاباتك…', dbNoAnsMatch: 'لا توجد إجابة تطابق بحثك.', dbAnsDeleted: 'حُذفت الإجابة.',
  dbData: 'التصدير والاستيراد', dbDataNote: 'كل شيء يبقى على هذا الجهاز. النسخ الاحتياطية لا تتضمن مفاتيح الذكاء الاصطناعي.', dbExportBackup: 'نزّل نسخة احتياطية كاملة (JSON)', dbExportCsv: 'صدّر المتابعة (CSV)',
  dbImportBackup: 'استرجع نسخة احتياطية (وظيفتي أو فرصة)', dbImportTracker: 'استورد وظائف (CSV أو JSON)', dbExported: 'تم تنزيل الملف.', dbUpdated: 'حُدّثت {t}',
  dbWelcomeTitle: 'بحثك عن وظيفة في لمحة', dbWelcomeText: 'ابدأ من اللوحة الجانبية: ارفع سيرتك، واختر مدينتك، واضغط زرًا واحدًا. ستظهر هنا مراحل طلباتك وتقدّمك.',
});
