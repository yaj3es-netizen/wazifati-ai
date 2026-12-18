# Permission justifications (Chrome Web Store "Privacy practices" → "Permission justification")

| Permission | Justification (paste-ready) |
|---|---|
| `storage` | Saves the user's profile, search keywords, tracked applications and settings locally in chrome.storage.local so they persist between sessions. No data is sent to any server. |
| `sidePanel` | The extension's whole user interface (profile, keywords, jobs, tracker, outreach, settings) is shown in Chrome's side panel next to the job page the user is viewing. |
| `activeTab` | When the user presses "Fill this page" or the keyboard shortcut, Wazifati AI gets temporary access to the current tab only, to fill the application form the user is looking at. No access to other tabs or browsing history. |
| `scripting` | Used together with activeTab to inject the autofill scripts (bundled in the package) into the current tab when, and only when, the user asks. If the user switches on "Auto-fill each step" for one tab, the same bundled script fills new fields as the user moves through that form's pages (that tab only; it stops when the tab closes or the user switches it off). The script fills form fields and never clicks Next/Submit or submits the form. Also used to place AI-drafted answers (highlighted for review) into open questions when the user presses that button. |
| `alarms` | Schedules follow-up reminders for applications on the date the user chooses (7 days after applying, or 5 days when the user prepares an Apply kit), and one daily check for new matching jobs (the user can switch it off). |
| `notifications` | Shows follow-up reminders and the optional daily "N new jobs match you" message. Clicking opens the saved job or the Wazifati AI panel. |
| Host: `https://boards-api.greenhouse.io/*` | Downloads public job listings from the official Greenhouse Job Board API for the companies in the user's list. Requests contain no personal data. |
| Host: `https://api.lever.co/*` | Downloads public job listings from Lever's official public Postings API. Requests contain no personal data. |
| Host: `https://api.smartrecruiters.com/*` | Downloads public job listings from SmartRecruiters' public Posting API (optionally filtered by country, e.g. "sa"). Requests contain no personal data. |
| Optional host: `https://*.greenhouse.io/*`, `https://jobs.lever.co/*`, `https://*.myworkdayjobs.com/*`, `https://*.smartrecruiters.com/*` | Requested at runtime only if the user clicks "Allow" in Settings, so that one-click autofill also works on embedded employer application forms on these applicant-tracking systems. |
| Optional host: `https://docs.google.com/forms/*`, `https://forms.office.com/*`, `https://forms.microsoft.com/*`, `https://forms.cloud.microsoft/*` | Requested at runtime only when the user asks Wazifati AI to fill a Google Form or Microsoft Form (needed so "Auto-fill each step" keeps working when the form loads its next page). |
| Optional host: `https://generativelanguage.googleapis.com/*`, `https://api.groq.com/*`, `https://openrouter.ai/*`, `https://api.cerebras.ai/*`, `https://api.mistral.ai/*` | Requested at runtime only for the AI providers the user enables with their own API key (optional free AI). Requests are sent only when the user presses an AI button. No keys are bundled. |
| Optional host: `https://*/*` | Requested per site at runtime (Chrome shows the exact site) when the user presses "Allow on this site" to autofill a specific employer careers site, or when the user configures their own OpenAI-compatible AI address in Settings. Never requested at install. |

**Remote code:** none. All JavaScript is in the package (CSP `script-src 'self'`). pdf.js and mammoth.js are vendored, pinned and unmodified. AI responses (from Chrome's on-device Prompt API or a user-enabled provider) are treated as plain text and never executed. Chrome's built-in AI uses no extra permission.

**Single purpose:** help job seekers find relevant jobs and prepare, fill and track their own applications. Search links, autofill, the tracker and outreach drafts all serve that purpose. Nothing is sent or submitted without the user's action.
