# وظيفتي AI | Wazifati AI — المنصّة (Platform v0.1)

<div dir="rtl">

**سيرة ذاتية واحدة + موقع واحد + ضغطة واحدة.** مساعد عربي أولاً يبحث عن الوظائف في السعودية والخليج، يطابقها مع سيرتك الذاتية، يجهّز الطلبات والرسائل، ويتابعها لك — ولا يُرسل شيئاً باسمك إلا بموافقتك.

> هذا الفرع (`platform`) يحمل **المنصّة الكاملة**: الخادم (FastAPI) + لوحة التحكم (Next.js) + إضافة كروم المتصلة بالسحابة.
> الفرع الرئيسي `main` يحمل **إضافة كروم المستقلة** (الإصدارات v2.x) التي تعمل بدون خادم.

## ما هو؟

خمس خطوات للمستخدم:

1. ارفع سيرتك الذاتية (PDF / Word) — تُقرأ تلقائياً بالعربية والإنجليزية.
2. اختر موقعك (مدينة، حي، أو «عن بُعد»).
3. اربط Gmail (اختياري) — لإرسال الطلبات بعد موافقتك.
4. اربط واتساب (اختياري) — ملخص يومي وطلبات الموافقة عبر WhatsApp Business الرسمي.
5. **ابدأ البحث عن وظيفة.**

بعدها يعمل الوكلاء في الخلفية:

| الوكيل | ماذا يفعل |
|---|---|
| قارئ السيرة | يستخرج الاسم، المهارات، الخبرة، المسمّيات |
| تحليل المنطقة | يجد جهات التوظيف حول موقعك (Google Places أو OpenStreetMap مجاناً) |
| بحث الشركات | يقرأ صفحات الوظائف الرسمية للشركات |
| اكتشاف الوظائف | Greenhouse / Lever / Ashby / Workable / SmartRecruiters + مصادر خليجية + SearXNG |
| المطابقة | درجة توافق مع تفصيل الأسباب (pgvector عند توفر مفتاح Gemini) |
| كاتب الطلبات | خطاب تقديم وإجابات مبنية على حقائق سيرتك فقط |
| الموافقات | كل رسالة تنتظر موافقتك (موافقة جماعية بضغطة واحدة) |
| المتابعة | تتبّع الطلبات، الردود، المقابلات |

**مبادئ ثابتة:** لا أتمتة على LinkedIn / Indeed / Bayt / GulfTalent / Naukrigulf / جدارات؛ لا تجاوز لـ CAPTCHA أو OTP؛ لا اختلاق لحقائق؛ واتساب عبر واجهة Meta الرسمية فقط؛ المستخدم النهائي مجاني وبدون إعلانات، والمشغّل هو من يضع المفاتيح والحدود اليومية.

## البنية

```
backend/                 FastAPI + SQLAlchemy + Alembic (PostgreSQL/pgvector أو SQLite للتجربة)، عامل RQ، مُجدوِل
apps/web/                لوحة Next.js، RTL عربي افتراضياً + إنجليزي، فاتح/داكن، WCAG 2.1 AA
apps/chrome-extension/   إضافة Chrome MV3 v1.0.0 (تعمل محلياً، ومتصلة اختيارياً بالسحابة) — dist/wazifati-extension-1.0.0.zip
infrastructure/          docker-compose: postgres · redis · searxng · api · worker · scheduler · web · caddy (HTTPS تلقائي)
docs/API.md              عقد الواجهة البرمجية بين الخادم واللوحة والإضافة
```

## التثبيت والتشغيل (خادم واحد VPS)

```bash
git clone -b platform https://github.com/yaj3es-netizen/wazifati-ai.git
cd wazifati-ai
cp .env.example .env          # عبّئ القسم REQUIRED على الأقل
cd infrastructure && docker compose --env-file ../.env up -d --build
```

ثم افتح `https://<DOMAIN>` . الترحيلات (migrations) تعمل تلقائياً عند تشغيل الـ api.

### متغيرات البيئة

كل المتغيرات موثّقة في [`.env.example`](.env.example). المطلوب فقط:

| المتغير | الغرض |
|---|---|
| `POSTGRES_PASSWORD` | كلمة مرور قاعدة البيانات |
| `SECRET_KEY` | توقيع الجلسات |
| `FERNET_KEY` | تشفير رموز OAuth وملفات السير الذاتية |
| `SEARXNG_SECRET` | محرك البحث المجاني الداخلي |
| `PUBLIC_URL` / `DOMAIN` | عنوان اللوحة (HTTPS تلقائي عبر Caddy) |

الاختيارية (بدونها تعمل بدائل مجانية أو تُطفأ الميزة): `GOOGLE_CLIENT_ID/SECRET` (تسجيل الدخول + Gmail)، `GOOGLE_MAPS_API_KEY` (البديل: OpenStreetMap)، `WHATSAPP_*` (Meta Cloud API)، `GEMINI/GROQ/OPENROUTER_API_KEY` (البديل: قوالب بدون ذكاء اصطناعي)، `HUNTER_API_KEY`، `BRAVE_SEARCH_API_KEY`. الحدود اليومية لكل مستخدم `QUOTA_*` قابلة للتعديل مباشرة من صفحة `/admin`.

### تشغيل محلي للتطوير (بدون Docker)

```bash
# الخادم — SQLite
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt
export DATABASE_URL=sqlite:////tmp/wz.db SECRET_KEY=dev-secret-0123456789abcdef0123456789 RUN_JOBS_INLINE=true DEV_MODE=true
alembic upgrade head && uvicorn app.main:app --port 8000      # http://localhost:8000/api/docs

# اللوحة
cd apps/web && npm ci && API_ORIGIN=http://127.0.0.1:8000 npm run dev   # http://localhost:3000

# الإضافة
cd apps/chrome-extension && npm ci && npm run build   # ثم chrome://extensions ← Load unpacked ← extension/
```

## الاختبارات

```bash
cd backend && pytest                                   # 90 اختباراً، بدون شبكة (ردود HTTP مسجّلة)
cd apps/web && npx playwright install chromium && npm run check   # typecheck + lint + build + حجم الحزمة + e2e
cd apps/chrome-extension && npm test                   # وحدات + e2e (محلي + مبسّط + سحابي)
```

النتائج التفصيلية في [`TESTING.md`](TESTING.md) و `apps/web/TESTING.md` و `apps/chrome-extension/TESTING.md`.

## ما ينتظر مفاتيح المشغّل

التحقق الحيّ من **Gmail** و**WhatsApp** و**Google Maps** ينتظر مفاتيح Google Cloud وتطبيق Meta الخاصة بالمشغّل. الكود مختبر بالكامل على ردود مسجّلة، والبدائل المجانية (OpenStreetMap، SearXNG، روابط wa.me) تعمل الآن. خطوات الإعداد في التعليقات داخل `.env.example`.

</div>

---

## English summary

Wazifati AI is an Arabic-first, one-CV / one-location / one-click job application assistant for Saudi Arabia and the GCC: FastAPI backend with discovery, matching, writing, approval and tracking agents; a Next.js RTL dashboard; and a Chrome MV3 extension that fills prepared applications (never auto-submits). Deploy with `infrastructure/docker-compose.yml` after copying `.env.example` to `.env`. Tests: `pytest` (backend), `npm run check` (dashboard), `npm test` (extension). Live Gmail / WhatsApp / Google Maps verification is pending the operator's Google Cloud and Meta keys; free fallbacks (OpenStreetMap, SearXNG, wa.me links) work without them.

This `platform` branch holds the full stack. The `main` branch holds the standalone extension (v2.x releases).

License: MIT. Third-party notices: `apps/chrome-extension/licenses/`.
