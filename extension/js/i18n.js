// Wazifati AI – UI strings (English / Arabic) and DOM localisation helpers.
// v2.1 copy rules: labels of 1–3 words, no explanatory paragraphs on main screens (help lives in tooltips and help.html).

export const STRINGS = {
  en: {
    // shell
    appName: 'Wazifati AI', menu: 'Menu', navLabel: 'Sections', langToggle: 'العربية', menuDark: 'Dark mode', menuLight: 'Light mode', help: 'Help', back: 'Back', refresh: 'Refresh',
    tabHome: 'Home', tabJobs: 'Search', tabTracker: 'Tracker', tabProfile: 'Profile', tabSettings: 'Settings', tabKeywords: 'Keywords', tabOutreach: 'Outreach', tabAnswers: 'Answers',
    // first run
    ocTitle: 'One CV, one location, one click', ocCvDrop: 'Drop your CV', ocCvHint: 'PDF, DOCX or TXT · stays on this device', ocLoc: 'Location', ocGo: 'Find my jobs',
    ocRestore: 'Restore backup', restoreTip: 'Wazifati AI or Fursa backup (.json)', wzNoCv: 'No CV?', wzSkip: 'Skip',
    ocAllOf: 'All of {c}', ocOther: 'Other', ocNeedCv: 'Choose your CV first.', ocNeedFamily: 'Pick at least one job type.',
    ocWorking: 'Finding your jobs…', ocStageCv: 'Reading CV', ocStageKw: 'Building keywords', ocStageFetch: 'Searching companies', ocStageRank: 'Ranking matches',
    ocSkipped: 'Using your details', ocCvFail: 'Could not read this CV.', ocNoKeywords: 'No job titles found. Pick job types instead.', ocKwDone: '{n} keywords · {ex}',
    ocFetchProgress: '{done}/{total} companies', ocFetchDone: '{n} roles · {b} companies', ocFetchFail: 'No company board could be reached. Check your connection.', ocRetry: 'Try again',
    ocWidened: '{place} + {country} + {remote}',
    wzConfirm: 'Your details', wzName: 'Full name', wzPhone: 'Mobile', wzEmail: 'Email', wzJobs: 'Job types', wzNeedName: 'Enter your name.',
    // home
    homeHello: 'Hi, {name}', homeHelloAnon: 'Welcome', detailsNeed: 'Add phone and email for one-click forms.', detailsBtn: 'Add',
    bigFill: 'Fill this page', bigFillSub: 'Fills the open application. You review and submit.', bigFind: 'Jobs for you', bigTrack: 'Applications', bigTrackSub: '{n} · {d} due',
    autoStep: 'Fill each step', autoStepTip: 'On multi-page forms, fills new fields after you press Next. Never presses Next or Submit.',
    autoStepOn: 'Fill each step: on', autoStepOff: 'Fill each step: off', toastStep: '{n} new fields filled – please review.',
    aiDrafts: 'Draft answers', aiDraftsTip: 'AI drafts for long questions on this page, highlighted for review.', aiDraftsDone: '{n} drafts added – review them.', aiDraftsNone: 'No open questions here.', aiNone: 'Set up AI in Settings first.',
    dashOpen: 'Dashboard',
    // jobs for you + search
    simpleJobsTitle: 'Jobs for you', simpleJobsEmpty: 'No search yet.', moreBoards: 'Other sites', results: '{n} jobs', noResults: 'No matches.',
    jobsSearchTitle: 'Search', fetchJobs: 'Find jobs', fetching: 'Searching {done}/{total}…', liveHint: '{n} companies', hideSenior: 'Hide senior', filterPh: 'Filter', fetchErrors: '{n} unreachable',
    keyword: 'Keyword', location: 'Location', jadaratCopied: 'Keyword copied – paste it in Jadarat.',
    boardsTitle: 'Company boards', boardsHint: 'Greenhouse, Lever or SmartRecruiters board URL, or provider:token', boardAdd: 'Add', boardAdded: 'Added ({n} jobs).', boardBad: 'Board not found.', boardRemove: 'Remove', boardsReset: 'Reset list',
    open: 'Open', openPosting: 'Posting', saveTracker: 'Save', savedTracker: 'Saved', shareWa: 'WhatsApp', match: 'Match', viaSource: 'via {s}',
    applyKit: 'Prepare application', applyKitShort: 'Prepare',
    // keywords
    kwTitle: 'Keywords', kwSuggest: 'From my CV', kwAi: 'Broaden', kwAdd: 'Add', kwPlaceholder: 'Job title, e.g. محاسب or Data Analyst', kwActive: 'Active keywords',
    kwEmpty: 'No keywords yet.', kwSuggested: '{n} added.', kwSynonyms: 'Related:', kwOnHint: 'Tap to switch on or off.', locTitle: 'Locations', locCustom: 'Add a city', kwAiNeed: 'Set up AI in Settings first.',
    kwAiAdded: '{n} added.', srcCv: 'From CV', srcDictionary: 'Dictionary', srcGraduate: 'Graduate', srcAi: 'AI', srcManual: 'Added by you', remove: 'Remove',
    // tracker
    trTitle: 'Tracker', trGoal: '{n} of {g} today', trAddTitle: 'Add a job', trJobTitle: 'Job title', trCompany: 'Company', trUrl: 'Link', trAddCurrent: 'Use this tab', trAdd: 'Add',
    trDuplicate: 'Already tracked.', trAdded: 'Saved to tracker.', trEmpty: 'No applications yet.', all: 'All',
    stSaved: 'Saved', stApplied: 'Applied', stInterview: 'Interview', stOffer: 'Offer', stRejected: 'Rejected', statusFor: 'Status of {role}',
    trNotes: 'Notes', trFollow: 'Follow-up', trRemind: 'Remind', trReminderSet: 'Reminder set for {d}.', trDelete: 'Delete', trConfirmDelete: 'Delete this job?', dueNow: 'Follow up',
    trEmail: 'Email', trSavedOn: 'Saved {d}', trAppliedOn: 'Applied {d}', exportJson: 'Export JSON', exportCsv: 'Export CSV', importFile: 'Import', imported: 'Imported: {a} new · {s} already tracked',
    // outreach
    orTitle: 'Outreach', orJob: 'Job', orManual: 'None', orCompany: 'Company', orRole: 'Role', orRecipient: 'Recipient', orEmail: 'Email',
    orTemplate: 'Template', tplApplication: 'Application', tplFollowup: 'Follow-up', tplThankyou: 'Thank you', tplNetworking: 'Networking',
    orLang: 'Language', orSubject: 'Subject', orBody: 'Message', orGmail: 'Open in Gmail', orMailto: 'Email app', orCopy: 'Copy', orCopied: 'Copied.',
    orAiCover: 'AI cover letter', orAiWorking: 'Writing…', orSendNote: 'Opens a draft. You press Send.',
    orSummaryTitle: 'Daily summary', orMyWa: 'WhatsApp number (optional)', orSummaryBtn: 'Share', orUseAsCover: 'Set as cover letter', orCoverSaved: 'Saved as cover letter.',
    // profile
    profileTitle: 'Profile', cvTitle: 'Your CV', cvDrop: 'Replace · PDF, DOCX or TXT', cvParsing: 'Reading…', cvParsed: '{n} fields found', cvError: 'Could not read this file: {e}',
    completeness: '{n}%', saved: 'Saved', save: 'Save', contact: 'Contact',
    fName: 'Full name', fFirst: 'First name', fLast: 'Last name', fEmail: 'Email', fPhone: 'Mobile', fCity: 'City', fCountry: 'Country',
    fNationality: 'Nationality', fIdType: 'ID type', fNotice: 'Notice period', fSalary: 'Salary (SAR/month)', fRelocate: 'Relocate',
    fGender: 'Gender', fUniversity: 'University', fDegree: 'Degree', fGradYear: 'Graduation', fGpa: 'GPA', fLinkedin: 'LinkedIn', fGithub: 'GitHub',
    fPortfolio: 'Website', fSkills: 'Skills', fExperience: 'Experience', fEducation: 'Education details', fSummary: 'Summary', fCover: 'Cover letter', fCoverGen: 'Use template',
    gcc: 'Gulf details', links: 'Links', education: 'Education', more: 'Skills & experience',
    optNone: '—', optYes: 'Yes', optNo: 'No', optMale: 'Male', optFemale: 'Female', optPreferNot: 'Prefer not to say',
    idSaudi: 'Saudi National ID', idIqamaT: 'Iqama (transferable)', idIqamaNT: 'Iqama (not transferable)', idGcc: 'GCC National ID', idVisa: 'Visit visa / Passport', idOther: 'Other',
    nImmediate: 'Immediately', n2w: '2 weeks', n1m: '1 month', n2m: '2 months', n3m: '3 months',
    aiSummaryBtn: 'Rewrite summary', aiTranslateBtn: 'Translate',
    // answers
    ansTitle: 'Answers', ansHint: 'Reused when a form asks a similar question, in Arabic or English.', ansQ: 'Question', ansA: 'Answer', ansAdd: 'Save answer', ansAi: 'Write with AI',
    ansEmpty: 'No saved answers yet.', ansSaved: 'Answer saved.', ansUpdated: 'Answer updated.', ansRejected: 'Not saved – looks like private data.', ansDelete: 'Delete', ansUses: 'Used {n}×',
    ansCapture: 'Save typed answers', capAsk: 'Ask first', capAuto: 'Always', capOff: 'Never',
    // kit
    kitTitle: 'Application', kitSaved: 'Saved · follow-up in {d} days', kitCover: 'Cover letter', kitQs: 'Screening answers', kitEmail: 'Follow-up email',
    kitImprove: 'Improve', kitCopy: 'Copy', kitCopyAll: 'Copy all', kitCopied: 'Copied', kitOpenJob: 'Open posting', kitApplied: 'Mark as applied', kitAppliedDone: 'Marked as applied.',
    kitSaveAnswer: 'Save answer', kitDraft: 'AI draft – review it', kitTemplate: 'Template', kitFromSaved: 'Saved answer',
    // settings
    stTitle: 'Settings', stLanguage: 'Language', stTheme: 'Theme', thSystem: 'System', thLight: 'Light', thDark: 'Dark', stSimple: 'Open on Home',
    stApps: 'Applications', stGoal: 'Daily goal', stReminder: 'Follow-up after (days)', stNudge: 'Daily new-jobs alert', stNudgeNow: 'Check now', nudgeResult: '{n} new matches.',
    nudgeTitle: '{n} new jobs match you', nudgeBody: 'Open Wazifati AI to see them.',
    stAutofill: 'Autofill', stOverwrite: 'Overwrite filled fields', stAts: 'Greenhouse, Lever, Workday, SmartRecruiters', stAtsBtn: 'Allow', stAtsOk: 'Allowed',
    stShortcutLabel: 'Shortcut', stShortcut: 'Change at chrome://extensions/shortcuts',
    stFreeAi: 'AI (optional)', aiChromeLabel: 'Chrome built-in AI', aiKeys: 'Free API keys', aiKeyNote: 'Keys stay in this browser and go only to that provider.',
    aiKeyFor: 'API key', aiModelFor: 'Model', aiBaseFor: 'Base URL', aiGetKey: 'Get key', aiTestAll: 'Test', aiState: 'Status', aiOkFrom: 'Works ✓ ({p})', aiAllFail: 'No provider answered: {e}', stAiFail: 'AI failed: {e}',
    aiUsage: 'Today: {n}', aiCooling: 'resting until {t}',
    aiStatus_available: 'Ready', aiStatus_downloadable: 'Downloads on first use', aiStatus_downloading: 'Downloading…', aiStatus_unavailable: 'Not available', aiStatus_missing: 'Not in this Chrome', 'aiStatus_unsupported-language': 'English only',
    aiFree_free: 'free', aiFree_trial: 'trial', aiFree_paid: 'paid', aiFree_unknown: 'custom',
    aiErr_rate: 'busy or out of quota', aiErr_auth: 'key rejected', aiErr_server: 'service down', aiErr_timeout: 'too slow', aiErr_network: 'offline', aiErr_empty: 'empty answer', aiErr_bad: 'request rejected', aiErr_error: 'error',
    stData: 'Data', stBackup: 'Backup', stExportAll: 'Download', stImportAll: 'Restore', stDeleteLabel: 'All data', stDeleteAll: 'Delete', stConfirmDelete: 'Delete your profile, keywords, tracker and settings? This cannot be undone.',
    stDeleted: 'All data deleted.', stRestored: 'Backup restored.', stHelp: 'Help', stPrivacyPolicy: 'Privacy', version: 'v{v}',
    // fill
    fillDone: '{n} fields filled – review, then submit.', fillNone: 'No fillable fields here.', fillBlocked: 'Job boards (LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Jadarat) are not filled. Apply there yourself.',
    fillNoAccess: 'Allow Wazifati AI on this site first.', fillGrant: 'Allow on this site', fillNoTab: 'Open the application page first.', fillNoProfile: 'Add your profile first.',
    toastFilled: '{n} fields filled – review, then submit.', notifTitle: 'Follow-up reminder', notifBody: 'Follow up: {role} at {company}.',
    errGeneric: 'Something went wrong: {e}', offline: 'You are offline.',
    // dashboard
    dbTitle: 'Dashboard', dbOpenPanel: 'Open side panel', dbKpis: 'Key numbers', dbWelcomeTitle: 'Your search starts in the side panel.',
    kpiApplied: 'Applications', kpiInterviews: 'Interviews', kpiResponse: 'Response rate', kpiDue: 'Follow-ups due',
    dbPipeline: 'Pipeline', dbTracked: '{n} jobs', dbMoved: 'Moved to {s}.',
    dbFollow: 'Follow-ups', dbDue: 'Due', dbDueN: '{n} due', dbUpcoming: 'Next 7 days', dbFollowOn: '{d}', dbWriteFollow: 'Write', dbSnooze: '+3 days', dbDone: 'Done', dbFollowDone: 'Done.',
    dbFollowEmpty: 'Nothing due.', dbWeekly: 'Applications per week', dbWeeklyTotal: '{n} in 8 weeks', dbWeeklyEmpty: 'No applications yet.', dbWeekOf: 'Week of {d}',
    dbMatches: 'Top matches', dbMatchesAt: 'Last search · {d}', dbMatchesEmpty: 'No search yet.', dbMatchesAllSaved: 'All top matches are already in the tracker.',
    dbAnswers: 'Answers', dbAnsSearch: 'Search answers', dbNoAnsMatch: 'No match.', dbAnsDeleted: 'Answer deleted.',
    dbData: 'Data', dbDataNote: 'Everything stays on this device. Backups never include AI keys.', dbExportLabel: 'Export', dbImportLabel: 'Import',
    dbExportBackup: 'Backup', dbExportCsv: 'Tracker CSV', dbImportBackup: 'Backup', dbImportTracker: 'Jobs CSV/JSON', dbExported: 'Downloaded.',
  },
  ar: {
    appName: 'وظيفتي', menu: 'القائمة', navLabel: 'الأقسام', langToggle: 'English', menuDark: 'الوضع الداكن', menuLight: 'الوضع الفاتح', help: 'المساعدة', back: 'رجوع', refresh: 'تحديث',
    tabHome: 'الرئيسية', tabJobs: 'بحث', tabTracker: 'طلباتي', tabProfile: 'ملفي', tabSettings: 'الإعدادات', tabKeywords: 'الكلمات', tabOutreach: 'المراسلة', tabAnswers: 'الإجابات',
    ocTitle: 'سيرة واحدة، مدينة واحدة، ضغطة واحدة', ocCvDrop: 'أفلت سيرتك هنا', ocCvHint: 'PDF أو DOCX أو TXT · تبقى على جهازك', ocLoc: 'المدينة', ocGo: 'ابحث عن وظائفي',
    ocRestore: 'استرجاع نسخة', restoreTip: 'نسخة احتياطية من وظيفتي أو فرصة (‎.json)', wzNoCv: 'بدون سيرة؟', wzSkip: 'تخطٍّ',
    ocAllOf: 'كل {c}', ocOther: 'أخرى', ocNeedCv: 'اختر سيرتك أولًا.', ocNeedFamily: 'اختر نوع وظيفة واحدًا على الأقل.',
    ocWorking: 'نبحث عن وظائفك…', ocStageCv: 'قراءة السيرة', ocStageKw: 'بناء الكلمات', ocStageFetch: 'البحث في الشركات', ocStageRank: 'ترتيب النتائج',
    ocSkipped: 'من بياناتك', ocCvFail: 'تعذّرت قراءة السيرة.', ocNoKeywords: 'لم نجد مسميات. اختر أنواع الوظائف.', ocKwDone: '{n} كلمات · {ex}',
    ocFetchProgress: '{done}/{total} شركة', ocFetchDone: '{n} وظيفة · {b} شركة', ocFetchFail: 'تعذّر الوصول إلى صفحات الشركات. تحقّق من الاتصال.', ocRetry: 'إعادة المحاولة',
    ocWidened: '{place} + {country} + {remote}',
    wzConfirm: 'بياناتك', wzName: 'الاسم الكامل', wzPhone: 'الجوال', wzEmail: 'البريد', wzJobs: 'أنواع الوظائف', wzNeedName: 'اكتب اسمك.',
    homeHello: 'أهلًا {name}', homeHelloAnon: 'أهلًا بك', detailsNeed: 'أضف الجوال والبريد لتعبئة النماذج بضغطة.', detailsBtn: 'إضافة',
    bigFill: 'عبّئ هذه الصفحة', bigFillSub: 'يعبّئ نموذج التقديم المفتوح، وأنت تراجع وترسل.', bigFind: 'وظائف لك', bigTrack: 'طلباتي', bigTrackSub: '{n} · {d} مستحقة',
    autoStep: 'عبّئ كل خطوة', autoStepTip: 'في النماذج متعددة الصفحات يعبّئ الحقول الجديدة بعد ضغطك «التالي». لا يضغط «التالي» ولا «إرسال».',
    autoStepOn: 'تعبئة كل خطوة: مفعّلة', autoStepOff: 'تعبئة كل خطوة: متوقفة', toastStep: 'عُبّئت {n} حقول جديدة – راجعها.',
    aiDrafts: 'مسودات إجابات', aiDraftsTip: 'مسودات بالذكاء الاصطناعي للأسئلة الطويلة، مظلّلة للمراجعة.', aiDraftsDone: 'أُضيفت {n} مسودات – راجعها.', aiDraftsNone: 'لا أسئلة مفتوحة هنا.', aiNone: 'فعّل الذكاء الاصطناعي من الإعدادات أولًا.',
    dashOpen: 'لوحة المتابعة',
    simpleJobsTitle: 'وظائف لك', simpleJobsEmpty: 'لم تبحث بعد.', moreBoards: 'مواقع أخرى', results: '{n} وظيفة', noResults: 'لا نتائج.',
    jobsSearchTitle: 'بحث', fetchJobs: 'ابحث', fetching: 'نبحث {done}/{total}…', liveHint: '{n} شركة', hideSenior: 'إخفاء القيادية', filterPh: 'تصفية', fetchErrors: '{n} تعذّر الوصول',
    keyword: 'الكلمة', location: 'المدينة', jadaratCopied: 'نُسخت الكلمة – الصقها في جدارات.',
    boardsTitle: 'صفحات الشركات', boardsHint: 'رابط صفحة Greenhouse أو Lever أو SmartRecruiters، أو provider:token', boardAdd: 'إضافة', boardAdded: 'أُضيفت ({n} وظيفة).', boardBad: 'الصفحة غير موجودة.', boardRemove: 'إزالة', boardsReset: 'إعادة القائمة',
    open: 'فتح', openPosting: 'الإعلان', saveTracker: 'حفظ', savedTracker: 'محفوظة', shareWa: 'واتساب', match: 'التطابق', viaSource: 'عبر {s}',
    applyKit: 'جهّز طلبي', applyKitShort: 'جهّز',
    kwTitle: 'الكلمات', kwSuggest: 'من سيرتي', kwAi: 'توسيع', kwAdd: 'إضافة', kwPlaceholder: 'مسمى وظيفي، مثل محاسب أو Data Analyst', kwActive: 'الكلمات المفعّلة',
    kwEmpty: 'لا كلمات بعد.', kwSuggested: 'أُضيفت {n}.', kwSynonyms: 'مرتبطة:', kwOnHint: 'اضغط للتفعيل أو الإيقاف.', locTitle: 'المدن', locCustom: 'أضف مدينة', kwAiNeed: 'فعّل الذكاء الاصطناعي من الإعدادات أولًا.',
    kwAiAdded: 'أُضيفت {n}.', srcCv: 'من السيرة', srcDictionary: 'القاموس', srcGraduate: 'للخريجين', srcAi: 'ذكاء اصطناعي', srcManual: 'أضفتها أنت', remove: 'إزالة',
    trTitle: 'طلباتي', trGoal: '{n} من {g} اليوم', trAddTitle: 'أضف وظيفة', trJobTitle: 'المسمى', trCompany: 'الشركة', trUrl: 'الرابط', trAddCurrent: 'من هذا التبويب', trAdd: 'إضافة',
    trDuplicate: 'محفوظة مسبقًا.', trAdded: 'حُفظت في طلباتي.', trEmpty: 'لا طلبات بعد.', all: 'الكل',
    stSaved: 'محفوظة', stApplied: 'تم التقديم', stInterview: 'مقابلة', stOffer: 'عرض', stRejected: 'مرفوضة', statusFor: 'حالة {role}',
    trNotes: 'ملاحظات', trFollow: 'المتابعة', trRemind: 'ذكّرني', trReminderSet: 'التذكير في {d}.', trDelete: 'حذف', trConfirmDelete: 'حذف هذه الوظيفة؟', dueNow: 'تابِع',
    trEmail: 'بريد', trSavedOn: 'حُفظت {d}', trAppliedOn: 'قُدّمت {d}', exportJson: 'تصدير JSON', exportCsv: 'تصدير CSV', importFile: 'استيراد', imported: 'استيراد: {a} جديدة · {s} موجودة',
    orTitle: 'المراسلة', orJob: 'الوظيفة', orManual: 'بدون', orCompany: 'الشركة', orRole: 'الوظيفة', orRecipient: 'المستلم', orEmail: 'البريد',
    orTemplate: 'القالب', tplApplication: 'تقديم', tplFollowup: 'متابعة', tplThankyou: 'شكر', tplNetworking: 'تواصل',
    orLang: 'اللغة', orSubject: 'الموضوع', orBody: 'الرسالة', orGmail: 'افتح في Gmail', orMailto: 'تطبيق البريد', orCopy: 'نسخ', orCopied: 'تم النسخ.',
    orAiCover: 'خطاب بالذكاء الاصطناعي', orAiWorking: 'جارٍ الكتابة…', orSendNote: 'تُفتح مسودة، وأنت تضغط إرسال.',
    orSummaryTitle: 'ملخص اليوم', orMyWa: 'رقم واتساب (اختياري)', orSummaryBtn: 'مشاركة', orUseAsCover: 'اعتمده خطابًا', orCoverSaved: 'حُفظ خطابًا للتقديم.',
    profileTitle: 'ملفي', cvTitle: 'سيرتك الذاتية', cvDrop: 'استبدال · PDF أو DOCX أو TXT', cvParsing: 'جارٍ القراءة…', cvParsed: 'وجدنا {n} حقول', cvError: 'تعذّرت قراءة الملف: {e}',
    completeness: '{n}%', saved: 'حُفظ', save: 'حفظ', contact: 'التواصل',
    fName: 'الاسم الكامل', fFirst: 'الاسم الأول', fLast: 'اسم العائلة', fEmail: 'البريد', fPhone: 'الجوال', fCity: 'المدينة', fCountry: 'الدولة',
    fNationality: 'الجنسية', fIdType: 'نوع الهوية', fNotice: 'فترة الإشعار', fSalary: 'الراتب (ريال/شهر)', fRelocate: 'الانتقال',
    fGender: 'الجنس', fUniversity: 'الجامعة', fDegree: 'التخصص', fGradYear: 'سنة التخرج', fGpa: 'المعدل', fLinkedin: 'LinkedIn', fGithub: 'GitHub',
    fPortfolio: 'الموقع', fSkills: 'المهارات', fExperience: 'الخبرات', fEducation: 'تفاصيل التعليم', fSummary: 'النبذة', fCover: 'خطاب التقديم', fCoverGen: 'استخدم القالب',
    gcc: 'بيانات خليجية', links: 'الروابط', education: 'التعليم', more: 'المهارات والخبرات',
    optNone: '—', optYes: 'نعم', optNo: 'لا', optMale: 'ذكر', optFemale: 'أنثى', optPreferNot: 'أفضّل عدم الإجابة',
    idSaudi: 'هوية وطنية سعودية', idIqamaT: 'إقامة (قابلة للنقل)', idIqamaNT: 'إقامة (غير قابلة للنقل)', idGcc: 'هوية خليجية', idVisa: 'تأشيرة زيارة / جواز', idOther: 'أخرى',
    nImmediate: 'فورًا', n2w: 'أسبوعان', n1m: 'شهر', n2m: 'شهران', n3m: '3 أشهر',
    aiSummaryBtn: 'أعد صياغة النبذة', aiTranslateBtn: 'ترجمة',
    ansTitle: 'الإجابات', ansHint: 'تُستخدم عندما يسأل نموذج سؤالًا مشابهًا، بالعربية أو الإنجليزية.', ansQ: 'السؤال', ansA: 'الإجابة', ansAdd: 'حفظ الإجابة', ansAi: 'اكتب بالذكاء الاصطناعي',
    ansEmpty: 'لا إجابات محفوظة بعد.', ansSaved: 'حُفظت الإجابة.', ansUpdated: 'حُدّثت الإجابة.', ansRejected: 'لم تُحفظ – تبدو بيانات خاصة.', ansDelete: 'حذف', ansUses: 'استُخدمت {n}×',
    ansCapture: 'حفظ ما أكتبه', capAsk: 'اسألني أولًا', capAuto: 'دائمًا', capOff: 'أبدًا',
    kitTitle: 'الطلب', kitSaved: 'محفوظة · متابعة بعد {d} أيام', kitCover: 'خطاب التقديم', kitQs: 'إجابات الأسئلة', kitEmail: 'بريد المتابعة',
    kitImprove: 'تحسين', kitCopy: 'نسخ', kitCopyAll: 'نسخ الكل', kitCopied: 'تم النسخ', kitOpenJob: 'فتح الإعلان', kitApplied: 'سجّل أني قدّمت', kitAppliedDone: 'سُجّل التقديم.',
    kitSaveAnswer: 'حفظ الإجابة', kitDraft: 'مسودة ذكاء اصطناعي – راجعها', kitTemplate: 'قالب', kitFromSaved: 'إجابة محفوظة',
    stTitle: 'الإعدادات', stLanguage: 'اللغة', stTheme: 'المظهر', thSystem: 'النظام', thLight: 'فاتح', thDark: 'داكن', stSimple: 'افتح على الرئيسية',
    stApps: 'الطلبات', stGoal: 'الهدف اليومي', stReminder: 'المتابعة بعد (أيام)', stNudge: 'تنبيه يومي بوظائف جديدة', stNudgeNow: 'افحص الآن', nudgeResult: '{n} وظائف جديدة.',
    nudgeTitle: '{n} وظائف جديدة تناسبك', nudgeBody: 'افتح وظيفتي لرؤيتها.',
    stAutofill: 'التعبئة', stOverwrite: 'استبدال الحقول المعبّأة', stAts: 'Greenhouse وLever وWorkday وSmartRecruiters', stAtsBtn: 'سماح', stAtsOk: 'مسموح',
    stShortcutLabel: 'الاختصار', stShortcut: 'غيّره من chrome://extensions/shortcuts',
    stFreeAi: 'الذكاء الاصطناعي (اختياري)', aiChromeLabel: 'ذكاء Chrome المدمج', aiKeys: 'مفاتيح مجانية', aiKeyNote: 'المفاتيح تبقى في متصفحك وتُرسل للخدمة نفسها فقط.',
    aiKeyFor: 'مفتاح API', aiModelFor: 'النموذج', aiBaseFor: 'رابط الخدمة', aiGetKey: 'احصل على مفتاح', aiTestAll: 'اختبار', aiState: 'الحالة', aiOkFrom: 'يعمل ✓ ({p})', aiAllFail: 'لم تُجب أي خدمة: {e}', stAiFail: 'تعذّر الذكاء الاصطناعي: {e}',
    aiUsage: 'اليوم: {n}', aiCooling: 'في استراحة حتى {t}',
    aiStatus_available: 'جاهز', aiStatus_downloadable: 'يُنزَّل عند أول استخدام', aiStatus_downloading: 'جارٍ التنزيل…', aiStatus_unavailable: 'غير متاح', aiStatus_missing: 'غير متاح في هذا الإصدار', 'aiStatus_unsupported-language': 'الإنجليزية فقط',
    aiFree_free: 'مجاني', aiFree_trial: 'تجريبي', aiFree_paid: 'مدفوع', aiFree_unknown: 'مخصص',
    aiErr_rate: 'مشغول أو انتهت الحصة', aiErr_auth: 'المفتاح مرفوض', aiErr_server: 'الخدمة متوقفة', aiErr_timeout: 'بطيء جدًا', aiErr_network: 'غير متصل', aiErr_empty: 'إجابة فارغة', aiErr_bad: 'الطلب مرفوض', aiErr_error: 'خطأ',
    stData: 'البيانات', stBackup: 'النسخة الاحتياطية', stExportAll: 'تنزيل', stImportAll: 'استرجاع', stDeleteLabel: 'كل البيانات', stDeleteAll: 'حذف', stConfirmDelete: 'حذف ملفك وكلماتك وطلباتك وإعداداتك؟ لا يمكن التراجع.',
    stDeleted: 'حُذفت كل البيانات.', stRestored: 'استُرجعت النسخة.', stHelp: 'المساعدة', stPrivacyPolicy: 'الخصوصية', version: 'v{v}',
    fillDone: 'عُبّئت {n} حقول – راجعها ثم أرسل.', fillNone: 'لا حقول قابلة للتعبئة هنا.', fillBlocked: 'لا نعبّئ مواقع التوظيف (LinkedIn وIndeed وبيت وGulfTalent وNaukrigulf وجدارات). قدّم فيها بنفسك.',
    fillNoAccess: 'اسمح لوظيفتي بهذا الموقع أولًا.', fillGrant: 'اسمح بهذا الموقع', fillNoTab: 'افتح صفحة التقديم أولًا.', fillNoProfile: 'أضف ملفك أولًا.',
    toastFilled: 'عُبّئت {n} حقول – راجعها ثم أرسل.', notifTitle: 'تذكير بالمتابعة', notifBody: 'تابِع: {role} في {company}.',
    errGeneric: 'حدث خطأ: {e}', offline: 'أنت غير متصل.',
    dbTitle: 'لوحة المتابعة', dbOpenPanel: 'افتح اللوحة الجانبية', dbKpis: 'الأرقام الرئيسية', dbWelcomeTitle: 'يبدأ بحثك من اللوحة الجانبية.',
    kpiApplied: 'طلبات مقدّمة', kpiInterviews: 'مقابلات', kpiResponse: 'نسبة الرد', kpiDue: 'متابعات مستحقة',
    dbPipeline: 'مراحل الطلبات', dbTracked: '{n} وظيفة', dbMoved: 'نُقلت إلى «{s}».',
    dbFollow: 'المتابعات', dbDue: 'مستحقة', dbDueN: '{n} مستحقة', dbUpcoming: 'خلال 7 أيام', dbFollowOn: '{d}', dbWriteFollow: 'اكتب', dbSnooze: 'تأجيل 3 أيام', dbDone: 'تمت', dbFollowDone: 'تمت.',
    dbFollowEmpty: 'لا شيء مستحق.', dbWeekly: 'الطلبات أسبوعيًا', dbWeeklyTotal: '{n} خلال 8 أسابيع', dbWeeklyEmpty: 'لا طلبات بعد.', dbWeekOf: 'أسبوع {d}',
    dbMatches: 'أفضل الوظائف', dbMatchesAt: 'آخر بحث · {d}', dbMatchesEmpty: 'لم تبحث بعد.', dbMatchesAllSaved: 'كل أفضل الوظائف محفوظة.',
    dbAnswers: 'الإجابات', dbAnsSearch: 'ابحث في الإجابات', dbNoAnsMatch: 'لا تطابق.', dbAnsDeleted: 'حُذفت الإجابة.',
    dbData: 'البيانات', dbDataNote: 'كل شيء يبقى على هذا الجهاز. النسخ لا تتضمن مفاتيح الذكاء الاصطناعي.', dbExportLabel: 'تصدير', dbImportLabel: 'استيراد',
    dbExportBackup: 'نسخة احتياطية', dbExportCsv: 'الطلبات CSV', dbImportBackup: 'نسخة احتياطية', dbImportTracker: 'وظائف CSV/JSON', dbExported: 'تم التنزيل.',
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
