# Wazifati AI (وظيفتي) – Privacy Policy

**Effective date:** 18 December 2026 · **Applies to:** the Wazifati AI Chrome extension, version 2.0.0 and later. Wazifati AI is the successor of the Fursa extension (v1.0.0–v1.1.0); this policy replaces Fursa's policy of 17 December 2026.

Wazifati AI helps job seekers in Saudi Arabia and the GCC find jobs, broaden search keywords in Arabic and English, fill job applications faster and track them. It is built so that **your data stays on your device**.

## 1. Summary

- Wazifati AI has **no servers, no user accounts, no analytics, no advertising and no tracking**.
- Everything you enter (your profile, keywords, tracked applications, settings) is stored **only in your browser** using `chrome.storage.local`.
- Your CV file is read **locally** in your browser. It is never uploaded by Wazifati AI.
- Wazifati AI **never sends emails or WhatsApp messages for you**. It only opens a draft (Gmail compose, your email app, or WhatsApp) that you review and send yourself.
- Wazifati AI **never submits job applications**. Autofill only fills fields when you press the button or the keyboard shortcut, and you review and press Submit.
- The optional AI feature is **off by default**. Data is sent to an AI provider **only when you enable that provider and press an AI button**. Chrome's built-in AI (Gemini Nano) runs **on your device**: nothing leaves your computer. Wazifati AI contains **no shared API keys**.
- The answer bank only saves an answer you typed into a form **after you agree** (or automatically, only if you choose that setting), and never stores passwords, card numbers or ID/Iqama numbers.

## 2. Data Wazifati AI handles

| Data | Where it is kept | Who it is sent to |
|---|---|---|
| CV file | Neither the file nor its full text is stored. Only the profile fields extracted from it (below) are kept. | Nobody (parsed locally with pdf.js / mammoth.js) |
| Profile (name, email, phone, city, nationality, ID/Iqama type, notice period, expected salary, education, GPA, skills, experience, links, optional gender, cover letter) | `chrome.storage.local` | Only to the web page **you** choose to autofill, at the moment you press "Fill form" |
| Keywords and chosen locations | `chrome.storage.local` | Put into search URLs **you** open (for example a LinkedIn or Bayt search page) |
| Tracked applications, notes, reminders (also shown on the full-page dashboard, which reads the same local data) | `chrome.storage.local` | Nobody |
| Last search results (job titles, companies, links, match scores) for the results list and the dashboard's "Top matches" | `chrome.storage.local` | Nobody |
| Answer bank (questions and your own answers) | `chrome.storage.local` | Only to the web page **you** choose to fill, and (if you press an AI button) as context to the AI provider you enabled |
| AI usage counters and cooldowns, "seen job" IDs for the daily nudge | `chrome.storage.local` (and `chrome.storage.session` for which tabs have "auto-fill each step" on) | Nobody |
| Settings and optional AI API keys | `chrome.storage.local` (keys are excluded from backup files) | Each key is sent only to its own provider, and only when you press an AI button or "Test AI" |

## 3. Network requests Wazifati AI makes

1. **Public job feeds:** when you press "Find my jobs" (first run) or "Find jobs", Wazifati AI downloads public job listings from `boards-api.greenhouse.io`, `api.lever.co` and `api.smartrecruiters.com` for the listed companies. These requests contain **no personal data** (only the company identifier and, for SmartRecruiters, a country code such as `sa`).
2. **Optional AI (off by default):**
   - **Chrome built-in AI (Gemini Nano):** runs on your device through Chrome's Prompt API. Wazifati AI sends nothing over the network for it. Chrome may download the model once (from Google) the first time it is used.
   - **Cloud providers you enable** (Google AI Studio/Gemini, Groq, OpenRouter, Cerebras, Mistral or your own OpenAI-compatible endpoint): only when you press an AI button (or "Test AI"), Wazifati AI sends a short prompt to the **first available provider you enabled**, using **your own key**. The prompt contains a short summary of your profile (name, degree, university, graduation year, titles, skills, experience lines, summary, city), and depending on the button: the question text from the form, the job title/company, or the text you asked to translate. If that provider is busy or out of quota, the same prompt goes to the next provider you enabled. Your use of each provider is governed by its own privacy policy; note that free tiers (for example Google AI Studio's) may let the provider use prompts to improve its products.
3. **Daily nudge (on by default, can be switched off):** once a day the extension downloads the same public job feeds as in point 1 to count new matches and show a notification. No personal data is sent.
4. **Pages you open:** search links, Gmail compose and WhatsApp (`wa.me`) open in a normal browser tab. What you then do on those sites is governed by their own policies.

Wazifati AI makes no other network requests. It loads no remote code.

## 4. Permissions and why they are needed

- `storage`: save your profile, keywords, tracker and settings on your device.
- `sidePanel`: show the Wazifati AI app in Chrome's side panel.
- `activeTab` + `scripting`: when **you** press "Fill this page" or the shortcut, inject the autofill script into the current tab only. If you switch on "Auto-fill each step" for a tab, Wazifati AI fills the new fields that appear in **that tab only**, until you switch it off or close the tab.
- `alarms` + `notifications`: remind you to follow up on applications on the date you choose, and (optional) the daily "new jobs match you" message.
- Host access to `boards-api.greenhouse.io`, `api.lever.co`, `api.smartrecruiters.com`: download public job listings.
- **Optional** host access (asked at runtime, only if you agree): employer application sites (Greenhouse, Lever, Workday, SmartRecruiters, Google Forms, Microsoft Forms or a specific careers site) so autofill can run with one click, and the addresses of the AI providers you enable.

## 5. What Wazifati AI does not do

- It has **no cloud backend**: there is no Wazifati AI server, sign-in or sync. Optional cloud sync may be offered in the future; if it is, it will be opt-in, described in this policy before release, and the extension will keep working fully without it.
- It does not sell, rent or share your data. It does not use your data for advertising, creditworthiness or any purpose unrelated to your job search.
- It does not read, scrape or automate LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf or Jadarat. It only opens their search pages for you.
- It does not read your email, messages or browsing history.
- No human can read your data, because it never leaves your device.

## 6. Your control

- **Export:** Settings → "Download backup (JSON)"; Tracker → export JSON or CSV; Dashboard → "Download full backup (JSON)" / "Export tracker (CSV)".
- **Move from Fursa:** an in-place update keeps your data; a Fursa backup file can be restored on the first screen or in the dashboard. Nothing is uploaded during migration.
- **Delete:** Settings → "Delete all my data" removes everything immediately. Uninstalling the extension also deletes all of its stored data.
- **Correct:** edit any field in the Profile tab at any time.

## 7. Children

Wazifati AI is intended for job seekers aged 16 and over.

## 8. Chrome Web Store Limited Use statement

The use of information received from Google APIs and Chrome extension APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## 9. Changes

If this policy changes, the new version will be published in this repository with a new effective date, and material changes will be noted in the extension's release notes.

## 10. Contact

Questions or requests: open an issue at <https://github.com/yaj3es-netizen/wazifati-ai/issues>.

---

## سياسة الخصوصية (ملخص بالعربية)

- وظيفتي تعمل محليًا بالكامل: لا خوادم ولا حسابات مستخدمين ولا مزامنة سحابية، ولا تستخدم أدوات تحليل أو إعلانات أو تتبّع.
- كل ما تُدخله (الملف الشخصي، الكلمات، الطلبات، الإعدادات) يُحفظ في متصفحك فقط عبر `chrome.storage.local`، ولا يُحفظ ملف السيرة نفسه.
- تُقرأ سيرتك الذاتية على جهازك ولا تُرفع إلى أي مكان.
- لا ترسل وظيفتي أي بريد أو رسالة واتساب نيابةً عنك؛ تفتح مسودة فقط وأنت من يرسلها.
- لا ترسل وظيفتي طلبات التوظيف أبدًا؛ التعبئة تعمل عند ضغطك فقط، وأنت تراجع وتضغط «إرسال».
- تجلب وظيفتي الوظائف العامة من واجهات Greenhouse وLever وSmartRecruiters دون إرسال أي بيانات شخصية.
- ميزة الذكاء الاصطناعي اختيارية ومعطّلة افتراضيًا. لا تُرسل أي بيانات لخدمة ذكاء اصطناعي إلا إذا فعّلتها بنفسك وضغطت زر الذكاء الاصطناعي، وبمفتاحك أنت. ذكاء Chrome المدمج (Gemini Nano) يعمل على جهازك ولا يرسل شيئًا. لا توجد مفاتيح مشتركة داخل وظيفتي.
- «إجاباتي» تحفظ إجابتك عن سؤال جديد بعد موافقتك فقط (أو تلقائيًا إذا اخترت ذلك)، ولا تحفظ أبدًا كلمات المرور أو أرقام البطاقات أو أرقام الهوية/الإقامة.
- لا تقرأ وظيفتي ولا تؤتمت مواقع LinkedIn وIndeed وبيت.كوم وGulfTalent وNaukrigulf وجدارات؛ تفتح صفحات البحث فقط.
- يمكنك تصدير بياناتك أو حذفها كلها في أي وقت من الإعدادات أو لوحة المتابعة، وإزالة الإضافة تحذف بياناتها.
- وظيفتي هي امتداد لإضافة «فرصة»: التحديث في المكان نفسه يحافظ على بياناتك، ويمكن استرجاع نسخة «فرصة» الاحتياطية دون رفع أي شيء.
