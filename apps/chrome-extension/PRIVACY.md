# وظيفتي AI | Wazifati AI – Privacy Policy (Chrome extension)

**Effective date:** 18 December 2026 · **Applies to:** the "Wazifati AI" Chrome extension, version 1.0.0 and later.

Wazifati AI helps job seekers in Saudi Arabia and the Gulf find jobs, fill job applications faster and track them, in Arabic and English. It works **fully on your device** by default. Connecting it to a Wazifati cloud account is **optional**.

## 1. Summary

- Without a cloud connection the extension has **no servers, no accounts, no analytics, no advertising and no tracking**. Everything you enter is stored **only in your browser** (`chrome.storage.local`).
- Your CV file is read **locally** in your browser and is never uploaded by the extension.
- The extension **never submits job applications** and **never sends emails or WhatsApp messages for you**. It fills fields when you press a button (or the shortcut, or a step of a form you switched "auto-fill each step" on for), highlights them, and **you** review and press Submit / Send.
- **Optional Wazifati cloud:** only if you press "Sign in with Google" or enter a pairing code, the extension connects to the Wazifati server address shown in Settings (set by the service operator, or typed by you). See section 4.
- **Optional AI** is off by default. Chrome's built-in AI runs on your device. Cloud AI providers are used only with **your own key** and only when you press an AI button. No shared keys are bundled.
- The answer bank saves an answer you typed into a form **only after you agree** (or automatically, if you choose that), and never stores passwords, card numbers or ID/Iqama numbers.

## 2. Data the extension handles

| Data | Where it is kept | Who it is sent to |
|---|---|---|
| CV file | Neither the file nor its full text is stored; only the profile fields extracted from it. | Nobody (parsed locally with pdf.js / mammoth.js) |
| Profile (name, email, phone, city, nationality, ID/Iqama type, notice period, expected salary, education, GPA, skills, experience, links, optional gender, cover letter) | `chrome.storage.local` | Only to the web page **you** choose to fill, at the moment you fill it |
| Keywords and chosen locations | `chrome.storage.local` | Put into search links **you** open (e.g. a Bayt or LinkedIn search page) |
| Tracked applications, notes, reminders, answer bank | `chrome.storage.local` | The page you fill; the AI provider you enabled, only when you press an AI button |
| Settings, optional AI keys | `chrome.storage.local` (keys and the cloud session are excluded from backup files) | Each AI key only to its own provider |
| **Cloud session** (only if you connect): server address, a session token, your account email/name, last sync time | `chrome.storage.local` | Only to that Wazifati server |

## 3. Network requests

1. **Public job feeds:** when you look for jobs (and once a day for the optional "new jobs" message), the extension downloads public listings from `boards-api.greenhouse.io`, `api.lever.co` and `api.smartrecruiters.com`. These requests contain **no personal data**.
2. **Optional AI:** Chrome built-in AI runs on-device. Cloud providers you enable (Google AI Studio, Groq, OpenRouter, Cerebras, Mistral or your own OpenAI-compatible endpoint) receive a short prompt (a summary of your profile plus the question, job or text concerned) only when you press an AI button, using your own key. Their own privacy policies apply.
3. **Optional Wazifati cloud:** see section 4.
4. **Pages you open** (search links, Gmail compose, `wa.me`) open in normal tabs and are governed by those sites' policies.

The extension loads **no remote code** and makes no other requests.

## 4. Optional Wazifati cloud connection

Nothing in this section happens unless you connect.

- **Sign-in:** "Sign in with Google" opens Google's own sign-in window through `chrome.identity.launchWebAuthFlow` and asks only for your basic profile and email (`openid email profile`). The short-lived Google access token is sent once to the Wazifati server (`POST /api/auth/extension/token`), which checks it with Google and returns a Wazifati session token. Alternatively you can type a 6-character pairing code shown on your Wazifati dashboard (`POST /api/auth/extension/exchange`). The extension never sees your Google password.
- **What is sent to the Wazifati server, and when:**
  - when you connect or press "Sync profile": a request for your account and profile (`GET /api/me`, `GET /api/profile`) — the extension **receives** data and fills only empty fields of your local profile; nothing you typed locally is overwritten;
  - when you press "Fill this page" (or the shortcut / auto-fill step) on an application page: the **address of that page** (`GET /api/extension/prepared?url=…`) so the server can return the application it prepared for that job; if it returns your CV file, the extension downloads it (`GET /api/extension/resume/…`) and attaches it to the page's CV upload field;
  - after a fill: a small event (`filled`, the page address, the application id, a time) — and `submitted` **only when you press "I submitted it"** (`POST /api/extension/sync`);
  - when you disconnect: a sign-out request (`POST /api/auth/logout`), then the session token is deleted from your browser.
- The extension **never** asks the server about LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf or Jadarat pages, and does not fill them.
- What the Wazifati server stores and does with your data is described in the **Wazifati service privacy policy** published by the operator of that server (PDPL consent, export and deletion are available from the dashboard).
- **Permissions:** connecting asks Chrome for access to that one server address and for the `identity` permission (Google sign-in). Both are optional and requested only when you press the button.

## 5. Permissions and why they are needed

- `storage`: save your profile, keywords, tracker and settings on your device.
- `sidePanel`: show the full Wazifati AI app in Chrome's side panel.
- `activeTab` + `scripting`: when **you** press "Fill this page" (toolbar popup, side panel) or the shortcut, inject the autofill script into the current tab only; with "auto-fill each step" switched on for a tab, only that tab, until you switch it off or close it.
- `alarms` + `notifications`: follow-up reminders and the optional daily "new jobs match you" message.
- Host access to `boards-api.greenhouse.io`, `api.lever.co`, `api.smartrecruiters.com`: download public job listings.
- **Optional, requested at runtime only:** access to employer application sites you choose (Greenhouse, Lever, Workday, SmartRecruiters, Google Forms, Microsoft Forms or a specific careers site); the AI providers you enable; your Wazifati server address; and `identity` for Google sign-in.

## 6. What the extension does not do

- It does not sell, rent or share your data, or use it for advertising or credit decisions.
- It does not read, scrape or automate LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf or Jadarat; it only opens their search pages for you.
- It does not read your email, messages or browsing history, and never ticks consent/terms boxes for you.

## 7. Your control

- **Export:** Settings → "Download backup (JSON)"; Tracker → JSON or CSV.
- **Delete:** Settings → "Delete all my data" deletes everything stored by the extension (and signs out of the cloud). Uninstalling also deletes it. Cloud data is exported or deleted from the Wazifati dashboard (Privacy).
- **Disconnect:** Options → Wazifati cloud → Disconnect, at any time. The extension keeps working on your device.

## 8. Children

Intended for job seekers aged 16 and over.

## 9. Chrome Web Store Limited Use

The use of information received from Google APIs and Chrome extension APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## 10. Changes and contact

Changes are published with a new effective date and noted in the release notes. Questions: <https://github.com/yaj3es-netizen/wazifati-ai/issues>, or the contact address of the Wazifati service you use.

---

## سياسة الخصوصية (ملخص بالعربية)

- **تعمل الإضافة على جهازك بالكامل** افتراضيًا: لا خوادم ولا حسابات ولا تحليلات ولا إعلانات. كل بياناتك محفوظة في متصفحك فقط (`chrome.storage.local`).
- تُقرأ سيرتك الذاتية **محليًا** ولا تُرفع من الإضافة.
- **لا تُرسل الإضافة طلبات التوظيف أبدًا** ولا ترسل بريدًا أو رسائل واتساب نيابةً عنك؛ تعبّئ الحقول عند ضغطك، وأنت من يراجع ويضغط «إرسال».
- **سحابة وظيفتي اختيارية:** فقط إذا ضغطت «تسجيل الدخول عبر Google» أو أدخلت رمز الربط، تتصل الإضافة بعنوان خادم وظيفتي الظاهر في الإعدادات. عندها تُرسل: طلب ملفك (لتعبئة الحقول الفارغة فقط)، و**عنوان صفحة التقديم** عند ضغطك «عبّئ هذه الصفحة» لجلب الطلب المجهّز وسيرتك، وحدثًا صغيرًا بعد التعبئة، وحدث «قُدّم» **فقط عندما تضغط «قدّمت الطلب»**. لا تسأل الخادم أبدًا عن صفحات LinkedIn وIndeed وبيت.كوم وGulfTalent وNaukrigulf وجدارات.
- تسجيل الدخول عبر Google يتم في نافذة Google نفسها؛ لا ترى الإضافة كلمة مرورك. يمكنك قطع الاتصال في أي وقت، وتبقى الإضافة تعمل على جهازك.
- **الذكاء الاصطناعي اختياري** ومغلق افتراضيًا، ويعمل بمفاتيحك أنت فقط عند ضغط زر الذكاء الاصطناعي.
- التصدير والحذف: الإعدادات ← «تنزيل نسخة احتياطية» و«حذف جميع بياناتي». بيانات السحابة تُصدَّر أو تُحذف من لوحة وظيفتي (الخصوصية).
