# Permission justifications (Chrome Web Store → Privacy practices → Permission justification)

| Permission | Justification (paste-ready) |
|---|---|
| `storage` | Saves the user's profile, keywords, tracked applications, answers and settings locally in chrome.storage.local so they persist between sessions. If the user connects the optional Wazifati cloud, the session token is kept here too. |
| `sidePanel` | The full app (find jobs, applications, answers, settings) is shown in Chrome's side panel next to the job page the user is viewing. Opened from the toolbar popup. |
| `activeTab` | When the user presses "Fill this page" (toolbar popup or side panel) or the keyboard shortcut, the extension gets temporary access to the current tab only, to fill the application form the user is looking at. |
| `scripting` | Injects the bundled autofill scripts into the current tab when, and only when, the user asks (and, if the user switches on "Auto-fill each step" for one tab, into that tab's next form pages until switched off or closed). The script fills form fields, attaches the user's own CV file when the user connected Wazifati cloud, and never clicks Next/Submit or submits a form. |
| `alarms` | Follow-up reminders on the date the user chooses, and one optional daily check for new matching jobs. |
| `notifications` | Shows follow-up reminders and the optional daily "N new jobs match you" message. |
| Host: `https://boards-api.greenhouse.io/*`, `https://api.lever.co/*`, `https://api.smartrecruiters.com/*` | Downloads public job listings from the official public job-board APIs. Requests contain no personal data. |
| Optional permission: `identity` | Requested at runtime only when the user presses "Sign in with Google" to connect their own Wazifati cloud account (optional). Used solely for chrome.identity.launchWebAuthFlow (Google's sign-in window, scopes openid email profile); the resulting token is exchanged once with the user's Wazifati server for a session. |
| Optional host: `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*` | Requested per site at runtime (Chrome shows the exact site): (a) the user's Wazifati server address when they connect the optional cloud account (localhost only for self-hosted development servers); (b) a specific employer careers site when the user presses "Allow on this site" to autofill it; (c) a custom OpenAI-compatible AI address the user configures. Never requested at install. |
| Optional host: `https://*.greenhouse.io/*`, `https://jobs.lever.co/*`, `https://*.myworkdayjobs.com/*`, `https://*.smartrecruiters.com/*`, `https://docs.google.com/forms/*`, `https://forms.office.com/*`, `https://forms.microsoft.com/*`, `https://forms.cloud.microsoft/*` | Requested at runtime only if the user allows one-click autofill on these application systems (needed so "Auto-fill each step" keeps working when a form loads its next page). |
| Optional host: `https://generativelanguage.googleapis.com/*`, `https://api.groq.com/*`, `https://openrouter.ai/*`, `https://api.cerebras.ai/*`, `https://api.mistral.ai/*` | Requested at runtime only for the AI providers the user enables with their own API key. Requests are sent only when the user presses an AI button. No keys are bundled. |

**Remote code:** none. All JavaScript and fonts are in the package (CSP `script-src 'self'`); no `eval`/`new Function`. Responses from AI providers and from the Wazifati server are treated as data (text/JSON/the user's CV file) and never executed.

**Single purpose:** help job seekers find relevant jobs and prepare, fill and track their own applications. Nothing is submitted or sent without the user's action.
