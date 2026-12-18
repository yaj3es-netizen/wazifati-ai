// Wazifati AI – UI strings (English / Arabic) and DOM localisation helpers.

export const STRINGS = {
  en: {
    appName: 'Wazifati AI', tagline: 'Your bilingual job assistant',
    tabProfile: 'Profile', tabKeywords: 'Keywords', tabJobs: 'Jobs', tabTracker: 'Tracker', tabOutreach: 'Outreach', tabSettings: 'Settings',
    fillBtn: 'Fill form on this page', fillHint: 'Fills the application; you review and press Submit.',
    langToggle: 'العربية', themeToggle: 'Toggle theme', help: 'Help',
    // onboarding
    obTitle: 'Welcome to Wazifati AI (وظيفتي AI)', obIntro: 'Find jobs faster, in Arabic and English. Wazifati AI is built for fresh graduates in Saudi Arabia and the Gulf.',
    obP1: 'Upload your CV. It is read on your device and never uploaded.', obP2: 'Get broadened search keywords and open job searches in one click.',
    obP3: 'Fill applications automatically. You always review and press Submit yourself.', obP4: 'Track applications and get follow-up reminders.',
    obPrivacy: 'Your data stays in this browser. No account, no tracking, no servers.', obChooseLang: 'Choose language', obStart: 'Start: upload my CV', obSkip: 'Skip for now',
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
    jobsSearchTitle: 'Search job boards', jobsSearchHint: 'Opens the board in a new tab with your keyword and location. Wazifati AI does not read or automate these sites.',
    keyword: 'Keyword', location: 'Location', anyLocation: 'Saudi Arabia (all)', jadaratCopied: 'Keyword copied. Paste it into the Jadarat job title filter.',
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
    trEmail: 'Email', trSavedOn: 'Saved {d}', trAppliedOn: 'Applied {d}', exportJson: 'Export JSON', exportCsv: 'Export CSV', importFile: 'Import JSON/CSV', imported: 'Imported {a} jobs ({s} duplicates skipped).',
    // outreach
    orTitle: 'Outreach', orJob: 'Job', orManual: '— Type company and role —', orCompany: 'Company', orRole: 'Role', orRecipient: 'Recipient name', orEmail: 'Recipient email',
    orTemplate: 'Template', tplApplication: 'Application email', tplFollowup: 'Follow-up after 7 days', tplThankyou: 'Thank-you after interview', tplNetworking: 'Networking message',
    orLang: 'Language', orSubject: 'Subject', orBody: 'Message', orGmail: 'Open in Gmail', orMailto: 'Open email app', orCopy: 'Copy', orCopied: 'Copied.', orWa: 'Share on WhatsApp',
    orAiCover: 'Write cover letter with AI', orAiWorking: 'Writing…', orSendNote: 'Wazifati AI only opens a draft. You check it and press Send yourself.',
    orSummaryTitle: 'Daily summary', orSummaryHint: 'Send today’s progress to yourself or a mentor on WhatsApp.', orMyWa: 'WhatsApp number (optional, e.g. 9665XXXXXXXX)', orSummaryBtn: 'Share daily summary', orUseAsCover: 'Use as default cover letter', orCoverSaved: 'Saved as your default cover letter.',
    // settings
    stTitle: 'Settings', stLanguage: 'Language', stTheme: 'Theme', thSystem: 'System', thLight: 'Light', thDark: 'Dark', stGoal: 'Daily application goal', stReminder: 'Follow-up reminder after (days)',
    stAutofill: 'Autofill', stOverwrite: 'Overwrite fields that already have a value', stAts: 'Allow one-click fill on Greenhouse, Lever, Workday and SmartRecruiters', stAtsBtn: 'Allow', stAtsOk: 'Allowed ✓',
    stShortcut: 'Keyboard shortcut: Alt+Shift+F (change it at chrome://extensions/shortcuts)',
    stAi: 'AI assistant (optional)', stAiEnable: 'Use AI for keyword ideas and cover letters', stAiBase: 'API base URL (OpenAI-compatible)', stAiKey: 'API key', stAiModel: 'Model', stAiTest: 'Test connection',
    stAiOk: 'Connection works ✓', stAiFail: 'Connection failed: {e}', stAiNote: 'Your key is stored only in this browser and sent only to the URL above, and only when you use an AI button.', stAiPerm: 'Chrome will ask permission to contact this address.',
    stData: 'Your data', stExportAll: 'Download backup (JSON)', stImportAll: 'Restore backup', stDeleteAll: 'Delete all my data', stConfirmDelete: 'Delete your profile, keywords, tracker and settings? This cannot be undone.', stDeleted: 'All data deleted.', stRestored: 'Backup restored.',
    stPrivacy: 'Privacy', stPrivacyText: 'Wazifati AI keeps everything in chrome.storage on this device. It has no servers, no analytics and no ads. Job feeds are fetched from public company APIs. Email and WhatsApp only open a draft for you to send. Autofill runs only when you ask, and never submits.',
    stHelp: 'Help & FAQ', stPrivacyPolicy: 'Privacy policy', version: 'Version {v}',
    // fill
    fillDone: '{n} fields filled. Please review and submit.', fillNone: 'No fillable fields found on this page.', fillBlocked: 'Wazifati AI does not autofill on job boards such as LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf or Jadarat. Apply on the site yourself.',
    fillNoAccess: 'Wazifati AI needs permission for this site first.', fillGrant: 'Allow on this site', fillNoTab: 'Open the application page in the current tab first.', fillNoProfile: 'Add your profile first (Profile tab).',
    toastFilled: '{n} fields filled. Please review and submit.', notifTitle: 'Follow-up reminder', notifBody: 'Time to follow up: {role} at {company}.',
    errGeneric: 'Something went wrong: {e}', offline: 'You seem to be offline.',
  },
  ar: {
    appName: 'وظيفتي', tagline: 'مساعدك الوظيفي بالعربية والإنجليزية',
    tabProfile: 'الملف', tabKeywords: 'الكلمات', tabJobs: 'الوظائف', tabTracker: 'المتابعة', tabOutreach: 'التواصل', tabSettings: 'الإعدادات',
    fillBtn: 'املأ نموذج هذه الصفحة', fillHint: 'يملأ نموذج التقديم، وأنت تراجعه وتضغط إرسال.',
    langToggle: 'English', themeToggle: 'تبديل المظهر', help: 'مساعدة',
    obTitle: 'مرحبًا بك في وظيفتي', obIntro: 'ابحث عن وظيفتك أسرع بالعربية والإنجليزية. صُممت وظيفتي لحديثي التخرج في السعودية والخليج.',
    obP1: 'ارفع سيرتك الذاتية، وستُقرأ على جهازك ولن تُرفع إلى أي مكان.', obP2: 'احصل على كلمات بحث موسّعة وافتح نتائج البحث بنقرة واحدة.',
    obP3: 'املأ طلبات التوظيف تلقائيًا، وأنت دائمًا من يراجع ويضغط إرسال.', obP4: 'تابع طلباتك واحصل على تذكيرات للمتابعة.',
    obPrivacy: 'بياناتك تبقى في هذا المتصفح. بلا حساب ولا تتبّع ولا خوادم.', obChooseLang: 'اختر اللغة', obStart: 'ابدأ برفع سيرتي الذاتية', obSkip: 'تخطَّ الآن',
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
    keyword: 'الكلمة', location: 'الموقع', anyLocation: 'السعودية (الكل)', jadaratCopied: 'نُسخت الكلمة. الصقها في خانة المسمى الوظيفي في جدارات.',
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
    stAi: 'مساعد الذكاء الاصطناعي (اختياري)', stAiEnable: 'استخدم الذكاء الاصطناعي لاقتراح الكلمات وكتابة الخطابات', stAiBase: 'عنوان API الأساسي (متوافق مع OpenAI)', stAiKey: 'مفتاح API', stAiModel: 'النموذج', stAiTest: 'اختبار الاتصال',
    stAiOk: 'الاتصال يعمل ✓', stAiFail: 'فشل الاتصال: {e}', stAiNote: 'يُحفظ مفتاحك في هذا المتصفح فقط، ويُرسل إلى العنوان أعلاه فقط عند استخدامك لأزرار الذكاء الاصطناعي.', stAiPerm: 'سيطلب Chrome إذنًا للاتصال بهذا العنوان.',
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
  tabAnswers: 'Answers', modeSimple: 'Simple mode', modeAdvanced: 'Advanced mode', toAdvanced: 'Advanced mode ⚙', back: '← Back',
  // wizard
  wzWelcome: 'Welcome to Wazifati AI', wzIntro: 'Find a job faster. Four easy steps and you are ready.', wzStart: 'Start', wzSkip: 'Skip', wzStep: 'Step {n} of 4',
  wzCvTitle: 'Upload your CV', wzCvHint: 'PDF, Word or text. It stays on your device.', wzCvDrop: 'Tap here to choose your CV', wzNoCv: 'I don’t have a CV file – continue',
  wzConfirm: 'Check your details', wzConfirmHint: 'Employers will use these to contact you.', wzName: 'Your full name', wzPhone: 'Mobile number', wzEmail: 'Email', wzCity: 'City',
  wzJobs: 'What jobs do you want?', wzJobsHint: 'Pick one or more. You can change this later.', wzNext: 'Next', wzDone: 'Done',
  wzReady: 'You’re ready! 🎉', wzReadyText: 'Wazifati AI will find jobs that match you and fill application forms for you. You always review and press Submit yourself.', wzFind: 'Find jobs now',
  wzNeedName: 'Please write your name.',
  // simple home
  homeHello: 'Hello {name} 👋', homeHelloAnon: 'Hello 👋', bigFind: 'Find jobs', bigFindSub: 'Jobs that match you, from company career pages',
  bigFill: 'Fill this page', bigFillSub: 'Fills the open application form – you press Submit', bigTrack: 'My applications', bigTrackSub: '{n} saved · {d} follow-ups due',
  autoStep: 'Auto-fill each step on this tab', autoStepTip: 'When you press Next on a multi-page form, Wazifati AI fills the new fields too. Wazifati AI never presses Next or Submit.',
  autoStepOn: 'Auto-fill each step is ON for this tab.', autoStepOff: 'Auto-fill each step is off.', toastStep: 'Wazifati AI filled {n} new fields – please review them.',
  aiDrafts: 'Draft answers to open questions (AI)', aiDraftsTip: 'Writes a draft for long questions on this page from your CV. Drafts are highlighted in orange – read and edit them.',
  aiDraftsDone: '{n} AI drafts added (orange). Read and edit them before you submit.', aiDraftsNone: 'No open questions found on this page.', aiNone: 'Set up free AI first: Advanced mode → Settings → Free AI.',
  simpleJobsTitle: 'Jobs for you', simpleJobsEmpty: 'Tap “Find jobs” to see matches.', moreBoards: 'Search more sites', simpleTrackTitle: 'My applications', dueNow: 'Follow up now',
  applyKit: 'Prepare my application', open: 'Open',
  // kit
  kitTitle: 'Application kit', kitSaved: 'Saved to your applications. Reminder to follow up in {d} days.', kitCover: 'Cover letter', kitQs: 'Answers to common questions',
  kitEmail: 'Follow-up email (send in 5 days)', kitImprove: 'Improve with AI', kitCopy: 'Copy', kitCopyAll: 'Copy everything', kitCopied: 'Copied ✓', kitOpenJob: 'Open job page',
  kitApplied: 'I applied ✓', kitAppliedDone: 'Marked as applied. We will remind you to follow up.', kitSaveAnswer: 'Save to my answers', kitDraft: 'AI draft – please review', kitTemplate: 'Template – edit if needed', kitFromSaved: 'Your saved answer',
  kitNote: 'Wazifati AI prepares everything. You check it and press Submit/Send yourself.',
  // answers
  ansTitle: 'My answers', ansHint: 'Wazifati AI reuses these answers when a form asks a similar question (Arabic or English).', ansQ: 'Question', ansA: 'Your answer', ansAdd: 'Save answer',
  ansEmpty: 'No saved answers yet. Answer a few common questions below, or let Wazifati AI offer to save answers you type in forms.', ansCommon: 'Common questions (tap to answer):',
  ansSaved: 'Answer saved.', ansUpdated: 'Answer updated.', ansRejected: 'Not saved: this looks like private data (password, card or ID number).', ansDelete: 'Delete', ansUses: 'used {n}×',
  ansCapture: 'When I type an answer Wazifati AI didn’t fill', capAsk: 'Ask me before saving', capAuto: 'Save automatically', capOff: 'Never save',
  ansAi: 'Write with AI', aiSummaryBtn: 'Rewrite summary (AI)', aiTranslateBtn: 'Translate AR ⇄ EN (AI)',
  // settings v1.1
  stSimple: 'Simple mode (big buttons)', stNudge: 'Daily message when new jobs match me', stNudgeNow: 'Check now', nudgeTitle: '{n} new jobs match you', nudgeBody: 'Open Wazifati AI to see them.', nudgeResult: '{n} new matching jobs.',
  stFreeAi: 'Free AI (optional)', stFreeAiHint: 'Wazifati AI works without AI. If you add AI, it tries these in order and switches automatically when one is busy or out of free quota.',
  aiChromeLabel: 'Chrome built-in AI (on this device, free, no key)', aiStatus_available: 'Ready ✓', aiStatus_downloadable: 'Available – downloads on first use', aiStatus_downloading: 'Downloading…',
  aiStatus_unavailable: 'Not available on this device', aiStatus_missing: 'Not available in this Chrome version', 'aiStatus_unsupported-language': 'English only for now',
  aiKeyFor: 'API key', aiModelFor: 'Model', aiGetKey: 'Get a free key', aiFree_free: 'free tier', aiFree_trial: 'trial credit', aiFree_paid: 'paid', aiFree_unknown: 'your endpoint', aiBaseFor: 'Base URL',
  aiErr_rate: 'busy or free limit reached', aiErr_auth: 'key rejected – check it', aiErr_server: 'service down', aiErr_timeout: 'too slow', aiErr_network: 'no connection', aiErr_empty: 'empty answer', aiErr_bad: 'model or request not accepted', aiErr_error: 'error',
  aiUsage: 'Used today: {n}', aiCooling: 'resting until {t}', aiTestAll: 'Test AI', aiOkFrom: 'AI works ✓ (answered by {p})', aiAllFail: 'No AI provider answered: {e}', aiKeyNote: 'Keys stay in this browser and are sent only to that provider, only when you use an AI button.',
});

Object.assign(STRINGS.ar, {
  tabAnswers: 'إجاباتي', modeSimple: 'الوضع البسيط', modeAdvanced: 'الوضع المتقدم', toAdvanced: 'وضع متقدم ⚙', back: '→ رجوع',
  wzWelcome: 'أهلًا بك في وظيفتي', wzIntro: 'اعثر على وظيفة أسرع. أربع خطوات سهلة وتكون جاهزًا.', wzStart: 'ابدأ', wzSkip: 'تخطَّ', wzStep: 'الخطوة {n} من 4',
  wzCvTitle: 'ارفع سيرتك الذاتية', wzCvHint: 'PDF أو Word أو نص. تبقى على جهازك.', wzCvDrop: 'اضغط هنا لاختيار سيرتك الذاتية', wzNoCv: 'ليس لدي ملف – أكمل',
  wzConfirm: 'تأكد من بياناتك', wzConfirmHint: 'ستستخدمها الشركات للتواصل معك.', wzName: 'اسمك الكامل', wzPhone: 'رقم الجوال', wzEmail: 'البريد الإلكتروني', wzCity: 'المدينة',
  wzJobs: 'ما الوظائف التي تريدها؟', wzJobsHint: 'اختر واحدة أو أكثر، ويمكنك التغيير لاحقًا.', wzNext: 'التالي', wzDone: 'تم',
  wzReady: 'أنت جاهز! 🎉', wzReadyText: 'ستبحث وظيفتي عن وظائف تناسبك وتعبّئ نماذج التقديم عنك. أنت دائمًا من يراجع ويضغط إرسال.', wzFind: 'ابحث عن وظائف الآن',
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

// ---------------- Wazifati AI 1.0: cloud connection, 5-step setup, popup, options ----------------
Object.assign(STRINGS.en, {
  appName: 'Wazifati AI', tagline: 'Your AI career assistant',
  wzWelcome: 'Welcome to Wazifati AI', wzIntro: 'Five easy steps and you are ready to apply.', wzStep: 'Step {n} of 5',
  wzWhere: 'Where do you want to work?', wzWhereHint: 'Pick a city, or type a city or district.', wzWherePh: 'City or district…', wzRemote: 'Also remote jobs', wzNeedCity: 'Choose a city or type one.',
  wzReady: 'You’re ready', wzReadyText: 'Wazifati AI finds matching jobs and fills application forms for you. You always review and press Submit yourself.',
  wzConnectTitle: 'Optional: connect your Wazifati account', wzFind: 'Start my job search',
  clTitle: 'Wazifati cloud', clOptional: 'Optional – the extension works without it', clConnected: 'Connected', clNotConnected: 'Not connected',
  clPitch: 'Sign in to sync your profile from your Wazifati dashboard and fill the applications it prepared for you. You still review and press Submit.',
  clServer: 'Server address', clGoogle: 'Sign in with Google', clPairTitle: 'Use a pairing code instead', clPairHint: 'Open the dashboard → “Connect the extension” and type the 6-character code here.', clPairBtn: 'Connect',
  clConnecting: 'Connecting…', clSyncing: 'Syncing your profile…', clSynced: 'Connected. {n} profile fields updated from the cloud.', clSyncedNone: 'Connected. Your profile is up to date.',
  clSignedInAs: 'Signed in as {who}', clLastSync: 'Last sync: {t}', clHowItWorks: 'On an application page, press “Fill this page”: the prepared answers are used.',
  clSyncNow: 'Sync profile', clOpenDashboard: 'Open dashboard', clDisconnect: 'Disconnect', clDisconnected: 'Disconnected. Everything keeps working on this device.',
  clErr_bad_backend: 'Enter a valid https:// server address.', clErr_denied: 'Permission was not granted, so nothing was connected.', clErr_network: 'Could not reach the server. Check the address and your connection.',
  clErr_timeout: 'The server took too long to answer.', clErr_unauthorized: 'Your session ended. Please sign in again.', clErr_not_found: 'That code is wrong or expired. Get a new one from the dashboard.',
  clErr_bad_code: 'Type the code shown on the dashboard.', clErr_auth_cancelled: 'Sign-in was cancelled.', clErr_auth_failed: 'Google sign-in did not finish. Try again.',
  clErr_google_not_configured: 'Google sign-in is not set up on this server. Use a pairing code instead.', clErr_feature_disabled: 'This server has switched that feature off.',
  clErr_quota_exceeded: 'Daily limit reached on the server. Try again tomorrow.', clErr_server_error: 'The server had a problem. Try again later.', clErr_no_identity: 'Sign-in permission was not granted.',
  clErr_not_connected: 'Not connected to Wazifati cloud.', clErr_no_permission: 'Allow access to your Wazifati server again (Options → Connect).', clErr_generic: 'Something went wrong: {e}',
  cfReady: 'Filled from your prepared application ({n} fields{cv}). Review everything, then press Submit yourself.', cfCv: ' + your CV attached',
  cfNeedsInfo: 'These questions need your answer (on the page or in the dashboard):', cfNone: 'No prepared application for this page – filled from your profile.',
  cfError: 'Wazifati cloud unavailable – filled from your profile on this device.', cfAlready: 'You already submitted this application (recorded in Wazifati cloud). Nothing was filled.',
  cfSubmitted: 'I submitted it ✓', cfSubmittedDone: 'Recorded as submitted in your dashboard.', cfCloudChip: 'Cloud', cfLocalChip: 'On this device',
  ppFill: 'Fill this page', ppFillSub: 'You review and press Submit', ppPanel: 'Open Wazifati panel', ppOptions: 'Settings', ppNoProfile: 'Set up your profile first (2 minutes).', ppSetup: 'Start setup',
  ppCloudOn: 'Cloud connected', ppCloudOff: 'Working on this device', ppHelp: 'Help',
  opTitle: 'Settings', opGeneral: 'General', opCloud: 'Wazifati cloud', opData: 'Your data', opDataText: 'Your profile, applications and answers are stored on this device (chrome.storage). Nothing is sent anywhere unless you connect Wazifati cloud or turn on AI.',
  opMore: 'More settings (AI, autofill, reminders) are in the side panel → Advanced mode → Settings.', opOpenPanel: 'Open the side panel',
  stCloud: 'Wazifati cloud (optional)',
});
Object.assign(STRINGS.ar, {
  appName: 'وظيفتي AI', tagline: 'مساعدك الذكي للتوظيف',
  wzWelcome: 'أهلًا بك في وظيفتي AI', wzIntro: 'خمس خطوات سهلة وتكون جاهزًا للتقديم.', wzStep: 'الخطوة {n} من 5',
  wzWhere: 'أين تريد أن تعمل؟', wzWhereHint: 'اختر مدينة، أو اكتب مدينة أو حيًّا.', wzWherePh: 'المدينة أو الحي…', wzRemote: 'وظائف عن بُعد أيضًا', wzNeedCity: 'اختر مدينة أو اكتبها.',
  wzReady: 'أنت جاهز', wzReadyText: 'تبحث وظيفتي AI عن وظائف تناسبك وتعبّئ نماذج التقديم عنك. أنت دائمًا من يراجع ويضغط «إرسال».',
  wzConnectTitle: 'اختياري: اربط حسابك في وظيفتي', wzFind: 'ابدأ البحث عن وظيفة',
  clTitle: 'سحابة وظيفتي', clOptional: 'اختياري – الإضافة تعمل بدونه', clConnected: 'متصل', clNotConnected: 'غير متصل',
  clPitch: 'سجّل الدخول لمزامنة ملفك من لوحة وظيفتي وتعبئة الطلبات التي جهّزتها لك. تبقى أنت من يراجع ويضغط «إرسال».',
  clServer: 'عنوان الخادم', clGoogle: 'تسجيل الدخول عبر Google', clPairTitle: 'استخدم رمز الربط بدلًا من ذلك', clPairHint: 'افتح اللوحة ← «ربط الإضافة» واكتب الرمز المكوّن من 6 أحرف هنا.', clPairBtn: 'اربط',
  clConnecting: 'جارٍ الاتصال…', clSyncing: 'جارٍ مزامنة ملفك…', clSynced: 'تم الاتصال. حُدّث {n} من حقول ملفك من السحابة.', clSyncedNone: 'تم الاتصال. ملفك محدّث.',
  clSignedInAs: 'مسجّل باسم {who}', clLastSync: 'آخر مزامنة: {t}', clHowItWorks: 'في صفحة التقديم اضغط «عبّئ هذه الصفحة» لتُستخدم الإجابات المجهّزة.',
  clSyncNow: 'زامن الملف', clOpenDashboard: 'افتح اللوحة', clDisconnect: 'قطع الاتصال', clDisconnected: 'تم قطع الاتصال. كل شيء يعمل على هذا الجهاز.',
  clErr_bad_backend: 'اكتب عنوان خادم صحيحًا يبدأ بـ https://', clErr_denied: 'لم يُمنح الإذن، فلم يتم الربط.', clErr_network: 'تعذّر الوصول إلى الخادم. تحقق من العنوان والاتصال.',
  clErr_timeout: 'تأخر الخادم في الرد.', clErr_unauthorized: 'انتهت جلستك. سجّل الدخول من جديد.', clErr_not_found: 'الرمز خاطئ أو منتهي. خذ رمزًا جديدًا من اللوحة.',
  clErr_bad_code: 'اكتب الرمز الظاهر في اللوحة.', clErr_auth_cancelled: 'أُلغي تسجيل الدخول.', clErr_auth_failed: 'لم يكتمل تسجيل الدخول عبر Google. حاول مرة أخرى.',
  clErr_google_not_configured: 'تسجيل الدخول عبر Google غير مفعّل على هذا الخادم. استخدم رمز الربط.', clErr_feature_disabled: 'أوقف هذا الخادم هذه الميزة.',
  clErr_quota_exceeded: 'وصلت إلى الحد اليومي على الخادم. حاول غدًا.', clErr_server_error: 'حدثت مشكلة في الخادم. حاول لاحقًا.', clErr_no_identity: 'لم يُمنح إذن تسجيل الدخول.',
  clErr_not_connected: 'غير متصل بسحابة وظيفتي.', clErr_no_permission: 'اسمح بالوصول إلى خادم وظيفتي مرة أخرى (الإعدادات ← اربط).', clErr_generic: 'حدث خطأ: {e}',
  cfReady: 'عُبّئ من طلبك المجهّز ({n} حقول{cv}). راجع كل شيء ثم اضغط «إرسال» بنفسك.', cfCv: ' + إرفاق سيرتك',
  cfNeedsInfo: 'هذه الأسئلة تحتاج إجابتك (في الصفحة أو في اللوحة):', cfNone: 'لا يوجد طلب مجهّز لهذه الصفحة – عُبّئ من ملفك.',
  cfError: 'سحابة وظيفتي غير متاحة – عُبّئ من ملفك على هذا الجهاز.', cfAlready: 'سبق أن قدّمت على هذا الطلب (مسجّل في سحابة وظيفتي). لم يُعبّأ شيء.',
  cfSubmitted: 'قدّمت الطلب ✓', cfSubmittedDone: 'سُجّل كطلب مُقدَّم في لوحتك.', cfCloudChip: 'السحابة', cfLocalChip: 'على هذا الجهاز',
  ppFill: 'عبّئ هذه الصفحة', ppFillSub: 'أنت تراجع وتضغط «إرسال»', ppPanel: 'افتح لوحة وظيفتي', ppOptions: 'الإعدادات', ppNoProfile: 'جهّز ملفك أولًا (دقيقتان).', ppSetup: 'ابدأ الإعداد',
  ppCloudOn: 'السحابة متصلة', ppCloudOff: 'يعمل على هذا الجهاز', ppHelp: 'المساعدة',
  opTitle: 'الإعدادات', opGeneral: 'عام', opCloud: 'سحابة وظيفتي', opData: 'بياناتك', opDataText: 'ملفك وطلباتك وإجاباتك محفوظة على هذا الجهاز (chrome.storage). لا يُرسل شيء إلى أي مكان إلا إذا ربطت سحابة وظيفتي أو فعّلت الذكاء الاصطناعي.',
  opMore: 'إعدادات أخرى (الذكاء الاصطناعي، التعبئة، التذكيرات) في اللوحة الجانبية ← الوضع المتقدم ← الإعدادات.', opOpenPanel: 'افتح اللوحة الجانبية',
  stCloud: 'سحابة وظيفتي (اختياري)',
});
