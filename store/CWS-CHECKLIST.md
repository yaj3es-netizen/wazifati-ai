# Chrome Web Store checklist: Wazifati AI 2.2.2

Everything to paste into the developer dashboard (https://chrome.google.com/webstore/devconsole), field by field.
Store copy lives in `store/listing.md`; permission justifications in `store/permissions.md`.

## Package (Package tab, upload)

- File: `dist/wazifati-ai-2.2.2.zip` — 1,179,100 bytes, `manifest.json` at the root, version `2.2.2`.
- SHA-256: `2c9559cc847bbda82c843024c6930e2e7e8607d24bc22132630eb6b452f71e7a` (also in `dist/SHA256SUMS.txt`).
- Manifest V3, minimum Chrome 116. Permissions: `storage, sidePanel, activeTab, scripting, alarms, notifications, contextMenus`;
  host `https://*/*`; optional host `http://*/*`. No remote code.

## Store listing tab

| Field | Value |
|---|---|
| Name (EN) | Wazifati AI: Job Assistant for Saudi Arabia and the Gulf |
| Name (AR) | وظيفتي: مساعد البحث عن عمل في السعودية والخليج |
| Summary (EN) | Jobs in your city in Saudi Arabia and the GCC from company sites, LinkedIn and hiring posts. Autofill, tracker, Arabic and English. |
| Summary (AR) | وظائف في مدينتك بالسعودية والخليج من مواقع الشركات وLinkedIn ومنشورات التوظيف، مع تعبئة النماذج ومتابعة الطلبات. |
| Category | Productivity, Workflow & Planning |
| Language | English (default) + Arabic |
| Homepage URL | https://github.com/yaj3es-netizen/wazifati-ai |
| Support URL | https://github.com/yaj3es-netizen/wazifati-ai |
| Privacy policy URL | https://github.com/yaj3es-netizen/wazifati-ai/blob/main/PRIVACY.md |
| Mature content | No |

- Detailed description EN and AR: copy from `store/listing.md` ("Detailed description" sections).
- Single purpose: copy from `store/listing.md` ("Single purpose" line).

## Graphic assets

| Asset | File |
|---|---|
| Store icon 128×128 | `extension/icons/icon128.png` (512 px master: `store/icon-512.png`) |
| Screenshot 1 — jobs in your city | `store/screenshots/store-1.png` (1280×800) |
| Screenshot 2 — see how you match | `store/screenshots/store-2.png` |
| Screenshot 3 — track every application | `store/screenshots/store-3.png` |
| Screenshot 4 — send from Gmail or WhatsApp | `store/screenshots/store-4.png` |
| Screenshot 5 — fill the form | `store/screenshots/store-5.png` |
| Small promo tile 440×280 | `store/promo-small-440x280.png` |

Screenshots recomposed 2026-12-25 from the v2.2.2 E2E captures (`store/screenshots/raw/v22-*.png`).

## Privacy practices tab

- Data usage declarations and certifications: copy from `store/listing.md` ("Privacy practices tab" section).
- Permission justifications: copy the table from `store/permissions.md`.
- Remote code: No.

## Notes for reviewer

Copy the numbered test steps from `store/listing.md` ("Reviewer notes" section).

## Submit

1. Upload `dist/wazifati-ai-2.2.2.zip`, fill the listing and privacy tabs above.
2. Submit for review with auto-publish on.
3. Rejection or reviewer mail goes to yaaajes@gmail.com (the same account that took Umal.ai live).
