# وظيفتي AI | Wazifati AI — Chrome extension

**An Arabic-first AI job application assistant for Saudi Arabia and the Gulf.** One CV, one location, one click: upload your CV, pick where you want to work, and on any employer application page press **«عبّئ هذه الصفحة» / Fill this page**. The extension works **fully offline on your device**; connecting it to your **Wazifati cloud** account is optional and lets it fill the applications your dashboard prepared (with your CV attached). **You always review and press Submit yourself.**

[العربية](#بالعربية) · [Privacy](PRIVACY.md) · [Tests](TESTING.md) · [Changelog](CHANGELOG.md) · Release: `dist/wazifati-extension-1.0.0.zip` (SHA-256 in `dist/SHA256SUMS.txt`)

| Popup (AR) | Side panel (AR) | Options – cloud (AR) | Side panel (EN) |
|---|---|---|---|
| ![](store/screenshots/raw/ar-popup-filled.png) | ![](store/screenshots/raw/ar-sidepanel.png) | ![](store/screenshots/raw/ar-options-connected.png) | ![](store/screenshots/raw/en-sidepanel.png) |

## What it does

- **5-step setup (same as the web app):** upload CV → check name/mobile/email → where do you want to work (city chips, free text, remote) → job types → start. CV parsing is local (pdf.js / mammoth.js), Arabic and English.
- **Toolbar popup:** one big **Fill this page** button, **Open Wazifati panel**, **Settings**. Shortcut <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>.
- **Universal autofill:** Greenhouse, Lever, Workday, SmartRecruiters, Google Forms, Microsoft Forms and generic forms (ARIA widgets, shadow DOM, iframes, multi-step "auto-fill each step"), Arabic/English question matching, answer bank. Never submits, never presses Next, never ticks consent boxes, refuses LinkedIn / Indeed / Bayt / GulfTalent / Naukrigulf / Jadarat.
- **Find jobs:** live openings from 40 public company boards with a match score; one-click search links for job sites (links only).
- **Apply kit, tracker, reminders, outreach drafts** (Gmail / WhatsApp open as drafts), optional free AI with your own keys.
- **Optional Wazifati cloud:** Sign in with Google (`chrome.identity.launchWebAuthFlow`) or a pairing code; profile sync; prepared applications (profile fields, cover letter, claim-checked answers, CV file) on "Fill this page"; "I submitted it" reports back. Contract: [`docs/API.md`](../../docs/API.md) §2 and §11.

## Install (unpacked)

1. Unzip `dist/wazifati-extension-1.0.0.zip` into a folder you keep.
2. Open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked**, choose the folder with `manifest.json`.
3. Pin **وظيفتي AI** from the puzzle menu and click it. The welcome page opens on first install; **Open Wazifati panel** starts the 5-step setup.

Requires Chrome 116+.

## For the operator: connecting the extension to your backend

1. **Default server address (baked in at build):** edit `config/extension.config.json`:
   ```json
   { "backendUrl": "https://wazifati.example.com", "dashboardUrl": "https://wazifati.example.com", "googleClientId": "", "googleAuthUrl": "https://accounts.google.com/o/oauth2/v2/auth" }
   ```
   or set `WAZIFATI_BACKEND_URL` / `WAZIFATI_DASHBOARD_URL` / `WAZIFATI_GOOGLE_CLIENT_ID`, then `node tools/build.mjs`. `https://` only (plain `http://` is accepted for `localhost`/`127.0.0.1`). Users can still change the address in **Options → Wazifati cloud**. With no default, the address field is shown to the user.
2. **Google sign-in for the extension** (optional — the pairing code works without it): the extension asks Google for an access token with `chrome.identity.launchWebAuthFlow` (`response_type=token`, scopes `openid email profile`) and sends it to `POST /api/auth/extension/token`. In Google Cloud Console create (or reuse) an OAuth client of type **Web application** and add the authorised redirect URI **`https://<extension-id>.chromiumapp.org/`** (the id is shown on `chrome://extensions`; it is fixed once the extension is published, or pin it with a `key` during development). Put that client id in the backend's `GOOGLE_EXTENSION_CLIENT_ID` (served to the extension by `GET /api/config`), or as `googleClientId` in the build config. The backend validates the token audience against `GOOGLE_EXTENSION_CLIENT_ID` or `GOOGLE_CLIENT_ID`.
3. **Pairing code:** the dashboard calls `POST /api/auth/extension/pair` and shows a 6-character code; the user types it in the extension (`POST /api/auth/extension/exchange`).
4. **CORS** is not needed: the extension calls the backend with a runtime host permission for that origin and `Authorization: Bearer <token>` (no cookies).

## Development

```bash
npm ci && npx playwright install chromium   # (Linux: also `npx playwright install-deps chromium`)
npm run test:unit         # parser, keywords, matching, tracker, AI rotation, answer bank, cloud client, design rules + browser fixtures
npm run test:e2e          # core flows in the real extension
npm run test:e2e-simple   # 5-step setup and simple mode in an Arabic browser
npm run test:e2e-cloud    # Wazifati cloud against a mock backend + AR/EN screenshots
npm run build             # dist/wazifati-extension-<version>.zip + SHA256SUMS.txt (reproducible)
sh tools/test-pass.sh N   # build → unzip → all suites on the release artifact → test-output/passes.txt
python3 tools/make_icons.py; node tools/store-images.mjs; sh tools/build-privacy-page.sh
```

Layout: `extension/` (the shipped files: `manifest.json`, `popup.html`, `options.html`, `sidepanel.html`, `background.js`, `js/`, `content/`, `css/`, `fonts/`, `lib/`, `data/`, `_locales/`), `config/` (operator build config), `tests/`, `tools/`, `store/` (listing, permission justifications, artwork), `licenses/`.

MV3 rules kept: no remote code or `eval` (CSP `script-src 'self'`), minimal required permissions (`storage`, `sidePanel`, `activeTab`, `scripting`, `alarms`, `notifications` + three public job-API hosts); `identity` and every other host are optional and requested at runtime.

---

## بالعربية

**وظيفتي AI** مساعدك الذكي للتوظيف في السعودية والخليج، بالعربية أولًا. ارفع سيرتك، اختر أين تريد أن تعمل، وفي أي صفحة تقديم اضغط **«عبّئ هذه الصفحة»**. تعمل الإضافة **دون اتصال وعلى جهازك بالكامل**، وربطها بحسابك في **سحابة وظيفتي** اختياري ويتيح تعبئة الطلبات التي جهّزتها لوحتك مع إرفاق سيرتك. **أنت دائمًا من يراجع ويضغط «إرسال».**

- **إعداد من 5 خطوات:** السيرة ← البيانات ← أين تريد أن تعمل ← نوع الوظائف ← ابدأ.
- **نافذة شريط الأدوات:** زر كبير «عبّئ هذه الصفحة»، و«افتح لوحة وظيفتي»، و«الإعدادات».
- **تعبئة شاملة** لنماذج الشركات ونماذج Google وMicrosoft، مع «عبّئ كل خطوة تلقائيًا» و«إجاباتي». لا تضغط «إرسال» أبدًا، ولا تعمل في LinkedIn وIndeed وبيت.كوم وGulfTalent وNaukrigulf وجدارات.
- **سحابة وظيفتي (اختياري):** تسجيل الدخول عبر Google أو برمز الربط من اللوحة، مزامنة الملف، وتعبئة الطلب المجهّز وإرفاق السيرة، ثم «قدّمت الطلب» لتعرف اللوحة.

**التثبيت:** فك ضغط `dist/wazifati-extension-1.0.0.zip` ← افتح `chrome://extensions` ← فعّل «وضع المطوّر» ← «تحميل إضافة غير مضغوطة» ← اختر المجلد ← ثبّت أيقونة وظيفتي AI.
