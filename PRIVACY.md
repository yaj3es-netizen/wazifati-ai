# Wazifati AI (وظيفتي): Privacy Policy

**Effective date:** 20 December 2026. **Applies to:** Wazifati AI 2.2.1 and later. This policy replaces earlier versions, including the one for Fursa, the extension Wazifati AI replaced. The same policy is shown in the extension (`privacy.html`).

[العربية](#سياسة-الخصوصية)

## In short

- Wazifati AI has no server and no account. The developer never receives your data. There are no analytics and no ads.
- Your profile, CV file, tracker and settings are stored in this browser (`chrome.storage.local`).
- To find jobs, Wazifati AI sends your search words and city to job sites and to Google. It never sends your name, contact details or CV to them.
- After you confirm a message, Wazifati AI sends it for you through your own Gmail or WhatsApp Web, with your CV attached if you choose.
- Wazifati AI fills application forms when you ask. It never submits an application.
- AI is optional. Your profile summary goes to an AI provider only when you add your own API key and press an AI button.

## What is stored on your device

- **Profile:** name, email, mobile, city, nationality, ID type, notice period, expected salary, education, GPA, skills, experience, links, gender (if set or detected) and cover letter.
- **CV file:** a copy of the file you add (up to 4 MB), kept so it can be attached to emails you send. The text is read on your device to fill your profile and is not stored separately.
- **Job search:** keywords, your city and filters, saved alerts, the last results and the IDs of jobs already seen.
- **Tracker:** saved and applied jobs, notes, follow-up dates and contacts you enter.
- **Saved answers:** questions and your answers. An answer you type in a form is saved only after you agree, or automatically if you choose “Always”. Passwords, card numbers and ID or Iqama numbers are never saved.
- **Settings:** including your AI API key, which is never included in backup files.

## What leaves your device, and when

- **Job search and alerts.** When you search, and in the background for alerts (every 6, 12 or 24 hours, as you choose), Wazifati AI requests public job listings from company career sites (Greenhouse, Lever, SmartRecruiters, Ashby, Workable, Recruitee, Workday), public LinkedIn job listings, and remote job boards (Remotive, Himalayas, Jobicy, Remote OK, Working Nomads). These requests carry your search words, city and date range, and no cookies.
- **Local job sites (Makkah, Jeddah and Taif).** For these cities the search also reads public listings on Mourjan, public Telegram job channels (through their t.me web preview), Tanqeeb, Naukrigulf and, if you turn it on, Bayt. Mourjan and Telegram get no cookies. Tanqeeb, Naukrigulf and Bayt are requested with this browser’s own cookies for those sites, as when you visit them, so their bot checks pass. When one of them still asks to check the browser, Wazifati AI may load its list once in a background tab of your open window, at most once every 30 minutes, and closes it right away. Alerts never open a tab. Each site, and the background tab, can be turned off in Settings, Local sites.
- **Web search.** The search also runs Google searches built from your search words and city, in a small minimised window that closes by itself. It runs in your browser, so Google handles it like a search you made. Alerts skip this step, and you can turn off “Web and social” in Filters.
- **Job details.** When you open a job, Wazifati AI loads that posting to compare its skills with your CV. When you save a job from a page, it reads the job details on that page.
- **Filling forms.** When you press “Fill this page”, use the shortcut, or turn on “Fill each step” for a tab, Wazifati AI reads the form on that page and writes your details and saved answers into it. Nothing is submitted.
- **Gmail and WhatsApp.** After you confirm a message, Wazifati AI opens Gmail (the account signed in to this browser) or WhatsApp Web (linked once with your phone), writes the message and presses Send. If you choose, your CV file is attached. The message then goes through Google or WhatsApp, under their terms.
- **AI (optional, off until you add a key).** When you save an API key, Wazifati AI checks it with that provider. When you press an AI button, it sends a short profile summary (name, degree, university, graduation year, job titles, skills, experience lines, summary and city) and the text the button needs, such as a form question or a job description, to the provider your key belongs to, or to another provider you set up if the first is busy. Free plans may let a provider use prompts to improve its products. Chrome’s built-in AI runs on your device.

## Permissions

- **Access to https sites (`https://*/*`):** to request job listings from many sites, load job postings, fill forms on employer sites you open, and send through Gmail and WhatsApp Web after you confirm. Granted at install so these never stop for a per-site prompt.
- **Optional access to http sites (`http://*/*`):** asked only when you press “Enable on this site” on a non-secure page.
- `storage`: keeps your data in this browser.
- `sidePanel`: shows Wazifati AI next to the page you are on.
- `activeTab` and `scripting`: fill the form on the current page when you ask.
- `alarms` and `notifications`: follow-up reminders and new-job alerts.
- `contextMenus`: the right-click “Save job to Wazifati AI” items.

Why each permission is needed, in more detail: [store/permissions.md](store/permissions.md).

## What Wazifati AI does not do

- It does not sell or share your data, use it for ads, or use it to judge credit.
- It does not read your email or chats. In Gmail and WhatsApp Web it only writes and sends the message you confirmed.
- It does not fill forms on job boards such as LinkedIn, Indeed or Bayt.
- It loads no remote code.

## Your control

- **Export:** Settings, Backup, Download. The tracker can also be exported as CSV or JSON.
- **Delete:** Settings, Delete everything. Removing the extension also deletes its data.
- **Turn off:** new-job alerts and each local job site in Settings, web search in Filters, and saving typed answers in Saved answers.
- **Coming from Fursa:** an in-place update keeps your data, and a Fursa backup file can be restored on the first screen. Nothing is uploaded.

## Children

Wazifati AI is meant for job seekers aged 16 and over.

## Chrome Web Store Limited Use

The use of information received from Google APIs and Chrome extension APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Changes and contact

Changes are published here and in the extension with a new effective date, and noted in the release notes. Questions: open an issue at <https://github.com/yaj3es-netizen/wazifati-ai/issues>.

---

<div dir="rtl" lang="ar">

## سياسة الخصوصية

**تاريخ السريان:** 20 ديسمبر 2026. **تنطبق على:** وظيفتي 2.2.1 وما بعده. تحل هذه السياسة محل الإصدارات السابقة، ومنها سياسة إضافة «فرصة» التي حلّت وظيفتي محلها. السياسة نفسها معروضة داخل الإضافة (`privacy.html`).

### باختصار

- لا يوجد لوظيفتي خادم ولا حساب، ولا تصل بياناتك إلى المطوّر. لا أدوات تحليل ولا إعلانات.
- الملف وملف السيرة والطلبات والإعدادات محفوظة في هذا المتصفح (`chrome.storage.local`).
- للبحث عن الوظائف ترسل وظيفتي كلمات البحث والمدينة إلى مواقع التوظيف وإلى Google، ولا ترسل الاسم أو بيانات التواصل أو السيرة إليها.
- بعد تأكيد الرسالة ترسلها وظيفتي عبر حسابك في Gmail أو واتساب ويب، مع إرفاق السيرة عند اختيار ذلك.
- تعبّئ وظيفتي نماذج التقديم عند الطلب، ولا ترسل أي طلب توظيف.
- الذكاء الاصطناعي اختياري. لا يُرسل ملخص الملف إلى مزوّد الذكاء الاصطناعي إلا بعد إضافة مفتاح API خاص بك والضغط على زر الذكاء الاصطناعي.

### ما يُحفظ على جهازك

- **الملف:** الاسم والبريد والجوال والمدينة والجنسية ونوع الهوية وفترة الإشعار والراتب المتوقع والتعليم والمعدل والمهارات والخبرات والروابط والجنس (إن حُدد) وخطاب التقديم.
- **ملف السيرة:** نسخة من الملف (حتى 4 ميجابايت) لإرفاقه بالرسائل. يُقرأ النص على الجهاز لتعبئة الملف ولا يُحفظ منفصلًا.
- **البحث:** كلمات البحث والمدينة والتصفية والتنبيهات وآخر النتائج والوظائف التي ظهرت من قبل.
- **الطلبات:** الوظائف المحفوظة والمقدّمة والملاحظات ومواعيد المتابعة وجهات التواصل المدخلة.
- **الإجابات المحفوظة:** الأسئلة وإجاباتها. لا تُحفظ إجابة مكتوبة في نموذج إلا بعد الموافقة، أو تلقائيًا عند اختيار «دائمًا». لا تُحفظ أبدًا كلمات المرور وأرقام البطاقات وأرقام الهوية والإقامة.
- **الإعدادات:** ومنها مفتاح API، ولا يدخل في النسخ الاحتياطية.

### ما يخرج من جهازك ومتى

- **البحث والتنبيهات:** عند البحث، وفي الخلفية للتنبيهات (كل 6 أو 12 أو 24 ساعة حسب الاختيار)، تطلب وظيفتي الوظائف المنشورة من مواقع الشركات (Greenhouse وLever وSmartRecruiters وAshby وWorkable وRecruitee وWorkday) ووظائف LinkedIn العامة ومواقع العمل عن بعد (Remotive وHimalayas وJobicy وRemote OK وWorking Nomads). تحمل هذه الطلبات كلمات البحث والمدينة والمدة، دون ملفات تعريف الارتباط.
- **المواقع المحلية (مكة وجدة والطائف):** لهذه المدن يقرأ البحث أيضًا الإعلانات العامة في مرجان وقنوات التوظيف العامة في تيليجرام (عبر صفحة المعاينة في t.me) وتنقيب ونوكري جلف، وبيت عند تفعيله. لا تُرسل ملفات تعريف الارتباط إلى مرجان وتيليجرام. أما تنقيب ونوكري جلف وبيت فتُطلب بملفات تعريف الارتباط الخاصة بها في هذا المتصفح، كما عند زيارتها، ليجتاز البحث تحققها من المتصفح. وإن طلب أحدها التحقق مرة أخرى فقد تحمّل وظيفتي قائمته مرة واحدة في تبويب خلفي في النافذة المفتوحة، مرة كل 30 دقيقة على الأكثر، ثم تغلقه فورًا. لا تفتح التنبيهات أي تبويب. ويمكن إيقاف كل موقع، والتبويب الخلفي، من الإعدادات، المواقع المحلية.
- **البحث في الويب:** يشمل البحث عمليات بحث في Google مبنية على كلمات البحث والمدينة، في نافذة صغيرة مصغّرة تُغلق تلقائيًا. تعمل في متصفحك، فيتعامل معها Google كبحث أجريته بنفسك. لا تستخدمها التنبيهات، ويمكن إيقاف «الويب والتواصل الاجتماعي» من التصفية.
- **تفاصيل الوظيفة:** عند فتح وظيفة تحمّل وظيفتي إعلانها لمقارنة مهاراته بسيرتك. وعند حفظ وظيفة من صفحة تقرأ بيانات الوظيفة في تلك الصفحة.
- **تعبئة النماذج:** عند الضغط على «تعبئة هذه الصفحة» أو الاختصار، أو تفعيل «تعبئة كل خطوة» لتبويب، تقرأ وظيفتي النموذج في تلك الصفحة وتكتب فيه بياناتك وإجاباتك المحفوظة، دون إرسال الطلب.
- **Gmail وواتساب:** بعد تأكيد الرسالة تفتح وظيفتي Gmail (الحساب المسجّل في هذا المتصفح) أو واتساب ويب (المربوط مرة واحدة بالجوال)، وتكتب الرسالة وتضغط «إرسال»، مع إرفاق ملف السيرة عند اختيار ذلك. تمر الرسالة بعدها عبر Google أو واتساب وفق شروطهما.
- **الذكاء الاصطناعي (اختياري، لا يعمل قبل إضافة مفتاح):** عند حفظ مفتاح API تتحقق منه وظيفتي لدى مزوّده. وعند الضغط على زر الذكاء الاصطناعي يُرسل ملخص قصير للملف (الاسم والمؤهل والجامعة وسنة التخرج والمسميات والمهارات وسطور الخبرة والنبذة والمدينة) مع النص الذي يحتاجه الزر، مثل سؤال النموذج أو وصف الوظيفة، إلى مزوّد المفتاح، أو إلى مزوّد آخر أضفته إن كان الأول مشغولًا. قد تسمح الخطط المجانية للمزوّد باستخدام النصوص لتحسين خدماته. ذكاء Chrome المدمج يعمل على جهازك.

### الأذونات

- **الوصول إلى مواقع https (`https://*/*`):** لطلب الوظائف من مواقع كثيرة، وتحميل إعلانات الوظائف، وتعبئة النماذج في صفحات التقديم المفتوحة، والإرسال عبر Gmail وواتساب ويب بعد التأكيد. يُمنح عند التثبيت حتى لا يتوقف شيء بطلب إذن لكل موقع.
- **الوصول الاختياري إلى مواقع http (`http://*/*`):** يُطلب فقط عند الضغط على «تفعيل على هذا الموقع» في صفحة غير آمنة.
- `storage`: حفظ بياناتك في هذا المتصفح.
- `sidePanel`: عرض وظيفتي بجانب الصفحة المفتوحة.
- `activeTab` و`scripting`: تعبئة النموذج في الصفحة الحالية عند الطلب.
- `alarms` و`notifications`: تذكيرات المتابعة وتنبيهات الوظائف الجديدة.
- `contextMenus`: خيار «حفظ الوظيفة في وظيفتي» في قائمة الزر الأيمن.

### ما لا تفعله وظيفتي

- لا تبيع بياناتك ولا تشاركها، ولا تستخدمها للإعلانات أو لتقييم الائتمان.
- لا تقرأ بريدك أو محادثاتك. في Gmail وواتساب ويب تكتب الرسالة المؤكدة وترسلها فقط.
- لا تعبّئ النماذج في مواقع التوظيف مثل LinkedIn وIndeed وبيت.
- لا تحمّل أي شيفرة من الإنترنت.

### التحكم في بياناتك

- **التصدير:** الإعدادات، نسخة احتياطية، تنزيل. ويمكن تصدير الطلبات بصيغة CSV أو JSON.
- **الحذف:** الإعدادات، حذف كل شيء. وإزالة الإضافة تحذف بياناتها.
- **الإيقاف:** تنبيهات الوظائف وكل موقع محلي من الإعدادات، والبحث في الويب من التصفية، وحفظ الإجابات المكتوبة من الإجابات المحفوظة.
- **الانتقال من «فرصة»:** التحديث في المجلد نفسه يحافظ على البيانات، ويمكن استرجاع نسخة «فرصة» الاحتياطية في الشاشة الأولى. لا يُرفع أي شيء.

### الأطفال

وظيفتي موجّهة للباحثين عن عمل من سن 16 فما فوق.

### الاستخدام المحدود في Chrome Web Store

يلتزم استخدام المعلومات الواردة من واجهات Google وواجهات إضافات Chrome بسياسة بيانات المستخدم في Chrome Web Store، ومنها متطلبات الاستخدام المحدود.

### التغييرات والتواصل

تُنشر التغييرات هنا وفي الإضافة مع تاريخ سريان جديد، وتُذكر في ملاحظات الإصدار. للأسئلة: فتح بلاغ في <https://github.com/yaj3es-netizen/wazifati-ai/issues>.

</div>
