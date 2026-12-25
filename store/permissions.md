# Permission justifications (Chrome Web Store, Privacy practices, Permission justification)

Matches `extension/manifest.json` (v2.2.2): permissions `storage`, `sidePanel`, `activeTab`, `scripting`, `alarms`, `notifications`, `contextMenus`; host permission `https://*/*`; optional host permission `http://*/*`.

| Permission | Justification (paste-ready) |
|---|---|
| `storage` | Saves the user's profile, a copy of their CV file (for attaching to emails they send), search keywords and filters, saved alerts, tracked applications, saved answers and settings in chrome.storage.local. Nothing is sent to the developer. |
| `sidePanel` | The extension's interface (home, jobs, tracker, profile, settings) is shown in Chrome's side panel next to the page the user is viewing. |
| `activeTab` | When the user presses "Fill page" or the keyboard shortcut, Wazifati AI gets access to the current tab to fill the application form the user is looking at. |
| `scripting` | Injects the bundled autofill script into the current tab when the user asks. With "Fill each step" switched on for a tab, the same script fills new fields as the user moves through that form, in that tab only, until the tab closes or the user switches it off. It fills fields and never submits a form. Also used to place AI drafts (highlighted for review) into open questions when the user presses that button, to read job details when the user saves a job from a page, and to write and send a message in Gmail or WhatsApp Web after the user confirms it. |
| `alarms` | Schedules follow-up reminders on the dates the user sets (7 days after applying by default, 5 days after preparing an application) and the new-job alert check every 6, 12 or 24 hours, as the user chooses (12 by default; alerts can be switched off). |
| `notifications` | Shows follow-up reminders and new-job alerts. Clicking opens the saved job or the Wazifati AI panel. |
| `contextMenus` | Adds two right-click items, "Save job to Wazifati AI" (current page) and "Save linked job to Wazifati AI" (a link), which save the job to the local tracker. |
| Host: `https://*/*` | Job search requests public job listings from many sites: company career sites (Greenhouse, Lever, SmartRecruiters, Workday, Ashby, Workable, Recruitee), public LinkedIn job listings, remote job APIs (Remotive, Himalayas, Jobicy, Remote OK, Working Nomads), local Saudi job sites for Makkah, Jeddah and Taif (Mourjan, public Telegram channel previews on t.me, Tanqeeb, Naukrigulf and, if the user turns it on, Bayt; the last three with the browser's own cookies for those sites, and at most one background tab every 30 minutes when a site asks to check the browser) and Google search results for job posts. It also loads a job posting to compare its skills with the CV, fills the employer form the user opens, and, after the user confirms a message, writes and sends it in Gmail or WhatsApp Web (with the CV attached if the user chooses). Search requests carry only search words, city and date range. Granted at install so search, alerts, filling and sending never stop for a per-site prompt. |
| Optional host: `http://*/*` | Requested only when the user presses "Enable on this site" on a non-secure (http) page they want filled. Chrome shows the exact site. |

**Remote code:** none. All JavaScript is in the package (CSP `script-src 'self'`). pdf.js and mammoth.js are vendored, pinned and unmodified. AI responses (from Chrome's on-device Prompt API or the provider of the user's own API key) are treated as plain text and never executed.

**Single purpose:** help job seekers find relevant jobs and prepare, fill, send and track their own applications. Applications are never submitted by the extension, and each email or WhatsApp message is sent only after the user confirms it.
