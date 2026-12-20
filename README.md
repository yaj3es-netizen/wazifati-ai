# وظيفتي AI | Wazifati AI

An Arabic-first job assistant for Saudi Arabia and the GCC: a Chrome extension (side panel) with a full-page dashboard.
Choose your CV, pick your city, press **Find my jobs**: Wazifati AI reads the CV on your device, builds job titles in Arabic and English, checks company career sites, LinkedIn, remote job boards, hiring posts and, for Makkah, Jeddah and Taif, local sites (Mourjan, Telegram channels, Tanqeeb, Naukrigulf, Bayt), and shows the jobs in your city first. Then it helps you apply (form autofill, apply kit) and keeps track of every application. **Your data is stored in your browser, messages go out only after you confirm them, and you submit every application yourself.**

[⬇️ Download Wazifati AI v2.2.1 (zip)](https://github.com/yaj3es-netizen/wazifati-ai/raw/main/dist/wazifati-ai-2.2.1.zip) · [Release notes](https://github.com/yaj3es-netizen/wazifati-ai/releases/tag/v2.2.1) · [Privacy policy](PRIVACY.md) · [Test report](TESTING.md) · [Changelog](CHANGELOG.md) · [العربية](#بالعربية)

| First run | Makkah, local sites | Makkah + Nearby | Arabic, dark |
|---|---|---|---|
| ![First run](store/screenshots/raw/v22-en-1-first-run.png) | ![Makkah results from Mourjan, Telegram and Tanqeeb](store/screenshots/raw/v221-en-1-makkah.png) | ![Makkah results with Nearby on](store/screenshots/raw/v221-en-2-makkah-nearby.png) | ![Arabic results, dark](store/screenshots/raw/v221-ar-1-makkah.png) |

![Dashboard](store/screenshots/raw/v22-en-8-dashboard.png)

**New in 2.2.1:** local Saudi job sites for Makkah, Jeddah and Taif: Mourjan, public Telegram job channels, Tanqeeb, Naukrigulf and (opt-in) Bayt, with strict text-based city detection, the 15-day window, one record per posting across sites, non-job Telegram posts filtered out, and the phone, email or apply link kept from each post. LinkedIn now searches these cities by geoId. Repeat searches only read what is new (Mourjan and Telegram stop at the last ad seen). Each site can be turned off in Settings. Also: Arabic copy that never defaults to the masculine, correct plurals, an updated privacy policy, English messages with an English name and degree, and the dashboard's search time on your clock. **The design now uses icons instead of long text**: Lucide icons, short labels, a small badge per job source, status icons in the tracker, and the age of each job shown as "3d". Libraries were upgraded to their latest stable versions (pdf.js 6.5.438, mammoth 1.13.1). See the [changelog](CHANGELOG.md) and the [open-source audit](docs/OSS-AUDIT.md).

**New in 2.2:** strict city results (Makkah no longer shows Jeddah or Riyadh unless you turn on Nearby), more sources (LinkedIn, Workday, remote job boards, hiring posts on LinkedIn and X), filters and alerts, keyword match and interview prep on each job, Gmail and WhatsApp sending with a confirm step, one AI key field, and Arabic that uses the right gender for you. Known limits: Indeed SA, GulfTalent and Jadarat block automated fetching, so they open as search links; Bayt and Tanqeeb check the browser, so they are read with your own browser's cookies (Bayt may ask you to open bayt.com once); Gmail sends through its web page (no app passwords); the web-search step uses a minimised window that closes itself.

> **Wazifati AI includes Fursa.** The Fursa extension ([fursa-job-assistant](https://github.com/yaj3es-netizen/fursa-job-assistant), v1.0–v1.1) is now part of Wazifati AI. Its code, tests and features live on here, and Fursa users keep their data (see [Coming from Fursa](#coming-from-fursa)).

## What it does

| | |
|---|---|
| ⚡ **Jobs in your city** | Add your CV, pick your city, press the button. Wazifati AI reads the CV on your device, builds titles in Arabic and English, and searches company career sites (Greenhouse, Lever, SmartRecruiters, Workday, Ashby, Workable, Recruitee), LinkedIn, five remote job boards, hiring posts found through web search and, for Makkah, Jeddah and Taif, local sites (Mourjan, Telegram job channels, Tanqeeb, Naukrigulf, Bayt). Results are strict: only your city, unless you turn on **Nearby** (for Makkah: Jeddah and Taif). Remote roles appear only when open to Saudi Arabia or the GCC. Last 15 days by default; filters for level, words to hide and sources; alerts every 12 hours. |
| 📄 **CV → profile** | PDF, DOCX or TXT, parsed **locally** (pdf.js / mammoth.js), in Arabic or English: name, email, phone (normalised to +966), city, education, degree, graduation year, GPA, skills, experience, links, plus Gulf fields (nationality, ID/Iqama type, notice period, expected salary in SAR, relocation). |
| 📊 **Dashboard** | A full-page view: four key numbers (applications, interviews, response rate, follow-ups due), the **pipeline** by status (move jobs between columns), **follow-ups** due now and in the next 7 days (Gmail draft, snooze, done), **applications per week** (8 weeks), and tabs for **top matches**, the **answer bank** (search, edit, delete) and **export/import**. English and Arabic (RTL), light and dark, live-updating. |
| 🔑 **Keywords** | 73 graduate job families with Arabic and English titles (محاسب ↔ Accountant, محلل بيانات ↔ Data Analyst…), matched to your CV; GCC cities, countries and Remote. |
| 💼 **More searches** | LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Google Jobs and Jadarat open in a new tab with your keyword and city. Forms on these sites are never filled. |
| ✦ **Autofill** | Greenhouse, Lever, Workday, SmartRecruiters, **Google Forms, Microsoft Forms** and generic forms in Arabic or English, including custom widgets, shadow DOM, iframes and multi-step forms. Highlights every field it filled. **Never submits, never presses Next, never ticks consent boxes.** |
| 🧳 **Apply kit** | Cover letter + 6 screening answers + follow-up email + tracker entry with a 5-day reminder. Your saved answers win over templates. |
| 💬 **Answer bank** | Your own answers, reused by fuzzy Arabic/English matching. Passwords, card and ID numbers are never stored. |
| 🤖 **Free AI (optional)** | Chrome's built-in on-device AI, then your own free keys (Google AI Studio, Groq, OpenRouter…) with automatic rotation on rate limits. Everything works without AI. |
| 🌐 **Arabic first** | Arabic UI by default in an Arabic browser, full RTL, Arabic CV parsing, Arabic templates and an Arabic dashboard. |

## Local-first: your data stays in your browser

Wazifati AI has **no server**: no backend, no account, no sign-in, no analytics and no sync. Your profile, applications, answers and settings are kept in `chrome.storage.local`. What leaves the browser is listed in [Privacy](#privacy). Back up or move your data with the JSON backup (Settings → Data, or the dashboard's Data tab).

## Install (unpacked, about 1 minute)

1. **Download** [`wazifati-ai-2.2.1.zip`](https://github.com/yaj3es-netizen/wazifati-ai/raw/main/dist/wazifati-ai-2.2.1.zip) and **unzip** it into a folder you will keep.
2. Open **`chrome://extensions`** (Edge: `edge://extensions`, Brave: `brave://extensions`).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json`).
5. Pin Wazifati AI from the puzzle-piece menu and click its icon. The side panel opens on the first-run screen.

SHA-256: [`dist/SHA256SUMS.txt`](dist/SHA256SUMS.txt). Requires Chrome 116+ (Chrome's built-in AI needs Chrome 138+ on a supported desktop; everything else works without it).

## Coming from Fursa

- **Same browser, updating in place** (unzip v2.2.1 over the Fursa folder and press reload on `chrome://extensions`): your profile, applications, answers, keywords and AI settings are migrated automatically (storage schema 3) and pending follow-up reminders are re-created.
- **Installed separately:** in Fursa open Settings → *Download backup (JSON)*. In Wazifati AI choose *Restore backup* on the first screen, in Settings → Data, or in the dashboard (Data tab).

## Free AI (optional)

Wazifati AI works fully without AI. If you add AI it drafts answers to open questions (highlighted for review), improves apply-kit letters, broadens keywords, rewrites your summary and translates Arabic ↔ English. Providers are tried **in order** with automatic fallback on 429/5xx/timeouts/rejected keys:

| # | Provider | Free? (checked 17 Dec 2026) | Default model | Get a key |
|---|---|---|---|---|
| 1 | **Chrome built-in AI** (Gemini Nano, on-device) | Free, no key; Chrome 138+ on capable hardware; English only for now. | – | [docs](https://developer.chrome.com/docs/ai/prompt-api) |
| 2 | **Google AI Studio** (Gemini) | Free tier, no card (Google may use free-tier prompts to improve its products). | `gemini-3.5-flash-lite` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| 3 | **Groq** | Free plan: 10 requests/min, 100/day per model. | `openai/gpt-oss-20b` | [console.groq.com/keys](https://console.groq.com/keys) |
| 4 | **OpenRouter** `:free` models | 20 requests/min, 50/day. | `openrouter/free` | [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) |
| 5 | **Cerebras** | One-time $5 trial credit only. | `gpt-oss-120b` | [cloud.cerebras.ai](https://cloud.cerebras.ai/) |
| 6 | **Mistral** | No free API since Nov 2026. | `mistral-small-latest` | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| 7 | **Any OpenAI-compatible endpoint** | Your own. | you choose | – |

**Setup:** Settings → *AI (optional)* → *Free API keys* → paste a key → tick the provider → **Test**. Chrome asks once for permission to contact that provider. No keys are bundled.

## Privacy

- **No server, no account.** The developer never receives your data. No analytics, no ads. Your profile, CV file, tracker and settings stay in your browser (`chrome.storage.local`), and you can export or delete them in Settings.
- **What leaves your browser:** your search words and city go to job sites and Google to find jobs (never your name, contact details or CV). Tanqeeb, Naukrigulf and Bayt are read with your browser's own cookies for those sites, and a site that checks the browser may be loaded once in a background tab that closes itself (alerts never open tabs). Messages go through your own Gmail or WhatsApp Web, only after you confirm each one. AI requests go to the provider of your own API key, only when you press an AI button.
- **Never submits applications.** Filling happens when you ask, you check the form and submit it yourself. Filling is off on job boards such as LinkedIn, Indeed and Bayt.
- **Permissions:** `storage`, `sidePanel`, `activeTab`, `scripting`, `alarms`, `notifications`, `contextMenus` and `https://*/*` host access, asked at install so search, filling and sending never stop for a permission prompt; optional `http://*/*` only when you press “Enable on this site”. What each one is for: [store/permissions.md](store/permissions.md).
- **No remote code or fonts:** CSP `script-src 'self'`, vendored and pinned libraries and the IBM Plex Sans Arabic font ([licenses](licenses/)), no `innerHTML` of external data.

Full policy: [PRIVACY.md](PRIVACY.md).

## Roadmap

- **Optional cloud sync (future):** opt-in, end-to-end encrypted sync between your browsers. Not built yet; the extension will always keep working fully without it.
- Chrome Web Store listing (store texts and images are ready in [`store/`](store/)).

## Development

```bash
npm ci && npx playwright install chromium   # (Linux: npx playwright install-deps chromium)
npm run test:unit        # unit + browser-fixture tests (run-unit.mjs → unit-v11, unit-v2, unit-v22, unit-copy, unit-local, unit-v221, unit-oss, autofill.test.mjs)
npm run test:e2e         # v1.0 flows in the real extension (tests/e2e.mjs)
npm run test:e2e11       # v1.1 flows: Arabic home, kit, answers, AI rotation, auto-step, nudge (tests/e2e-v11.mjs)
npm run test:e2e2        # v2.x flows: one click EN + AR, compact results + job page, 320 px, menu/nav, manual path + outage, dashboard, Fursa migration (tests/e2e-v2.mjs)
npm run test:e2e22       # v2.2 flows: Makkah CV, tour, strict results + Nearby, filters + alerts, insights, Gmail + WhatsApp send, one key field (tests/e2e-v22.mjs)
npm run test:e2e221      # v2.2.1 local sources: Makkah strict + Nearby, warm-up tab, Bayt, switches (tests/e2e-v221.mjs)
npm run test:audit       # clicks every control in EN light, AR dark, AR light, EN dark (tests/click-audit.mjs)
npm run verify-boards    # live check of the starter company boards
sh tools/test-pass.sh <n>  # full pass on the unzipped release zip
npm run build            # dist/wazifati-ai-<version>.zip + SHA256SUMS.txt
node tools/make-icons.mjs  # rebuild the Lucide sprite from the icons in use
npm run vendor           # copy pinned pdf.js + mammoth builds and licences into extension/lib
```

Layout: `extension/` (vanilla JS ES modules, no build step) · `tests/` · `tools/` · `store/` · `licenses/`. Test counts: [TESTING.md](TESTING.md).

## License and attribution

MIT © 2026 yaj3es-netizen. Wazifati AI is built from the Fursa codebase (MIT, same author). Third-party: pdf.js 6.5.438 (Apache-2.0), mammoth.js 1.13.1 (BSD-2-Clause), Lucide icons 1.94.0 (ISC), IBM Plex Sans Arabic font (SIL OFL 1.1). See [`licenses/`](licenses/) and [docs/OSS-AUDIT.md](docs/OSS-AUDIT.md).

---

<div dir="rtl" lang="ar">

## بالعربية

**وظيفتي** مساعد وظيفي بالعربية أولًا للسعودية والخليج: إضافة لمتصفح Chrome (لوحة جانبية) مع لوحة متابعة بصفحة كاملة.
اختر سيرتك، واختر مدينتك، واضغط **ابحث عن وظائفي**: تقرأ وظيفتي سيرتك على جهازك، وتبني مسميات بالعربية والإنجليزية، وتبحث في مواقع الشركات وLinkedIn ومواقع العمل عن بعد ومنشورات التوظيف، ولمكة وجدة والطائف في مرجان وقنوات تيليجرام وتنقيب ونوكري جلف وبيت، وتعرض وظائف مدينتك أولًا. ثم تساعدك في التقديم (تعبئة النماذج وحقيبة التقديم) وتتابع كل طلباتك. **بياناتك محفوظة في متصفحك، ولا تُرسل وظيفتي أي رسالة إلا بعد تأكيدها، ولا تقدّم أي طلب توظيف بالنيابة عنك.**

[⬇️ تنزيل وظيفتي الإصدار 2.2.1 (zip)](https://github.com/yaj3es-netizen/wazifati-ai/raw/main/dist/wazifati-ai-2.2.1.zip)

**الجديد في 2.2.1:** مواقع توظيف سعودية محلية لمكة وجدة والطائف: مرجان وقنوات التوظيف العامة في تيليجرام وتنقيب ونوكري جلف، وبيت عند تفعيله. تُحدَّد المدينة من نص الإعلان نفسه، وتُعرض آخر 15 يومًا، ويظهر الإعلان المكرر بين المواقع مرة واحدة، وتُستبعد منشورات تيليجرام التي ليست وظائف، ويُحفظ رقم التواصل أو البريد أو رابط التقديم من كل منشور. صار بحث LinkedIn لهذه المدن بمعرّف المدينة. البحث التالي يقرأ الجديد فقط، ويمكن إيقاف كل موقع من الإعدادات. وأيضًا: صياغة عربية محايدة حين لا يُعرف الجنس، وجموع صحيحة، وسياسة خصوصية محدّثة، ورسائل إنجليزية بالاسم والمؤهل بالإنجليزية، ووقت البحث في لوحة المتابعة بتوقيتك. **التصميم صار يعتمد على الأيقونات بدل النصوص الطويلة**: أيقونات Lucide وتسميات قصيرة، وشارة صغيرة لكل مصدر وظائف، وأيقونات لحالات الطلبات، وعمر الإعلان بصيغة مختصرة مثل «3 أيام». وحُدّثت المكتبات إلى أحدث إصدار مستقر (pdf.js 6.5.438 وmammoth 1.13.1). التفاصيل في [سجل التغييرات](CHANGELOG.md) و[مراجعة المكونات مفتوحة المصدر](docs/OSS-AUDIT.md).

**الجديد في 2.2:** نتائج مدينتك فقط (مكة لا تعرض وظائف جدة أو الرياض إلا عند تفعيل «القريبة»)، ومصادر أكثر (LinkedIn وWorkday ومواقع العمل عن بعد ومنشورات التوظيف في LinkedIn وX)، وتصفية وتنبيهات، وتطابق المهارات والاستعداد للمقابلة في كل وظيفة، وإرسال عبر Gmail وواتساب بعد التأكيد، وحقل واحد لمفتاح الذكاء الاصطناعي، وعربية تخاطبك بصيغتك الصحيحة. حدود معروفة: Indeed السعودية وGulfTalent وجدارات تمنع الجلب الآلي، فنفتحها كروابط بحث؛ وبيت وتنقيب يتحققان من المتصفح، فيُقرآن بملفات تعريف الارتباط في متصفحك (وقد يطلب بيت فتح bayt.com مرة واحدة)؛ والإرسال عبر Gmail يتم من صفحته على الويب؛ وخطوة البحث في الويب تفتح نافذة مصغّرة تُغلق نفسها.

> **«فرصة» أصبحت جزءًا من وظيفتي.** انتقلت شيفرة إضافة فرصة واختباراتها وميزاتها إلى هنا، ويحتفظ مستخدمو فرصة ببياناتهم.

### ماذا تقدّم

- **ضغطة واحدة إلى وظائف تناسبك:** في أول تشغيل: سيرتك، ومكان واحد (أي مدينة سعودية أو خليجية أو دولة أو «عن بعد»)، وزر واحد. إذا كانت النتائج في مدينتك أقل من خمس، نضيف تحتها وظائف باقي الدولة والوظائف عن بعد ونوضّح ذلك. ليس لديك ملف سيرة؟ أدخل اسمك واختر أنواع الوظائف.
- **لوحة المتابعة:** أربعة أرقام رئيسية، ومراحل طلباتك حسب الحالة، والمتابعات المستحقة (مسودة في Gmail أو تأجيل أو إنجاز)، والطلبات أسبوعيًا، وأفضل الوظائف من آخر بحث، وبنك الإجابات، والتصدير والاستيراد. بالعربية والإنجليزية، فاتح وداكن.
- **تعبئة النماذج:** Greenhouse وLever وWorkday وSmartRecruiters ونماذج Google وMicrosoft وغيرها. لا ترسل الطلب ولا تضغط «التالي» أبدًا.
- **حقيبة التقديم، وإجاباتي، وذكاء اصطناعي مجاني اختياري** بمفاتيحك أنت.

### الخصوصية

- **لا خادم ولا حساب.** لا تصل بياناتك إلى المطوّر، ولا أدوات تحليل ولا إعلانات. الملف وملف السيرة والطلبات والإعدادات محفوظة في متصفحك (`chrome.storage.local`)، ويمكن تصديرها أو حذفها من الإعدادات.
- **ما يخرج من المتصفح:** كلمات البحث والمدينة إلى مواقع التوظيف وGoogle للبحث عن الوظائف (دون الاسم أو بيانات التواصل أو السيرة). وتُقرأ تنقيب ونوكري جلف وبيت بملفات تعريف الارتباط الخاصة بها في متصفحك، وقد يُحمَّل الموقع الذي يتحقق من المتصفح مرة واحدة في تبويب خلفي يُغلق تلقائيًا (التنبيهات لا تفتح أي تبويب). والرسائل عبر حسابك في Gmail أو واتساب ويب بعد تأكيد كل رسالة. وطلبات الذكاء الاصطناعي إلى مزوّد مفتاحك فقط عند الضغط على زر الذكاء الاصطناعي.
- **لا تقدّم أي طلب توظيف.** التعبئة عند الطلب فقط، ومراجعة النموذج وإرساله تبقى بيدك. والتعبئة متوقفة في مواقع التوظيف مثل LinkedIn وIndeed وبيت.
- **الأذونات:** الوصول إلى مواقع https عند التثبيت حتى لا يتوقف البحث أو التعبئة أو الإرسال بطلب إذن، والوصول إلى مواقع http فقط عند الضغط على «تفعيل على هذا الموقع». التفاصيل في [store/permissions.md](store/permissions.md).

التفاصيل الكاملة في [سياسة الخصوصية](PRIVACY.md#سياسة-الخصوصية).

### طريقة التثبيت

١. نزّل الملف [`wazifati-ai-2.2.1.zip`](https://github.com/yaj3es-netizen/wazifati-ai/raw/main/dist/wazifati-ai-2.2.1.zip) وفك ضغطه في مجلد دائم.
٢. افتح `chrome://extensions` في Chrome.
٣. فعّل **وضع المطوّر** (Developer mode) أعلى الصفحة.
٤. اضغط **تحميل إضافة غير مُجمّعة** (Load unpacked) واختر المجلد الذي يحتوي `manifest.json`.
٥. ثبّت أيقونة وظيفتي وانقرها لتفتح شاشة البداية.

### كنت تستخدم «فرصة»؟

- **التحديث في المجلد نفسه:** فك ضغط الإصدار 2.2.1 فوق مجلد فرصة واضغط «إعادة التحميل» في `chrome://extensions`، وتُنقل بياناتك تلقائيًا.
- **تثبيت منفصل:** في فرصة: الإعدادات ← «تنزيل نسخة احتياطية (JSON)»، ثم في وظيفتي: «استرجاع نسخة» في الشاشة الأولى أو الإعدادات ← البيانات.

### الذكاء الاصطناعي المجاني (اختياري)

وظيفتي تعمل بدون ذكاء اصطناعي. لكتابة الخطابات والإجابات يكفي مفتاح API مجاني واحد من [aistudio.google.com/apikey](https://aistudio.google.com/apikey) أو [console.groq.com/keys](https://console.groq.com/keys) أو [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)، يُلصق في الإعدادات، ثم «اختبار». لا توجد مفاتيح مشتركة، والمفتاح يبقى في متصفحك ولا يدخل في النسخ الاحتياطية.


</div>
