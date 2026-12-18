// Autofill integration test: runs content/autofill.js inside Chromium against local ATS-like fixtures.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, '../extension/content/autofill.js');
const textmatch = path.join(here, '../extension/content/textmatch.js');
const fx = (f) => 'file://' + path.join(here, 'fixtures', f);

export const PROFILE = {
  name: 'Sara Al-Qahtani', firstName: 'Sara', lastName: 'Al-Qahtani', email: 'sara.qahtani@example.com', phone: '+966551234567',
  city: 'Riyadh', country: 'Saudi Arabia', nationality: 'Saudi', idType: 'National ID', expectedSalary: 9000, noticePeriod: 'Immediately',
  gpa: '4.6/5.0', graduationYear: '2023', relocate: 'yes', university: 'King Saud University', degree: 'BSc Computer Science',
  links: { linkedin: 'https://linkedin.com/in/sara-qahtani', github: 'https://github.com/saraq', portfolio: 'https://saraq.dev' },
  coverLetter: 'Dear Hiring Team, I am excited to apply.',
};

// The user's own saved answers (answer bank), deliberately worded differently from the forms' questions.
export const ANSWERS = [
  { id: 'a1', q: 'Do you have a valid driving licence?', a: 'Yes' },
  { id: 'a2', q: 'ما هي البرامج التي تجيدها؟', a: 'Excel; Power BI' },
  { id: 'a3', q: 'Available start date', a: '2027-01-15' },
  { id: 'a4', q: 'Preferred interview time', a: '10:30' },
  { id: 'a5', q: 'Which languages do you speak?', a: 'Arabic, English' },
  { id: 'a6', q: 'How many years of experience do you have?', a: '1' },
  { id: 'a7', q: 'What is your English level?', a: 'Fluent' },
  { id: 'a8', q: 'Tell us about yourself', a: 'I am a CS graduate who loves data.' },
];

export async function runAutofillTests() {
  const results = [];
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext();
  const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); };
  async function fillOn(file, extra = {}) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(fx(file));
    await page.addScriptTag({ path: textmatch });
    await page.addScriptTag({ path: script });
    const res = await page.evaluate(([p, o]) => window.__wazifatiAutofill(p, o), [PROFILE, { lang: 'en', ...extra }]);
    page.__errors = errors;
    await page.waitForTimeout(150);
    return { page, res, errors };
  }
  // Greenhouse
  {
    const { page, res, errors } = await fillOn('greenhouse.html');
    const v = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('input[type=text],textarea')].map((e) => [e.id, e.value])));
    check('greenhouse: platform detected', res.platform === 'greenhouse', res.platform);
    check('greenhouse: first/last/email/phone', v.first_name === 'Sara' && v.last_name === 'Al-Qahtani' && v.email === PROFILE.email && v.phone === PROFILE.phone, JSON.stringify(v));
    check('greenhouse: city, linkedin, website, salary', v['candidate-location'] === 'Riyadh' && v.q1 === PROFILE.links.linkedin && v.q2 === PROFILE.links.portfolio && v.q3 === '9000', JSON.stringify(v));
    check('greenhouse: cover letter', v.cover_letter_text.startsWith('Dear Hiring'), v.cover_letter_text);
    check('greenhouse: not submitted', !(await page.evaluate(() => window.__submitted)));
    check('greenhouse: toast shown', await page.evaluate(() => !!document.getElementById('wazifati-toast-host')));
    check('greenhouse: highlighted', (await page.evaluate(() => document.querySelectorAll('[data-wazifati-filled]').length)) === res.filled, String(res.filled));
    check('greenhouse: no page errors', errors.length === 0, errors.join('; '));
    // idempotent: running again does not overwrite user edits
    await page.fill('#first_name', 'Edited');
    await page.evaluate((p) => window.__wazifatiAutofill(p, { silent: true }), PROFILE);
    check('greenhouse: keeps user edits on re-run', (await page.inputValue('#first_name')) === 'Edited');
    await page.close();
  }
  // Lever
  {
    const { page, res, errors } = await fillOn('lever.html');
    const v = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('input,textarea')].map((e) => [e.name, e.value])));
    check('lever: platform detected', res.platform === 'lever', res.platform);
    check('lever: name/email/phone/location', v.name === 'Sara Al-Qahtani' && v.email === PROFILE.email && v.phone === PROFILE.phone && v.location === 'Riyadh', JSON.stringify(v));
    check('lever: urls', v['urls[LinkedIn]'] === PROFILE.links.linkedin && v['urls[GitHub]'] === PROFILE.links.github && v['urls[Portfolio]'] === PROFILE.links.portfolio, JSON.stringify(v));
    check('lever: comments + org untouched', v.comments.startsWith('Dear') && v.org === '', JSON.stringify(v));
    check('lever: not submitted / no errors', !(await page.evaluate(() => window.__submitted)) && !errors.length, errors.join(';'));
    await page.close();
  }
  // Workday (React-like controlled inputs)
  {
    const { page, res, errors } = await fillOn('workday.html');
    await page.waitForTimeout(200); // let the fake React re-render from state
    const st = await page.evaluate(() => ({ ...window.state }));
    const dom = await page.evaluate(() => [...document.querySelectorAll('input')].map((e) => e.value));
    check('workday: platform detected', res.platform === 'workday', res.platform);
    check('workday: controlled state updated via events', st.first === 'Sara' && st.last === 'Al-Qahtani' && st.email === PROFILE.email && st.phone === PROFILE.phone && st.city === 'Riyadh', JSON.stringify(st));
    check('workday: values survive re-render', dom[0] === 'Sara' && dom[4] === 'Riyadh', JSON.stringify(dom));
    check('workday: country select chosen', st.country === 'Saudi Arabia', st.country);
    check('workday: not submitted / no errors', !(await page.evaluate(() => window.__submitted)) && !errors.length, errors.join(';'));
    await page.close();
  }
  // SmartRecruiters (shadow DOM)
  {
    const { page, res, errors } = await fillOn('smartrecruiters.html');
    const v = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('spl-form-field')].map((h) => [h.id, h.shadowRoot.querySelector('input').value])));
    check('smartrecruiters: platform detected', res.platform === 'smartrecruiters', res.platform);
    check('smartrecruiters: shadow DOM fields', v['sr-first'] === 'Sara' && v['sr-last'] === 'Al-Qahtani' && v['sr-email'] === PROFILE.email && v['sr-confirm'] === PROFILE.email && v['sr-phone'] === PROFILE.phone && v['sr-loc'] === 'Riyadh' && v['sr-li'] === PROFILE.links.linkedin, JSON.stringify(v));
    check('smartrecruiters: no errors', !errors.length, errors.join(';'));
    await page.close();
  }
  // Arabic generic form
  {
    const { page, res, errors } = await fillOn('arabic-form.html', { lang: 'ar', toast: 'تم ملء {n} حقول – راجعها ثم أرسل الطلب.' });
    const v = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('input,textarea,select')].map((e) => [e.id, e.value])));
    check('arabic: platform generic', res.platform === 'generic', res.platform);
    check('arabic: name/email/phone/city', v.a1 === 'Sara Al-Qahtani' && v.a2 === PROFILE.email && v.a3 === PROFILE.phone && v.a4 === 'Riyadh', JSON.stringify(v));
    check('arabic: nationality/salary/notice/gpa/year', v.a5 === 'Saudi' && v.a6 === '9000' && v.a7 === 'Immediately' && v.a8 === '4.6/5.0' && v.a9 === '2023', JSON.stringify(v));
    check('arabic: relocate select = نعم', v.a10 === '1', v.a10);
    check('arabic: cover letter', v.a11.startsWith('Dear'), v.a11);
    check('arabic: unrelated field untouched', v.a12 === '', v.a12);
    const toast = await page.evaluate(() => document.getElementById('wazifati-toast-host')?.shadowRoot.textContent || '');
    check('arabic: Arabic toast with count', toast.includes(`تم ملء ${res.filled}`), toast);
    check('arabic: no errors / not submitted', !errors.length && !(await page.evaluate(() => window.__submitted)), errors.join(';'));
    await page.close();
  }

  // ---------------- v1.1: Google Forms clone (Arabic + English questions, ARIA radios/checkboxes/listbox, date/time) ----------------
  {
    const { page, res, errors } = await fillOn('google-form.html', { answers: ANSWERS, lang: 'ar' });
    const a = await page.evaluate(() => window.answers());
    check('gforms: platform detected', res.platform === 'googleforms', res.platform);
    check('gforms: Arabic + English text questions (name/email/phone)', a.name === PROFILE.name && a.email === PROFILE.email && a.phone === PROFILE.phone, JSON.stringify(a));
    check('gforms: ARIA listbox dropdown → الرياض (Riyadh in Arabic)', a.city === 'الرياض', a.city);
    check('gforms: ARIA radio from profile (relocate → نعم)', a.relocate === 'نعم', a.relocate);
    check('gforms: ARIA radio from answer bank (licence → Yes)', a.licence === 'Yes', a.licence);
    check('gforms: ARIA checkboxes from answer bank (Excel + Power BI only)', JSON.stringify(a.tools) === '["Excel","Power BI"]', JSON.stringify(a.tools));
    check('gforms: date + time fields from answer bank', a.date === '2027-01-15' && a.time === '10:30', `${a.date} ${a.time}`);
    check('gforms: open question gets cover letter; unrelated question untouched', a.why.startsWith('Dear') && a.colour === '', JSON.stringify(a));
    check('gforms: consent checkbox NEVER ticked', a.consent === 'false', a.consent);
    check('gforms: never clicks Next/Submit', !(await page.evaluate(() => window.__submitted || window.__next)));
    check('gforms: answers used are reported', ['a1', 'a2', 'a3', 'a4'].every((id) => res.answersUsed.includes(id)), JSON.stringify(res.answersUsed));
    check('gforms: no page errors', errors.length === 0, errors.join('; '));
    // re-run keeps the user's choice
    await page.click('#q-relocate [data-value="لا"]');
    await page.evaluate(([p, an]) => window.__wazifatiAutofill(p, { answers: an, silent: true }), [PROFILE, ANSWERS]);
    check('gforms: re-run keeps the user’s own radio choice', (await page.evaluate(() => window.answers().relocate)) === 'لا');
    await page.close();
  }
  // ---------------- v1.1: Microsoft Forms clone ----------------
  {
    const { page, res, errors } = await fillOn('ms-form.html', { answers: ANSWERS });
    const a = await page.evaluate(() => window.answers());
    check('msforms: platform detected', res.platform === 'msforms', res.platform);
    check('msforms: text questions by title (first/last/mobile)', a.first === 'Sara' && a.last === 'Al-Qahtani' && a.phone === PROFILE.phone, JSON.stringify(a));
    check('msforms: choice (radio) → Bachelor from “BSc Computer Science”', a.qual === 'Bachelor', a.qual);
    check('msforms: multi choice (checkbox) from answer bank → Arabic + English', JSON.stringify(a.langs) === '["Arabic","English"]', JSON.stringify(a.langs));
    check('msforms: dropdown (combobox → listbox) → Saudi', a.nat === 'Saudi', a.nat);
    check('msforms: years of experience from answer bank', a.years === '1', a.years);
    check('msforms: no invented graduation date; open project question left for the user/AI', a.grad === '' && a.project === '', JSON.stringify(a));
    check('msforms: not submitted / no errors', !(await page.evaluate(() => window.__submitted)) && !errors.length, errors.join(';'));
    await page.close();
  }
  // ---------------- v1.1: generic custom widgets (shadow DOM, contenteditable, ARIA combobox, switch, same-origin iframe, Arabic labels) ----------------
  {
    const { page, res, errors } = await fillOn('widgets.html', { answers: ANSWERS, lang: 'ar' });
    const a = await page.evaluate(() => window.answers());
    check('widgets: open shadow DOM inputs (Arabic labels)', a.name === PROFILE.name && a.email === PROFILE.email && a.motivation.startsWith('Dear'), JSON.stringify(a));
    check('widgets: contenteditable (role=textbox) from answer bank', a.about === 'I am a CS graduate who loves data.', a.about);
    check('widgets: editable ARIA combobox picks suggestion الرياض', a.city === 'الرياض' && a.cityChosen === 'الرياض', `${a.city} / ${a.cityChosen}`);
    check('widgets: role=switch turned on from answer bank (licence)', a.licence === 'true', a.licence);
    check('widgets: same-origin iframe fields (phone + experience)', a.phone === PROFILE.phone && a.years === '1', JSON.stringify(a));
    check('widgets: not submitted / no errors', !(await page.evaluate(() => window.__submitted)) && !errors.length, errors.join(';'));
    await page.close();
  }
  // ---------------- v1.1: multi-step SPA wizard + auto-fill each step + answer capture ----------------
  {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(fx('wizard.html'));
    await page.addScriptTag({ path: textmatch });
    await page.addScriptTag({ path: script });
    const r1 = await page.evaluate(([p, an]) => window.__wazifatiAutofill(p, { answers: an, capture: 'auto', silent: true }).then((r) => { window.__wazifatiWatch(p, { answers: an, capture: 'auto', toastStep: '{n} new' }); return r; }), [PROFILE, ANSWERS]);
    const s1 = await page.evaluate(() => ({ ...window.state }));
    check('wizard: step 1 filled (React-like state via events)', r1.filled === 3 && s1.first === 'Sara' && s1.email === PROFILE.email, JSON.stringify(s1));
    await page.click('#next');
    await page.waitForFunction(() => window.state.salary !== '', null, { timeout: 5000 }).catch(() => {});
    const s2 = await page.evaluate(() => ({ ...window.state }));
    check('wizard: step 2 auto-filled after Next (city, Workday-style dropdown, salary)', s2.city === 'Riyadh' && s2.country === 'Saudi Arabia' && s2.salary === '9000', JSON.stringify(s2));
    await page.click('#next');
    await page.waitForFunction(() => window.state.english !== '', null, { timeout: 5000 }).catch(() => {});
    const s3 = await page.evaluate(() => ({ ...window.state }));
    check('wizard: step 3 auto-filled (cover letter + answer bank)', s3.why.startsWith('Dear') && s3.english === 'Fluent', JSON.stringify(s3));
    check('wizard: step toast shown in the page', (await page.evaluate(() => document.getElementById('wazifati-toast-host')?.shadowRoot.textContent || '')).includes('new'));
    check('wizard: Wazifati AI never pressed Next/Submit itself (step 3 reached only by test clicks; not submitted)', s3.step === 3 && !(await page.evaluate(() => window.__submitted)));
    // the user answers a new question Wazifati AI could not fill → captured (consent: auto)
    await page.evaluate(() => { const l = document.createElement('label'); l.htmlFor = 'extra'; l.textContent = 'Are you willing to work weekends?'; const i = document.createElement('input'); i.id = 'extra'; document.getElementById('app').append(l, i); });
    await page.waitForTimeout(900);
    await page.click('#extra');
    await page.keyboard.type('Yes, when needed');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    const cap = await page.evaluate(() => window.__wazifatiCaptured || []);
    check('capture: the user’s own answer to a new question is offered to the answer bank', cap.length === 1 && cap[0].q === 'Are you willing to work weekends?' && cap[0].a === 'Yes, when needed', JSON.stringify(cap));
    // private data is never captured
    await page.evaluate(() => { const l = document.createElement('label'); l.htmlFor = 'nid'; l.textContent = 'National ID number'; const i = document.createElement('input'); i.id = 'nid'; document.getElementById('app').append(l, i); });
    await page.waitForTimeout(900);
    await page.click('#nid'); await page.keyboard.type('1012345678'); await page.keyboard.press('Tab'); await page.waitForTimeout(150);
    check('capture: ID numbers are never captured', (await page.evaluate(() => (window.__wazifatiCaptured || []).length)) === 1);
    check('watch: can be turned off', (await page.evaluate(() => { window.__wazifatiUnwatch(); return window.__wazifatiWatching(); })) === false);
    check('wizard: no page errors', !errors.length, errors.join(';'));
    await page.close();
  }
  // ---------------- v1.1: ask-before-saving prompt + AI draft placement ----------------
  {
    const { page } = await fillOn('ms-form.html', { answers: [], capture: 'ask', silent: true });
    await page.click('#m-project');
    await page.keyboard.type('I built a dashboard for my university.');
    await page.keyboard.press('Tab');
    await page.waitForSelector('#wazifati-ask-host', { state: 'attached', timeout: 3000 }).catch(() => {});
    const askText = await page.evaluate(() => document.getElementById('wazifati-ask-host')?.shadowRoot.textContent || '');
    check('capture (ask): page shows “Save this answer?” prompt first', askText.includes('Save this answer') && !(await page.evaluate(() => (window.__wazifatiCaptured || []).length)), askText);
    await page.click('#wazifati-ask-host >> text=Save this answer');
    const cap = await page.evaluate(() => window.__wazifatiCaptured || []);
    check('capture (ask): saved only after the user clicks Save', cap.length === 1 && cap[0].q.startsWith('Tell us about a project'), JSON.stringify(cap));
    await page.close();
    const p2 = (await fillOn('ms-form.html', { answers: [], silent: true })).page;
    const qs = await p2.evaluate(() => window.__wazifatiOpenQuestions(5));
    check('AI drafts: open questions detected (not profile fields)', qs.length === 1 && /project/.test(qs[0].q), JSON.stringify(qs));
    await p2.evaluate((id) => window.__wazifatiPutDraft(id, 'DRAFT: I built a Power BI dashboard.'), qs[0].id);
    const d = await p2.evaluate(() => ({ v: document.getElementById('m-project').value, draft: document.getElementById('m-project').hasAttribute('data-wazifati-draft') }));
    check('AI drafts: placed in the field and highlighted as a draft for review', d.v.startsWith('DRAFT') && d.draft, JSON.stringify(d));
    await p2.close();
  }
  // Blocked job board host (simulated via route on a linkedin.com URL)
  {
    const page = await ctx.newPage();
    await page.route('https://www.linkedin.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<form><label for=e>Email</label><input id=e></form>' }));
    await page.goto('https://www.linkedin.com/jobs/view/1');
    await page.addScriptTag({ path: textmatch });
    await page.addScriptTag({ path: script });
    const res = await page.evaluate((p) => window.__wazifatiAutofill(p, {}), PROFILE);
    const val = await page.inputValue('#e');
    check('blocked: refuses on linkedin.com', res.blocked === true && val === '', JSON.stringify(res));
    check('blocked: step watcher refuses on linkedin.com', (await page.evaluate((p) => window.__wazifatiWatch(p, {}), PROFILE)).blocked === true);
    await page.close();
  }
  await browser.close();
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await runAutofillTests();
  for (const x of r) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.ok ? '' : '  -> ' + x.detail}`);
  const failed = r.filter((x) => !x.ok).length;
  console.log(`\n${r.length - failed}/${r.length} autofill checks passed`);
  process.exit(failed ? 1 : 0);
}
