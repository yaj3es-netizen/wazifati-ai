// Wazifati AI – UI strings (English / Arabic) and DOM localisation helpers.
// Copy rules (v2.2): short and plain, no slogans, no dashes as punctuation. Arabic uses action nouns on buttons
// (تعبئة، حفظ، إرسال) and {g:masculine|feminine} tokens wherever a sentence speaks to the user, rendered for the user's
// gender, so slash forms never appear.

export const STRINGS = {
  en: {
    appName: 'Wazifati AI', menu: 'Menu', navLabel: 'Sections', langToggle: 'العربية', menuDark: 'Dark mode', menuLight: 'Light mode', help: 'Help', back: 'Back', refresh: 'Refresh',
    tabHome: 'Home', tabJobs: 'Jobs', tabTracker: 'Tracker', tabProfile: 'Profile', tabSettings: 'Settings', tabKeywords: 'Keywords', tabOutreach: 'Messages', tabAnswers: 'Answers',
    cancel: 'Cancel', close: 'Close', later: 'Later', send: 'Send', none: 'None', saved: 'Saved', save: 'Save', remove: 'Remove', deleted: 'Deleted', downloaded: 'Downloaded',
    checking: 'Checking…', today: 'Today', yesterday: 'Yesterday', daysAgo: '{n}d ago', daysAgo2: '2d ago', daysAgoFew: '{n}d ago', copyFailed: 'Copy didn’t work. Select the text and copy it.', open: 'Open',
    // first run
    ocTitle: 'Find jobs in your city', ocSub: 'Add your CV and pick a city.', ocCvDrop: 'Add your CV', ocCvHint: 'PDF, Word or text. It stays on this device.', ocLoc: 'City', ocGo: 'Find jobs',
    ocRestore: 'Restore a backup', wzNoCv: 'No CV?', wzSkip: 'Skip', gccCities: 'Gulf', ocOther: 'Other', remoteOnly: 'Remote only', remoteWord: 'Remote',
    ocNeedCv: 'Add your CV first.', ocNeedFamily: 'Pick at least one job type.',
    ocWorking: 'Finding your jobs', ocStageCv: 'Reading your CV', ocStageKw: 'Choosing search terms', ocStageFetch: 'Searching', ocStageRank: 'Sorting by match',
    ocSkipped: 'Using your details', ocCvFail: 'We couldn’t read this CV.', ocNoKeywords: 'No job titles found. Pick job types instead.', ocKwDone: '{n} terms, like {ex}',
    ocFetchDone: '{n} postings checked', ocFetchFail: 'No job source answered. Check your connection and try again.', ocRetry: 'Try again',
    wzConfirm: 'Your details', wzName: 'Full name', wzPhone: 'Mobile', wzEmail: 'Email', wzJobs: 'Job types', wzNeedName: 'Add your name.',
    restoreBad: 'That file isn’t a Wazifati backup.', stRestored: 'Backup restored.',
    // home
    homeHello: 'Hi {name}', homeHelloAnon: 'Welcome', detailsNeed: 'Add your phone and email so forms fill completely.', detailsBtn: 'Add',
    genderAsk: 'How should Arabic text address you?',
    bigFill: 'Fill this page', fillHintNone: 'Open a job application to fill it.', fillHintBoard: 'Apply on this site directly. Filling is off for job boards.', fillGrant: 'Enable on this site', filling: 'Filling…',
    autoStep: 'Fill each step', autoStepOn: 'Each new step will be filled.', autoStepOff: 'Step filling is off.', toastStep: '{n} new fields filled. Check them before you continue.',
    aiDrafts: 'Draft long answers', aiDraftsDone: '{n} drafts added. Read them before you submit.', aiDraftsNone: 'No open questions on this page.', aiNone: 'No AI set up yet.',
    pageJob: 'This page', bigFind: 'Jobs for you', bigTrack: 'Applications', bigTrackSub: '{n} · {d} to follow up', dashOpen: 'Dashboard',
    // jobs
    jobsTitle: 'Jobs', filters: 'Filters', filterPh: 'Filter these results', results: '{n} jobs', noResults: 'No matches with these filters.', noSearchYet: 'No search yet.', fetchJobs: 'Search',
    searchingProgress: 'Searching · companies {a}/{b} · LinkedIn {c}/{d}', last1: 'today', last3: 'last 3 days', last7: 'last 7 days', last15: 'last 15 days', last30: 'last 30 days', withNearby: '+ nearby', plusRemote: '+ remote',
    nearbyMore: '+{n} in {list}', newTag: 'New', hiringPost: 'Hiring post', salaryShort: 'Salary listed',
    fCityL: 'City', fDaysL: 'Posted', fLevelL: 'Level', fNearby: 'Nearby cities', fNearbyCities: 'Nearby: {list}', fRemote: 'Remote jobs open to Saudi/GCC',
    fExcludeL: 'Hide jobs with', fExcludePh: 'e.g. sales, night shift', fSourcesL: 'Sources', fApply: 'Show jobs', fAlert: 'Alert me',
    d1: 'Today', d3: '3 days', d7: '7 days', d15: '15 days', d30: '30 days', lvEntry: 'Entry', lvMid: 'Mid', lvSenior: 'Senior', lvAny: 'Any',
    srcBoards: 'Company sites', srcRemote: 'Remote boards', srcWeb: 'Web and social',
    alertsTitle: 'Alerts', alertsEmpty: 'No alerts yet.', alertSaved: 'Alert saved. We check every {h} hours.', alertExists: 'You already have this alert.', alertRemoved: 'Alert removed.', checkedAgo: 'checked {d}',
    alertNotifTitle: '{n} new jobs in {place}',
    kwEdit: 'Edit keywords', moreBoards: 'Search other sites', keyword: 'Keyword', location: 'City', jadaratCopied: 'Keyword copied. Paste it in Jadarat.',
    boardsTitle: 'Company boards', boardsHint: 'A Greenhouse, Lever, SmartRecruiters, Ashby, Workable or Recruitee link', boardAdd: 'Add', boardAdded: 'Added, {n} jobs.', boardBad: 'We couldn’t find jobs on that board.', boardHave: 'Already in your list.', boardRemove: 'Remove', boardsReset: 'Reset list', boardsResetDone: 'List reset.',
    saveTracker: 'Save', savedTracker: 'Saved', openPosting: 'Posting', shareWa: 'Share', match: 'Match', viaSource: 'From {s}', postedOn: 'posted {d}', alsoOn: 'also on {s}',
    applyKit: 'Prepare application', applyKitShort: 'Prepare', jvContact: 'Contact', salaryLine: 'Salary: {s}',
    dupAppliedOn: 'You applied to this on {d}.', dupSavedOn: 'Saved on {d}.', dupSaved: 'Saved. You applied to a similar role on {d}.',
    insGap: 'Keyword match', insPrep: 'Interview prep', gapLoading: 'Reading the job post…', gapNone: 'The post doesn’t list specific skills.', gapSummaryLine: 'You have {a} of {b} skills it mentions.',
    gapHave: 'On your CV', gapMissing: 'Missing', gapAddTip: 'Add to your skills if you have it', gapAdded: '{s} added to your skills.', gapTailor: 'Tailor my summary', gapUse: 'Use as my summary', summarySaved: 'Summary saved.',
    prepMore: 'More with AI',
    // keywords
    needKeyword: 'Type a job title first.', needJobTitle: 'Add the job title first.', needAnswer: 'Write the question and the answer first.', tabFilled: 'Filled from the open tab.',
    kwTitle: 'Keywords', kwSuggest: 'From my CV', kwAi: 'More ideas', kwAdd: 'Add', kwPlaceholder: 'Job title, e.g. محاسب or Data Analyst', kwActive: 'Searching for',
    kwEmpty: 'No keywords yet.', kwSuggested: '{n} added.', kwSynonyms: 'Related:', kwAiAdded: '{n} added.', srcCv: 'From your CV', srcDictionary: 'Suggested', srcGraduate: 'Graduate roles', srcAi: 'AI', srcManual: 'Added by you',
    // tracker
    trTitle: 'Tracker', trGoal: '{n}/{g} today', trAddTitle: 'Add a job', trJobTitle: 'Job title', trCompany: 'Company', trUrl: 'Link', trAddCurrent: 'Use current tab', trAdd: 'Add',
    trDuplicate: 'Already in your tracker.', trAdded: 'Saved to your tracker.', trEmpty: 'Nothing here yet.', all: 'All', noCompany: 'No company',
    stSaved: 'Saved', stApplied: 'Applied', stInterview: 'Interview', stOffer: 'Offer', stRejected: 'Closed', statusFor: 'Status of {role}',
    trNotes: 'Notes', trFollow: 'Follow up on', trRemind: 'Remind me', trReminderSet: 'We’ll remind you on {d}.', trDelete: 'Delete', trConfirmDelete: 'This job and its notes will be removed.', dueNow: 'Follow up',
    trEmail: 'Write', trSavedOn: 'Saved {d}', trAppliedOn: 'Applied {d}', exportJson: 'Export JSON', exportCsv: 'Export CSV', importFile: 'Import', imported: '{a} added, {s} already there', importBad: 'We couldn’t read that file.',
    // messages
    orTitle: 'Messages', orJob: 'Saved job', orManual: 'None', orCompany: 'Company', orRole: 'Role', orRecipient: 'Recipient name', orEmail: 'Email', orPhone: 'WhatsApp number',
    orTemplate: 'Template', tplApplication: 'Application', tplFollowup: 'Follow-up', tplThankyou: 'Thank you', tplNetworking: 'Introduction',
    orLang: 'Language', orSubject: 'Subject', orBody: 'Message', orAttach: 'Attach my CV', orMailto: 'Email app', orCopy: 'Copy', orAiCover: 'Write with AI', orAiWorking: 'Writing…',
    orSummaryTitle: 'Daily summary', orMyWa: 'Your WhatsApp number', orSummaryBtn: 'Share', orUseAsCover: 'Use as cover letter', orCoverSaved: 'Saved as your cover letter.',
    sendGmail: 'Send with Gmail', sendWa: 'Send on WhatsApp', sendConfirmGmail: 'Send this email?', sendConfirmWa: 'Send this WhatsApp message?', to: 'To', attachment: 'Attachment', noCvSaved: 'No CV file yet. Add it in Profile.',
    sending: 'Sending…', sentGmail: 'Email sent.', sentUnverified: 'Sent. You’ll find it in Gmail’s Sent folder.', sentWa: 'Message sent.', sendFailed: 'Not sent. {e}',
    needEmail: 'Add the recipient’s email.', needPhone: 'Add a valid mobile number.',
    sendErr_signin: 'Sign in to Gmail in this browser first.', sendErr_invalid: 'This number isn’t on WhatsApp.', sendErr_timeout: 'It took too long. Try again.', sendErr_number: 'Check the number.', sendErr_to: 'Check the email address.',
    'sendErr_attach-timeout': 'The CV didn’t finish uploading.', 'sendErr_no-compose': 'Gmail didn’t open the message window.', 'sendErr_no-send': 'Gmail’s Send button wasn’t found.', sendErr_gmail: 'Gmail showed an error.', sendErr_empty: 'The message is empty.',
    waLink: 'Link', waOpen: 'Open', waLinkTitle: 'Link WhatsApp once', waLinkText: 'Open the WhatsApp tab and scan the QR code with your phone (Settings, Linked devices). Then send again.', waShowQr: 'Show QR code', waLinkedSend: 'Send now',
    wa_none: 'Not linked', wa_loading: 'Loading', wa_qr: 'Scan to link', wa_ready: 'Linked',
    gmCheck: 'Check', gmSignIn: 'Sign in', gm_ready: 'Signed in', gm_signin: 'Not signed in', gm_unknown: 'Unknown', gmNeedSignIn: 'Sign in to Gmail in this browser, then send again.',
    // profile
    profileTitle: 'Profile', cvTitle: 'Your CV', cvDrop: 'Replace: PDF, Word or text', cvParsing: 'Reading…', cvParsed: '{n} details found', cvError: 'We couldn’t read this file. Try a PDF or Word file.', cvNoText: 'No text found. The file may be a scanned image.',
    completeness: '{n}%', contact: 'Contact', genderAuto: 'Detected from your CV. Change it if it’s wrong.',
    fName: 'Full name', fFirst: 'First name', fLast: 'Last name', fEmail: 'Email', fPhone: 'Mobile', fCity: 'City', fCountry: 'Country',
    fNationality: 'Nationality', fIdType: 'ID type', fNotice: 'Notice period', fSalary: 'Expected salary (SAR/month)', fRelocate: 'Open to relocating',
    fGender: 'Gender', fUniversity: 'University', fDegree: 'Degree', fGradYear: 'Graduation year', fGpa: 'GPA', fLinkedin: 'LinkedIn', fGithub: 'GitHub',
    fPortfolio: 'Website', fSkills: 'Skills', fExperience: 'Experience', fEducation: 'Education details', fSummary: 'Summary', fCover: 'Cover letter', fCoverGen: 'Use template',
    gcc: 'Work details', links: 'Links', education: 'Education', more: 'Skills and experience',
    optNone: 'Not set', optYes: 'Yes', optNo: 'No', optMale: 'Male', optFemale: 'Female',
    idSaudi: 'Saudi national ID', idIqamaT: 'Iqama (transferable)', idIqamaNT: 'Iqama (not transferable)', idGcc: 'GCC national ID', idVisa: 'Visit visa or passport', idOther: 'Other',
    nImmediate: 'Right away', n2w: '2 weeks', n1m: '1 month', n2m: '2 months', n3m: '3 months',
    aiSummaryBtn: 'Improve summary', aiTranslateBtn: 'Translate',
    // answers
    ansTitle: 'Saved answers', ansQ: 'Question', ansA: 'Answer', ansAdd: 'Save answer', ansAi: 'Write with AI', ansNeedQ: 'Type the question first.',
    ansEmpty: 'No saved answers yet.', ansSaved: 'Answer saved.', ansUpdated: 'Answer updated.', ansRejected: 'Not saved. It looks like private data.', ansDelete: 'Delete', ansUses: 'Used {n} times',
    ansCapture: 'Save answers I type in forms', capAsk: 'Ask me', capAuto: 'Always', capOff: 'Never',
    // kit
    kitTitle: 'Application', kitSaved: 'Saved. We’ll remind you to follow up in {d} days.', kitCover: 'Cover letter', kitQs: 'Common questions', kitEmail: 'Email to the employer',
    kitImprove: 'Improve', kitCopy: 'Copy', kitCopyAll: 'Copy all', kitCopied: 'Copied', kitOpenJob: 'Open posting', kitApplied: 'Mark as applied', kitAppliedDone: 'Marked as applied.',
    kitSaveAnswer: 'Save answer', kitDraft: 'AI draft. Read it before you use it.', kitTemplate: 'Template', kitFromSaved: 'Your saved answer',
    // settings
    stTitle: 'Settings', stLanguage: 'Language', stTheme: 'Theme', thSystem: 'System', thLight: 'Light', thDark: 'Dark',
    stAi: 'AI', aiKeyL: 'API key', aiKeyPh: 'Paste an API key', aiKeySave: 'Save', aiKeyRemove: 'Remove key', aiKeyGet: 'Get a free key', aiKeyEmpty: 'Paste a key first.',
    aiKeyChecking: 'Checking {p}…', aiKeyOk: '{p} · {m}', aiKeySaved: 'Key saved.', aiKeyRemoved: 'Key removed.',
    aiKey_format: 'This doesn’t look like an API key.', aiKey_rejected: 'The provider didn’t accept this key.', aiKey_network: 'We couldn’t reach the provider. Check your connection.',
    aiKeyGetTitle: 'Free API keys', aiKeyGetText: 'Any of these has a free tier. Create a key, copy it, and paste it here.',
    aiNeedTitle: 'Add an API key', aiNeedText: 'Paste one API key in Settings to write cover letters, answers and summaries.', aiNeedGo: 'Open Settings',
    stAdvanced: 'Advanced', aiChromeLabel: 'Chrome built-in AI (English)', aiKeyFor: 'API key', aiModelFor: 'Model', aiBaseFor: 'Base URL', aiTestAll: 'Test', aiOkFrom: 'Working ({p})', aiAllFail: 'No provider answered: {e}', stAiFail: 'AI didn’t answer: {e}', aiUsage: 'Today: {n}',
    aiStatus_available: 'Ready on this device', aiStatus_downloadable: 'Downloads on first use', aiStatus_downloading: 'Downloading…', aiStatus_unavailable: 'Not available on this device', aiStatus_missing: 'Not available in this Chrome', 'aiStatus_unsupported-language': 'English only',
    aiErr_rate: 'busy or out of quota', aiErr_auth: 'key not accepted', aiErr_server: 'service down', aiErr_timeout: 'too slow', aiErr_network: 'offline', aiErr_empty: 'empty answer', aiErr_bad: 'request not accepted', aiErr_error: 'error',
    stAlerts: 'Alerts', stNudge: 'New job alerts', stEvery: 'Check every', every6: '6 hours', every12: '12 hours', every24: 'Day', stNudgeNow: 'Check now',
    nudgeResult: '{n} new jobs.', nudgeNone: 'No new jobs since the last check.', lastChecked: 'Last checked {d}', checkFailed: 'Check didn’t finish. Try again.', alertsOn: 'Alerts on.', alertsOff: 'Alerts off.',
    stApps: 'Applications', stGoal: 'Daily goal', stReminder: 'Follow up after (days)', stOverwrite: 'Replace filled fields',
    stData: 'Your data', stBackup: 'Backup', stExportAll: 'Download', stImportAll: 'Restore', stDeleteLabel: 'All data', stDeleteAll: 'Delete everything', stConfirmDelete: 'Your profile, CV, tracker and settings will be deleted from this browser. This can’t be undone.',
    stDeleted: 'Everything was deleted.', stHelp: 'Help', stPrivacyPolicy: 'Privacy', version: 'Version {v}',
    // fill + notifications
    fillDone: '{n} fields filled. Check them, then submit.', fillNone: 'No form fields found on this page.', fillBlocked: 'Filling is off for job boards. Apply on the site directly.',
    fillNoAccess: 'Wazifati can’t open this page.', fillNoProfile: 'Add your details in Profile first.',
    toastFilled: '{n} fields filled. Check them, then submit.', notifTitle: 'Time to follow up', notifBody: '{role} at {company}',
    savedNotif: 'Saved to Wazifati', errGeneric: 'Something went wrong. {e}', offline: 'You’re offline.',
    // tour
    tourMenu: 'Quick tour', tourNext: 'Next', tourSkip: 'Skip', tourDone: 'Done', tourStepN: '{n} of {total}',
    tour1T: 'Your matches', tour1B: 'Jobs in your city from company sites, LinkedIn and the web, newest and closest match first.',
    tour2T: 'Filters', tour2B: 'Change the city, add nearby cities or remote work, and choose how recent.',
    tour3T: 'Open a job', tour3B: 'See which of your skills it asks for, practice interview questions and get your application ready.',
    tour4T: 'Track and follow up', tour4B: 'Saved and applied jobs live here, with reminders and messages by Gmail or WhatsApp.',
    tour5T: 'Optional AI', tour5B: 'Paste one API key to write cover letters and answers. Everything else works without it.',
    // dashboard
    dbTitle: 'Dashboard', dbOpenPanel: 'Open side panel', dbKpis: 'Key numbers', dbWelcomeTitle: 'Start your search from the side panel.',
    kpiApplied: 'Applications', kpiInterviews: 'Interviews', kpiResponse: 'Response rate', kpiDue: 'Follow-ups due',
    dbPipeline: 'Pipeline', dbTracked: '{n} jobs', dbMoved: 'Moved to {s}.',
    dbFollow: 'Follow-ups', dbDue: 'Due now', dbDueN: '{n} due', dbUpcoming: 'Next 7 days', dbFollowOn: '{d}', dbWriteFollow: 'Write', dbSnooze: 'In 3 days', dbDone: 'Done', dbFollowDone: 'Marked done.',
    dbFollowEmpty: 'Nothing to follow up on.', dbWeekly: 'Applications per week', dbWeeklyTotal: '{n} in 8 weeks', dbWeeklyEmpty: 'No applications yet.', dbWeekOf: 'Week of {d}',
    dbMatches: 'Top matches', dbMatchesAt: 'From your search on {d}', dbMatchesEmpty: 'No search yet.', dbMatchesAllSaved: 'All your top matches are saved.',
    dbAnswers: 'Answers', dbAnsSearch: 'Search answers', dbNoAnsMatch: 'No match.', dbAnsDeleted: 'Answer deleted.',
    dbData: 'Data', dbDataNote: 'Everything stays in this browser. Backups never include your API key.', dbExportLabel: 'Export', dbImportLabel: 'Import',
    dbExportBackup: 'Backup', dbExportCsv: 'Tracker (CSV)', dbImportBackup: 'Backup', dbImportTracker: 'Jobs (CSV or JSON)', dbExported: 'Downloaded.', restoreTip: 'A Wazifati or Fursa backup file (.json)',
  },
  ar: {
    appName: 'وظيفتي', menu: 'القائمة', navLabel: 'الأقسام', langToggle: 'English', menuDark: 'الوضع الداكن', menuLight: 'الوضع الفاتح', help: 'المساعدة', back: 'رجوع', refresh: 'تحديث',
    tabHome: 'الرئيسية', tabJobs: 'الوظائف', tabTracker: 'طلباتي', tabProfile: 'ملفي', tabSettings: 'الإعدادات', tabKeywords: 'كلمات البحث', tabOutreach: 'الرسائل', tabAnswers: 'الإجابات',
    cancel: 'إلغاء', close: 'إغلاق', later: 'لاحقًا', send: 'إرسال', none: 'لا يوجد', saved: 'تم الحفظ', save: 'حفظ', remove: 'إزالة', deleted: 'تم الحذف', downloaded: 'تم التنزيل',
    checking: 'جارٍ التحقق…', today: 'اليوم', yesterday: 'أمس', daysAgo: 'قبل {n} يومًا', daysAgo2: 'قبل يومين', daysAgoFew: 'قبل {n} أيام', copyFailed: 'تعذّر النسخ. {g:حدّد|حدّدي} النص {g:وانسخه|وانسخيه}.', open: 'فتح',
    ocTitle: 'وظائف في مدينتك', ocSub: '{g:أضف|أضيفي} سيرتك {g:واختر|واختاري} مدينتك.', ocCvDrop: 'إضافة السيرة الذاتية', ocCvHint: 'PDF أو Word أو نص. تبقى على هذا الجهاز.', ocLoc: 'المدينة', ocGo: 'البحث عن وظائف',
    ocRestore: 'استعادة نسخة احتياطية', wzNoCv: 'لا توجد سيرة؟', wzSkip: 'تخطٍّ', gccCities: 'الخليج', ocOther: 'أخرى', remoteOnly: 'عن بعد فقط', remoteWord: 'عن بعد',
    ocNeedCv: '{g:أضف|أضيفي} سيرتك أولًا.', ocNeedFamily: '{g:اختر|اختاري} نوع وظيفة واحدًا على الأقل.',
    ocWorking: 'نبحث لك عن وظائف', ocStageCv: 'قراءة السيرة', ocStageKw: 'اختيار كلمات البحث', ocStageFetch: 'البحث', ocStageRank: 'الترتيب حسب التطابق',
    ocSkipped: 'باستخدام بياناتك', ocCvFail: 'تعذّرت قراءة هذه السيرة.', ocNoKeywords: 'لم نجد مسميات وظيفية. {g:اختر|اختاري} أنواع الوظائف بدلًا من ذلك.', ocKwDone: '{n} كلمة، مثل {ex}',
    ocFetchDone: 'فحصنا {n} إعلانًا', ocFetchFail: 'لم يستجب أي مصدر. {g:تحقق|تحققي} من الاتصال {g:وحاول|وحاولي} مرة أخرى.', ocRetry: 'إعادة المحاولة',
    wzConfirm: 'بياناتك', wzName: 'الاسم الكامل', wzPhone: 'الجوال', wzEmail: 'البريد الإلكتروني', wzJobs: 'أنواع الوظائف', wzNeedName: '{g:أضف|أضيفي} اسمك.',
    restoreBad: 'هذا الملف ليس نسخة احتياطية من وظيفتي.', stRestored: 'تمت استعادة النسخة.',
    homeHello: 'أهلًا {name}', homeHelloAnon: 'أهلًا بك', detailsNeed: '{g:أضف|أضيفي} جوالك وبريدك لتكتمل تعبئة النماذج.', detailsBtn: 'إضافة',
    genderAsk: 'كيف نخاطبك في النصوص العربية؟',
    bigFill: 'تعبئة هذه الصفحة', fillHintNone: '{g:افتح|افتحي} نموذج تقديم لتعبئته.', fillHintBoard: 'التعبئة متوقفة في مواقع التوظيف. {g:قدّم|قدّمي} من الموقع مباشرة.', fillGrant: 'تفعيل على هذا الموقع', filling: 'جارٍ التعبئة…',
    autoStep: 'تعبئة كل خطوة', autoStepOn: 'ستُعبّأ كل خطوة جديدة.', autoStepOff: 'توقفت تعبئة الخطوات.', toastStep: 'عُبّئ {n} حقلًا جديدًا. {g:راجعها|راجعيها} قبل المتابعة.',
    aiDrafts: 'مسودات للإجابات الطويلة', aiDraftsDone: 'أُضيفت {n} مسودة. {g:اقرأها|اقرئيها} قبل الإرسال.', aiDraftsNone: 'لا توجد أسئلة مفتوحة في هذه الصفحة.', aiNone: 'لم يُضبط الذكاء الاصطناعي بعد.',
    pageJob: 'هذه الصفحة', bigFind: 'وظائف لك', bigTrack: 'طلباتي', bigTrackSub: '{n} · {d} للمتابعة', dashOpen: 'لوحة المتابعة',
    jobsTitle: 'الوظائف', filters: 'التصفية', filterPh: 'تصفية هذه النتائج', results: '{n} وظيفة', noResults: 'لا توجد نتائج بهذه الإعدادات.', noSearchYet: 'لم تبحث بعد.', fetchJobs: 'بحث',
    searchingProgress: 'جارٍ البحث · الشركات {a}/{b} · LinkedIn {c}/{d}', last1: 'اليوم', last3: 'آخر 3 أيام', last7: 'آخر 7 أيام', last15: 'آخر 15 يومًا', last30: 'آخر 30 يومًا', withNearby: 'ومحيطها', plusRemote: 'وعن بعد',
    nearbyMore: '+{n} في {list}', newTag: 'جديد', hiringPost: 'منشور توظيف', salaryShort: 'الراتب مذكور',
    fCityL: 'المدينة', fDaysL: 'تاريخ النشر', fLevelL: 'المستوى', fNearby: 'المدن القريبة', fNearbyCities: 'القريبة: {list}', fRemote: 'وظائف عن بعد متاحة للسعودية والخليج',
    fExcludeL: 'إخفاء الوظائف التي تحتوي', fExcludePh: 'مثل: مبيعات، دوام ليلي', fSourcesL: 'المصادر', fApply: 'عرض الوظائف', fAlert: 'تنبيهي',
    d1: 'اليوم', d3: '3 أيام', d7: '7 أيام', d15: '15 يومًا', d30: '30 يومًا', lvEntry: 'مبتدئ', lvMid: 'متوسط', lvSenior: 'خبير', lvAny: 'الكل',
    srcBoards: 'مواقع الشركات', srcRemote: 'مواقع العمل عن بعد', srcWeb: 'الويب والتواصل الاجتماعي',
    alertsTitle: 'التنبيهات', alertsEmpty: 'لا توجد تنبيهات بعد.', alertSaved: 'حُفظ التنبيه. نتحقق كل {h} ساعة.', alertExists: 'هذا التنبيه موجود.', alertRemoved: 'أُزيل التنبيه.', checkedAgo: 'آخر تحقق {d}',
    alertNotifTitle: '{n} وظيفة جديدة في {place}',
    kwEdit: 'تعديل كلمات البحث', moreBoards: 'البحث في مواقع أخرى', keyword: 'الكلمة', location: 'المدينة', jadaratCopied: 'نُسخت الكلمة. {g:الصقها|الصقيها} في جدارات.',
    boardsTitle: 'لوحات الشركات', boardsHint: 'رابط لوحة Greenhouse أو Lever أو SmartRecruiters أو Ashby أو Workable أو Recruitee', boardAdd: 'إضافة', boardAdded: 'أُضيفت، {n} وظيفة.', boardBad: 'لم نجد وظائف في هذه اللوحة.', boardHave: 'موجودة في قائمتك.', boardRemove: 'إزالة', boardsReset: 'إعادة القائمة', boardsResetDone: 'أُعيدت القائمة.',
    saveTracker: 'حفظ', savedTracker: 'محفوظة', openPosting: 'الإعلان', shareWa: 'مشاركة', match: 'التطابق', viaSource: 'من {s}', postedOn: 'نُشرت {d}', alsoOn: 'وعلى {s}',
    applyKit: 'تجهيز الطلب', applyKitShort: 'تجهيز', jvContact: 'تواصل', salaryLine: 'الراتب: {s}',
    dupAppliedOn: 'سبق أن {g:تقدّمت|تقدّمتِ} لهذه الوظيفة في {d}.', dupSavedOn: 'محفوظة في {d}.', dupSaved: 'تم الحفظ. سبق أن {g:تقدّمت|تقدّمتِ} لوظيفة مشابهة في {d}.',
    insGap: 'تطابق المهارات', insPrep: 'الاستعداد للمقابلة', gapLoading: 'نقرأ إعلان الوظيفة…', gapNone: 'الإعلان لا يذكر مهارات محددة.', gapSummaryLine: 'لديك {a} من {b} مهارات يذكرها الإعلان.',
    gapHave: 'في سيرتك', gapMissing: 'غير موجودة', gapAddTip: '{g:أضفها|أضيفيها} إلى مهاراتك إن كانت لديك', gapAdded: 'أُضيفت {s} إلى مهاراتك.', gapTailor: 'نبذة تناسب هذه الوظيفة', gapUse: 'استخدام هذه النبذة', summarySaved: 'حُفظت النبذة.',
    prepMore: 'المزيد بالذكاء الاصطناعي',
    needKeyword: '{g:اكتب|اكتبي} مسمى وظيفيًا أولًا.', needJobTitle: '{g:أضف|أضيفي} المسمى الوظيفي أولًا.', needAnswer: '{g:اكتب|اكتبي} السؤال والإجابة أولًا.', tabFilled: 'عُبّئت من التبويب المفتوح.',
    kwTitle: 'كلمات البحث', kwSuggest: 'من سيرتي', kwAi: 'أفكار أخرى', kwAdd: 'إضافة', kwPlaceholder: 'مسمى وظيفي، مثل: محاسب أو Data Analyst', kwActive: 'نبحث عن',
    kwEmpty: 'لا توجد كلمات بحث بعد.', kwSuggested: 'أُضيفت {n}.', kwSynonyms: 'مرتبطة:', kwAiAdded: 'أُضيفت {n}.', srcCv: 'من سيرتك', srcDictionary: 'مقترحة', srcGraduate: 'وظائف الخريجين', srcAi: 'ذكاء اصطناعي', srcManual: '{g:أضفتها|أضفتِها} بنفسك',
    trTitle: 'طلباتي', trGoal: '{n}/{g} اليوم', trAddTitle: 'إضافة وظيفة', trJobTitle: 'المسمى الوظيفي', trCompany: 'الشركة', trUrl: 'الرابط', trAddCurrent: 'من التبويب الحالي', trAdd: 'إضافة',
    trDuplicate: 'موجودة في طلباتك.', trAdded: 'حُفظت في طلباتك.', trEmpty: 'لا شيء هنا بعد.', all: 'الكل', noCompany: 'بلا شركة',
    stSaved: 'محفوظة', stApplied: 'تم التقديم', stInterview: 'مقابلة', stOffer: 'عرض', stRejected: 'مغلقة', statusFor: 'حالة {role}',
    trNotes: 'ملاحظات', trFollow: 'المتابعة في', trRemind: 'ذكّرني', trReminderSet: 'سنذكّرك في {d}.', trDelete: 'حذف', trConfirmDelete: 'ستُحذف هذه الوظيفة وملاحظاتها.', dueNow: 'متابعة',
    trEmail: 'كتابة رسالة', trSavedOn: 'حُفظت {d}', trAppliedOn: 'قُدّمت {d}', exportJson: 'تصدير JSON', exportCsv: 'تصدير CSV', importFile: 'استيراد', imported: 'أُضيفت {a}، و{s} موجودة مسبقًا', importBad: 'تعذّرت قراءة الملف.',
    orTitle: 'الرسائل', orJob: 'وظيفة محفوظة', orManual: 'بلا وظيفة', orCompany: 'الشركة', orRole: 'المسمى الوظيفي', orRecipient: 'اسم المستلم', orEmail: 'البريد الإلكتروني', orPhone: 'رقم واتساب',
    orTemplate: 'القالب', tplApplication: 'تقديم', tplFollowup: 'متابعة', tplThankyou: 'شكر', tplNetworking: 'تعريف',
    orLang: 'اللغة', orSubject: 'الموضوع', orBody: 'الرسالة', orAttach: 'إرفاق سيرتي', orMailto: 'تطبيق البريد', orCopy: 'نسخ', orAiCover: 'كتابة بالذكاء الاصطناعي', orAiWorking: 'جارٍ الكتابة…',
    orSummaryTitle: 'ملخص اليوم', orMyWa: 'رقم واتساب الخاص بك', orSummaryBtn: 'مشاركة', orUseAsCover: 'استخدامها خطابَ تقديم', orCoverSaved: 'حُفظ خطاب التقديم.',
    sendGmail: 'إرسال عبر Gmail', sendWa: 'إرسال عبر واتساب', sendConfirmGmail: 'إرسال هذا البريد؟', sendConfirmWa: 'إرسال رسالة واتساب هذه؟', to: 'إلى', attachment: 'المرفق', noCvSaved: 'لا يوجد ملف سيرة بعد. {g:أضفه|أضيفيه} من ملفي.',
    sending: 'جارٍ الإرسال…', sentGmail: 'أُرسل البريد.', sentUnverified: 'أُرسل. {g:ستجده|ستجدينه} في البريد المرسل في Gmail.', sentWa: 'أُرسلت الرسالة.', sendFailed: 'لم يُرسل. {e}',
    needEmail: '{g:أضف|أضيفي} بريد المستلم.', needPhone: '{g:أضف|أضيفي} رقم جوال صحيحًا.',
    sendErr_signin: '{g:سجّل|سجّلي} الدخول إلى Gmail في هذا المتصفح أولًا.', sendErr_invalid: 'هذا الرقم غير مسجل في واتساب.', sendErr_timeout: 'استغرق وقتًا طويلًا. {g:حاول|حاولي} مرة أخرى.', sendErr_number: '{g:تحقق|تحققي} من الرقم.', sendErr_to: '{g:تحقق|تحققي} من البريد.',
    'sendErr_attach-timeout': 'لم يكتمل رفع السيرة.', 'sendErr_no-compose': 'لم تفتح نافذة الرسالة في Gmail.', 'sendErr_no-send': 'لم نجد زر الإرسال في Gmail.', sendErr_gmail: 'ظهرت رسالة خطأ في Gmail.', sendErr_empty: 'الرسالة فارغة.',
    waLink: 'ربط', waOpen: 'فتح', waLinkTitle: 'ربط واتساب مرة واحدة', waLinkText: '{g:افتح|افتحي} تبويب واتساب {g:وامسح|وامسحي} رمز QR من جوالك (الإعدادات، الأجهزة المرتبطة)، ثم {g:أرسل|أرسلي} مرة أخرى.', waShowQr: 'عرض رمز QR', waLinkedSend: 'إرسال الآن',
    wa_none: 'غير مربوط', wa_loading: 'جارٍ التحميل', wa_qr: 'مسح الرمز للربط', wa_ready: 'مربوط',
    gmCheck: 'فحص', gmSignIn: 'تسجيل الدخول', gm_ready: 'تم تسجيل الدخول', gm_signin: 'لم يُسجَّل الدخول', gm_unknown: 'غير معروف', gmNeedSignIn: '{g:سجّل|سجّلي} الدخول إلى Gmail في هذا المتصفح، ثم {g:أرسل|أرسلي} مرة أخرى.',
    profileTitle: 'ملفي', cvTitle: 'سيرتك الذاتية', cvDrop: 'استبدال: PDF أو Word أو نص', cvParsing: 'جارٍ القراءة…', cvParsed: 'وجدنا {n} معلومة', cvError: 'تعذّرت قراءة الملف. {g:جرّب|جرّبي} ملف PDF أو Word.', cvNoText: 'لم نجد نصًا. قد يكون الملف صورة ممسوحة.',
    completeness: '{n}%', contact: 'التواصل', genderAuto: 'حدّدناه من سيرتك. {g:غيّره|غيّريه} إن كان خطأ.',
    fName: 'الاسم الكامل', fFirst: 'الاسم الأول', fLast: 'اسم العائلة', fEmail: 'البريد الإلكتروني', fPhone: 'الجوال', fCity: 'المدينة', fCountry: 'الدولة',
    fNationality: 'الجنسية', fIdType: 'نوع الهوية', fNotice: 'فترة الإشعار', fSalary: 'الراتب المتوقع (ريال/شهر)', fRelocate: 'الانتقال لمدينة أخرى',
    fGender: 'الجنس', fUniversity: 'الجامعة', fDegree: 'المؤهل', fGradYear: 'سنة التخرج', fGpa: 'المعدل', fLinkedin: 'LinkedIn', fGithub: 'GitHub',
    fPortfolio: 'الموقع الشخصي', fSkills: 'المهارات', fExperience: 'الخبرات', fEducation: 'تفاصيل التعليم', fSummary: 'النبذة', fCover: 'خطاب التقديم', fCoverGen: 'استخدام القالب',
    gcc: 'بيانات العمل', links: 'الروابط', education: 'التعليم', more: 'المهارات والخبرات',
    optNone: 'غير محدد', optYes: 'نعم', optNo: 'لا', optMale: 'ذكر', optFemale: 'أنثى',
    idSaudi: 'هوية وطنية', idIqamaT: 'إقامة قابلة للنقل', idIqamaNT: 'إقامة غير قابلة للنقل', idGcc: 'هوية خليجية', idVisa: 'تأشيرة زيارة أو جواز', idOther: 'أخرى',
    nImmediate: 'فورًا', n2w: 'أسبوعان', n1m: 'شهر', n2m: 'شهران', n3m: '3 أشهر',
    aiSummaryBtn: 'تحسين النبذة', aiTranslateBtn: 'ترجمة',
    ansTitle: 'الإجابات المحفوظة', ansQ: 'السؤال', ansA: 'الإجابة', ansAdd: 'حفظ الإجابة', ansAi: 'كتابة بالذكاء الاصطناعي', ansNeedQ: '{g:اكتب|اكتبي} السؤال أولًا.',
    ansEmpty: 'لا توجد إجابات محفوظة بعد.', ansSaved: 'حُفظت الإجابة.', ansUpdated: 'حُدّثت الإجابة.', ansRejected: 'لم تُحفظ لأنها تبدو بيانات خاصة.', ansDelete: 'حذف', ansUses: 'استُخدمت {n} مرة',
    ansCapture: 'حفظ ما أكتبه في النماذج', capAsk: 'اسألني', capAuto: 'دائمًا', capOff: 'أبدًا',
    kitTitle: 'الطلب', kitSaved: 'حُفظت. سنذكّرك بالمتابعة بعد {d} أيام.', kitCover: 'خطاب التقديم', kitQs: 'أسئلة شائعة', kitEmail: 'بريد إلى جهة العمل',
    kitImprove: 'تحسين', kitCopy: 'نسخ', kitCopyAll: 'نسخ الكل', kitCopied: 'تم النسخ', kitOpenJob: 'فتح الإعلان', kitApplied: 'تم التقديم', kitAppliedDone: 'سُجّل التقديم.',
    kitSaveAnswer: 'حفظ الإجابة', kitDraft: 'مسودة من الذكاء الاصطناعي. {g:اقرأها|اقرئيها} قبل استخدامها.', kitTemplate: 'قالب', kitFromSaved: 'إجابتك المحفوظة',
    stTitle: 'الإعدادات', stLanguage: 'اللغة', stTheme: 'المظهر', thSystem: 'حسب الجهاز', thLight: 'فاتح', thDark: 'داكن',
    stAi: 'الذكاء الاصطناعي', aiKeyL: 'مفتاح API', aiKeyPh: 'مفتاح API', aiKeySave: 'حفظ', aiKeyRemove: 'إزالة المفتاح', aiKeyGet: 'الحصول على مفتاح مجاني', aiKeyEmpty: '{g:الصق|الصقي} المفتاح أولًا.',
    aiKeyChecking: 'جارٍ التحقق {p}…', aiKeyOk: '{p} · {m}', aiKeySaved: 'حُفظ المفتاح.', aiKeyRemoved: 'أُزيل المفتاح.',
    aiKey_format: 'هذا لا يبدو مفتاح API.', aiKey_rejected: 'لم يقبل المزوّد هذا المفتاح.', aiKey_network: 'تعذّر الوصول إلى المزوّد. {g:تحقق|تحققي} من الاتصال.',
    aiKeyGetTitle: 'مفاتيح API مجانية', aiKeyGetText: 'كلها توفر استخدامًا مجانيًا. {g:أنشئ|أنشئي} مفتاحًا {g:وانسخه|وانسخيه} ثم {g:الصقه|الصقيه} هنا.',
    aiNeedTitle: 'إضافة مفتاح API', aiNeedText: '{g:الصق|الصقي} مفتاح API واحدًا في الإعدادات لكتابة الخطابات والإجابات والنبذة.', aiNeedGo: 'فتح الإعدادات',
    stAdvanced: 'متقدم', aiChromeLabel: 'ذكاء Chrome المدمج (بالإنجليزية)', aiKeyFor: 'مفتاح API', aiModelFor: 'النموذج', aiBaseFor: 'رابط الخدمة', aiTestAll: 'اختبار', aiOkFrom: 'يعمل ({p})', aiAllFail: 'لم يستجب أي مزوّد: {e}', stAiFail: 'لم يستجب الذكاء الاصطناعي: {e}', aiUsage: 'اليوم: {n}',
    aiStatus_available: 'جاهز على هذا الجهاز', aiStatus_downloadable: 'يُنزّل عند أول استخدام', aiStatus_downloading: 'جارٍ التنزيل…', aiStatus_unavailable: 'غير متاح على هذا الجهاز', aiStatus_missing: 'غير متاح في هذا الإصدار من Chrome', 'aiStatus_unsupported-language': 'بالإنجليزية فقط',
    aiErr_rate: 'مشغول أو انتهت الحصة', aiErr_auth: 'المفتاح غير مقبول', aiErr_server: 'الخدمة متوقفة', aiErr_timeout: 'بطيء جدًا', aiErr_network: 'لا يوجد اتصال', aiErr_empty: 'إجابة فارغة', aiErr_bad: 'الطلب غير مقبول', aiErr_error: 'خطأ',
    stAlerts: 'التنبيهات', stNudge: 'تنبيهات الوظائف الجديدة', stEvery: 'التحقق كل', every6: '6 ساعات', every12: '12 ساعة', every24: 'يوم', stNudgeNow: 'الفحص الآن',
    nudgeResult: '{n} وظيفة جديدة.', nudgeNone: 'لا وظائف جديدة منذ آخر تحقق.', lastChecked: 'آخر تحقق {d}', checkFailed: 'لم يكتمل التحقق. {g:حاول|حاولي} مرة أخرى.', alertsOn: 'التنبيهات مفعّلة.', alertsOff: 'التنبيهات متوقفة.',
    stApps: 'الطلبات', stGoal: 'الهدف اليومي', stReminder: 'المتابعة بعد (أيام)', stOverwrite: 'استبدال الحقول المعبأة',
    stData: 'بياناتك', stBackup: 'نسخة احتياطية', stExportAll: 'تنزيل', stImportAll: 'استعادة', stDeleteLabel: 'كل البيانات', stDeleteAll: 'حذف كل شيء', stConfirmDelete: 'سيُحذف ملفك وسيرتك وطلباتك وإعداداتك من هذا المتصفح، ولا يمكن التراجع.',
    stDeleted: 'حُذف كل شيء.', stHelp: 'المساعدة', stPrivacyPolicy: 'الخصوصية', version: 'الإصدار {v}',
    fillDone: 'عُبّئ {n} حقلًا. {g:راجعها|راجعيها} ثم {g:أرسل|أرسلي}.', fillNone: 'لا توجد حقول في هذه الصفحة.', fillBlocked: 'التعبئة متوقفة في مواقع التوظيف. {g:قدّم|قدّمي} من الموقع مباشرة.',
    fillNoAccess: 'لا تستطيع وظيفتي فتح هذه الصفحة.', fillNoProfile: '{g:أضف|أضيفي} بياناتك في ملفي أولًا.',
    toastFilled: 'عُبّئ {n} حقلًا. {g:راجعها|راجعيها} ثم {g:أرسل|أرسلي}.', notifTitle: 'حان وقت المتابعة', notifBody: '{role} لدى {company}',
    savedNotif: 'حُفظت في وظيفتي', errGeneric: 'حدث خطأ. {e}', offline: 'لا يوجد اتصال بالإنترنت.',
    tourMenu: 'جولة سريعة', tourNext: 'التالي', tourSkip: 'تخطٍّ', tourDone: 'تم', tourStepN: '{n} من {total}',
    tour1T: 'الوظائف المناسبة لك', tour1B: 'وظائف في مدينتك من مواقع الشركات وLinkedIn والويب، الأحدث والأقرب لسيرتك أولًا.',
    tour2T: 'التصفية', tour2B: '{g:غيّر|غيّري} المدينة، {g:وأضف|وأضيفي} المدن القريبة أو العمل عن بعد، {g:واختر|واختاري} مدة النشر.',
    tour3T: 'تفاصيل الوظيفة', tour3B: '{g:شاهد|شاهدي} المهارات المطلوبة من سيرتك، {g:وتدرّب|وتدرّبي} على أسئلة المقابلة، {g:وجهّز|وجهّزي} طلبك.',
    tour4T: 'المتابعة', tour4B: 'الوظائف المحفوظة والمقدّمة هنا، مع تذكيرات ورسائل عبر Gmail أو واتساب.',
    tour5T: 'ذكاء اصطناعي اختياري', tour5B: '{g:الصق|الصقي} مفتاح API واحدًا لكتابة الخطابات والإجابات. كل شيء آخر يعمل بدونه.',
    dbTitle: 'لوحة المتابعة', dbOpenPanel: 'فتح اللوحة الجانبية', dbKpis: 'أهم الأرقام', dbWelcomeTitle: '{g:ابدأ|ابدئي} البحث من اللوحة الجانبية.',
    kpiApplied: 'طلبات مقدّمة', kpiInterviews: 'مقابلات', kpiResponse: 'نسبة الرد', kpiDue: 'متابعات مستحقة',
    dbPipeline: 'مراحل الطلبات', dbTracked: '{n} وظيفة', dbMoved: 'نُقلت إلى {s}.',
    dbFollow: 'المتابعات', dbDue: 'مستحقة الآن', dbDueN: '{n} مستحقة', dbUpcoming: 'خلال 7 أيام', dbFollowOn: '{d}', dbWriteFollow: 'كتابة', dbSnooze: 'بعد 3 أيام', dbDone: 'تمت', dbFollowDone: 'سُجّلت.',
    dbFollowEmpty: 'لا توجد متابعات.', dbWeekly: 'الطلبات أسبوعيًا', dbWeeklyTotal: '{n} خلال 8 أسابيع', dbWeeklyEmpty: 'لا توجد طلبات بعد.', dbWeekOf: 'أسبوع {d}',
    dbMatches: 'أفضل الوظائف', dbMatchesAt: 'من بحثك في {d}', dbMatchesEmpty: 'لم تبحث بعد.', dbMatchesAllSaved: 'كل أفضل الوظائف محفوظة.',
    dbAnswers: 'الإجابات', dbAnsSearch: 'البحث في الإجابات', dbNoAnsMatch: 'لا نتائج.', dbAnsDeleted: 'حُذفت الإجابة.',
    dbData: 'البيانات', dbDataNote: 'كل شيء يبقى في هذا المتصفح. النسخ الاحتياطية لا تتضمن مفتاح API.', dbExportLabel: 'تصدير', dbImportLabel: 'استيراد',
    dbExportBackup: 'نسخة احتياطية', dbExportCsv: 'الطلبات (CSV)', dbImportBackup: 'نسخة احتياطية', dbImportTracker: 'وظائف (CSV أو JSON)', dbExported: 'تم التنزيل.', restoreTip: 'ملف نسخة احتياطية من وظيفتي أو فرصة (.json)',
  },
};

let current = 'en';
let gender = '';

export function detectLang(navLang) {
  return /^ar\b/i.test(navLang || (typeof navigator !== 'undefined' ? navigator.language : 'en')) ? 'ar' : 'en';
}
export function setLang(lang) { current = STRINGS[lang] ? lang : 'en'; return current; }
export function getLang() { return current; }
/** 'm' | 'f' | '' – the user's grammatical gender for Arabic copy ('' renders the masculine form). */
export function setGender(g) { gender = g === 'f' || g === 'm' ? g : ''; return gender; }
export function getGender() { return gender; }

export function t(key, vars = {}, lang = current) {
  let s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
  s = s.replace(/\{g:([^|{}]*)\|([^{}]*)\}/g, (_, m, f) => (gender === 'f' ? f : m));
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v ?? ''));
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
