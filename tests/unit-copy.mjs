// Copy and Arabic-gender fixes: neutral third form, trusted auto-detection (≥ 0.8), detector fixes and a 40-name check,
// plural tokens (EN one/other, AR one/two/few/many/other), template fallbacks, honest kit answers, AI style rules,
// parser and PDF-extract fixes, and the privacy page / store copy matching the product.
import fs from 'node:fs';
import path from 'node:path';

export async function runCopy(test, assert, { ext, root }) {
  const G = await import(path.join(ext, 'js/gender.js'));
  const I18N = await import(path.join(ext, 'js/i18n.js'));
  const O = await import(path.join(ext, 'js/outreach.js'));
  const KIT = await import(path.join(ext, 'js/kit.js'));
  const AI = await import(path.join(ext, 'js/ai.js'));
  const INS = await import(path.join(ext, 'js/insights.js'));
  const TR = await import(path.join(ext, 'js/tracker.js'));
  const P = await import(path.join(ext, 'js/parser.js'));
  const X = await import(path.join(ext, 'js/extract.js'));
  const { COMMON_QUESTIONS } = await import(path.join(ext, 'js/answers.js'));
  const dict = JSON.parse(fs.readFileSync(path.join(ext, 'data/keywords.json'), 'utf8'));
  const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

  // ---------------- gender ----------------
  // 40 names: 20 men and 20 women, 10 of each in Arabic script and 10 in Latin script, including every name the audit
  // flagged (علاء, ضياء, رضا, مثنى, Bander; Nourah, ندى, سمر, منال, أبرار, بشاير, أماني).
  const NAMES = {
    m: ['علاء الغامدي', 'ضياء الدين حسن', 'رضا العمري', 'مثنى الشمري', 'عبدالسميع بخاري', 'فهد القحطاني', 'تركي الحربي', 'أسامة الزهراني', 'معاذ', 'حمزة علي',
      'Bander Alotaibi', 'Mohammed Al-Harbi', 'Abdul Rahman Saleh', 'Eng. Khalid Omar', 'Faisal', 'Turki Alshehri', 'Muthanna', 'Reda Mansour', 'Diaa Kamal', 'James Smith'],
    f: ['ندى العتيبي', 'سمر الحربي', 'منال الشهري', 'أبرار القرني', 'بشاير السبيعي', 'أماني الدوسري', 'نورة القحطاني', 'لمى', 'فاطمة الزهراني', 'م. نورة',
      'Nourah Alqahtani', 'Nada Saleh', 'Samar Ali', 'Manal Hassan', 'Abrar Khalid', 'Amani Omar', 'Bashayer', 'Sara Al-Qahtani', 'Mrs Reem', 'Emily Clark'],
  };
  await test('copy gender: 40 first names (20 men, 20 women; Arabic and Latin script) are detected with confidence ≥ 0.8', () => {
    let n = 0;
    const wrong = [];
    for (const [g, list] of Object.entries(NAMES)) {
      assert.equal(list.length, 20);
      assert.equal(list.filter((x) => /[\u0600-\u06FF]/.test(x)).length, 10, `${g}: 10 Arabic-script names`);
      for (const name of list) { n++; const r = G.genderFromName(name); if (r.gender !== g || r.confidence < G.GENDER_TRUST) wrong.push(`${name}: ${JSON.stringify(r)}`); }
    }
    assert.equal(n, 40);
    assert.deepEqual(wrong, []);
    // genuinely ambiguous spellings stay unknown (the app asks)
    for (const name of ['Alaa Hassan', 'Nour', 'نور', 'جهاد']) assert.equal(G.genderFromName(name).gender, '', name);
    // an ending-only guess (ة / اء / ى) is below the trust bar
    assert.ok(G.genderFromName('زبيدة').confidence < G.GENDER_TRUST);
  });
  await test('copy gender: detector fixes (محاسبة is a field, referee "Mr." lines and the references section are ignored)', () => {
    assert.equal(G.detectGender({ name: 'X Y' }, 'التعليم\nبكالوريوس محاسبة، جامعة الملك سعود').gender, '');
    const cv = 'Sami Noor\nNour Saleh\nExperience\nData intern at STC\nReferences\nMr. Ahmed Ali, Manager, STC\nMrs. Huda Saad, Supervisor';
    assert.equal(G.detectGender({ name: 'Nour Saleh' }, cv).gender, '');
    assert.equal(G.detectGender({ name: 'Nour Saleh' }, 'Nour Saleh\nSupervisor: Mr. Fahad Saleh (reference)').gender, '');
    assert.equal(G.detectGender({ name: 'Nour Saleh' }, 'Mrs. Nour Saleh\nRiyadh').gender, 'f');
    assert.ok(!/Mr\. Ahmed/.test(G.ownerText(cv)));
    // PDF text arrives in presentation forms; cues still match
    assert.equal(G.detectGender({ name: 'Alaa' }, 'ﺧﺮﻳﺠﺔ ﻧﻈﻢ ﻣﻌﻠﻮﻣﺎت').gender, 'f');
  });
  await test('copy gender: auto-detection is used only at ≥ 0.8; the user’s choice always wins; unknown renders neutral', () => {
    assert.equal(G.effectiveGender({ genderAuto: 'f', genderConfidence: 0.55 }), '');
    assert.equal(G.effectiveGender({ genderAuto: 'f', genderConfidence: 0.6 }), '');
    assert.equal(G.effectiveGender({ genderAuto: 'm', genderConfidence: 0.8 }), 'm');
    assert.equal(G.effectiveGender({ genderAuto: 'f' }), 'f'); // older profiles without a stored confidence
    assert.equal(G.effectiveGender({ gender: 'male', genderAuto: 'f', genderConfidence: 0.99 }), 'm');
    assert.equal(O.senderGender({ genderAuto: 'f', genderConfidence: 0.55 }), '');
    assert.equal(G.renderGendered('{g:مستعد|مستعدة|جاهز}', ''), 'جاهز');
    assert.equal(G.renderGendered('{g:مستعد|مستعدة|جاهز}', 'f'), 'مستعدة');
    assert.equal(G.renderGendered('{g:مستعد|مستعدة|جاهز}', 'm'), 'مستعد');
    assert.equal(G.g('', 'm', 'f', 'n'), 'n');
    I18N.setLang('ar'); I18N.setGender('');
    assert.equal(I18N.t('ocNeedCv'), 'يُرجى إضافة سيرتك أولًا.');
    I18N.setGender('f'); assert.ok(I18N.t('ocNeedCv').startsWith('أضيفي'));
    I18N.setGender('m'); assert.ok(I18N.t('ocNeedCv').startsWith('أضف '));
    I18N.setLang('en'); I18N.setGender('');
  });
  await test('copy gender: every Arabic {g:} token has a neutral third form (UI strings, templates, interview prep)', () => {
    const missing = [];
    for (const [k, v] of Object.entries(I18N.STRINGS.ar)) for (const tok of G.genderTokens(v)) if (tok[2] === undefined) missing.push(`ar.${k}: ${tok.join('|')}`);
    for (const id of O.TEMPLATE_IDS) for (const part of ['subject', 'body']) for (const tok of G.genderTokens(O.TEMPLATES[id].ar[part])) if (tok[2] === undefined) missing.push(`tpl ${id}.${part}`);
    const ins = read(ext, 'js/insights.js');
    for (const tok of G.genderTokens(ins)) if (tok[2] === undefined) missing.push(`insights: ${tok.join('|')}`);
    assert.deepEqual(missing, []);
    // starter questions and kit questions are neutral (no gendered "you")
    assert.ok(!COMMON_QUESTIONS.ar.some((q) => /ترغب|مستعد|عرّفنا/.test(q)), COMMON_QUESTIONS.ar.join(' | '));
    const kq = KIT.buildKit({ title: 'محلل', company: 'X' }, { name: 'Y', skills: ['SQL'], noticePeriod: '1 month', relocate: 'yes' }, { lang: 'ar' }).questions.map((q) => q.q).join(' ');
    assert.ok(!/ترغب|مستعد|عرّفنا|يمكنكِ|أنتِ/.test(kq), kq);
    // the neutral strings carry no masculine-only imperative from the old copy
    I18N.setGender('');
    for (const k of ['noSearchYet', 'dbMatchesEmpty', 'dupAppliedOn', 'srcManual', 'sentUnverified']) assert.ok(!/لم تبحث|تقدّمت|أضفتها|ستجده/.test(I18N.t(k, { d: 'x' }, 'ar')), k);
    assert.equal(INS.interviewQuestions({ title: 'Data Analyst' }, {}, { lang: 'ar', gap: { have: ['SQL'], missing: [] } }).some((q) => q.includes('حدّثنا')), false);
  });

  // ---------------- plurals ----------------
  await test('copy plurals: {#n|…} tokens pick the right form in English (one/other) and Arabic (one/two/few/many/other)', () => {
    assert.deepEqual([0, 1, 2, 3, 10, 11, 99, 100, 101, 103, 111].map((n) => I18N.pluralIndex(n, 'ar')), [4, 0, 1, 2, 2, 3, 3, 4, 4, 2, 3]);
    assert.deepEqual([0, 1, 2, 5].map((n) => I18N.pluralIndex(n, 'en')), [1, 0, 1, 1]);
    const ar = (k, v) => I18N.t(k, v, 'ar');
    const en = (k, v) => I18N.t(k, v, 'en');
    assert.equal(en('results', { n: 1 }), '1 job'); assert.equal(en('results', { n: 2 }), '2 jobs');
    assert.deepEqual([1, 2, 3, 11, 100].map((n) => ar('results', { n })), ['وظيفة واحدة', 'وظيفتان', '3 وظائف', '11 وظيفة', '100 وظيفة']);
    assert.deepEqual([1, 2, 5, 12, 100].map((n) => ar('ocFetchDone', { n })), ['فحصنا إعلانًا واحدًا', 'فحصنا إعلانين', 'فحصنا 5 إعلانات', 'فحصنا 12 إعلانًا', 'فحصنا 100 إعلان']);
    assert.deepEqual([6, 12, 24].map((h) => ar('alertSaved', { h })), ['حُفظ التنبيه. نتحقق كل 6 ساعات.', 'حُفظ التنبيه. نتحقق كل 12 ساعة.', 'حُفظ التنبيه. نتحقق كل 24 ساعة.']);
    assert.equal(ar('kitSaved', { d: 5 }), 'حُفظت. سنذكّرك بالمتابعة بعد 5 أيام.');
    assert.equal(en('kitSaved', { d: 1 }), 'Saved. We’ll remind you to follow up in 1 day.');
    assert.equal(en('ansUses', { n: 1 }), 'Used once'); assert.equal(ar('ansUses', { n: 2 }), 'استُخدمت مرتين');
    assert.equal(en('toastStep', { n: 1 }), '1 new field filled. Check it before you continue.');
    assert.equal(ar('daysAgo', { n: 2 }), 'يومان'); assert.equal(ar('daysAgo', { n: 4 }), '4 أيام'); assert.equal(ar('daysAgo', { n: 15 }), '15 يومًا'); // v2.2.1: compact age next to a clock icon
    // background passes toasts without the count; the token survives for the page to render
    assert.ok(/\{#n\|/.test(I18N.t('toastFilled', {}, 'ar')));
    const af = read(ext, 'content/autofill.js');
    assert.ok(/function withCount\(/.test(af) && !/tmpl\.replace\('\{n\}'/.test(af) && !/[–—]/.test(af.replace(/^\s*\/\/.*$/gm, '')), 'autofill renders plural toasts, no dashes');
    // no raw "{n} jobs" style strings left where a count changes the noun
    const flat = [];
    for (const k of ['results', 'nudgeResult', 'alertNotifTitle', 'cvParsed', 'ocKwDone', 'ocFetchDone', 'fillDone', 'toastFilled', 'toastStep', 'aiDraftsDone', 'boardAdded', 'kitSaved', 'ansUses', 'dbTracked']) for (const l of ['en', 'ar']) if (!/\{#/.test(I18N.STRINGS[l][k])) flat.push(`${l}.${k}`);
    assert.deepEqual(flat, []);
  });

  // ---------------- templates, kit, AI ----------------
  const empty = { name: 'نورة القحطاني', genderAuto: 'f', genderConfidence: 0.95 };
  await test('copy templates: empty role, company, degree or skills never break a sentence (AR + EN, every template)', () => {
    const bad = [];
    const profiles = [empty, { name: 'Sara', degree: 'Bachelor of Science in Computer Science, King Saud University', skills: ['SQL', 'Arabic', 'English'] }, { name: 'محمد', degree: 'بكالوريوس محاسبة، جامعة الملك عبدالعزيز', skills: ['Excel'] }];
    for (const p of profiles) for (const id of O.TEMPLATE_IDS) for (const lang of ['ar', 'en']) for (const job of [{}, { title: 'Data Analyst' }, { company: 'Tamara' }]) {
      const r = O.renderTemplate(id, lang, p, job, '');
      const all = `${r.subject}\n${r.body}`;
      if (/(?<!ال)وظيفة المتاحة|(?<![\u0600-\u06FF])لوظيفة\s*[،.|]|وظيفة\s*\||Application for open|for open|the\s+role at\s*$|\{|\[\[|\]\]| {2}|\s[,.،]|، ،|درست Bachelor|شهادة Bachelor|وأعمل بمهارات مثل|which fits what the role|Arabic|English(?! )/.test(all.replace(/English\)/g, ''))) bad.push(`${id}/${lang}/${JSON.stringify(job)}: ${all.replace(/\n/g, ' ⏎ ')}`);
    }
    assert.deepEqual(bad, []);
    const ar = O.renderTemplate('application', 'ar', { name: 'X', degree: 'Bachelor of Science in Computer Science, KSU' }, {}, '');
    assert.ok(!/Bachelor/.test(ar.body) && ar.subject.startsWith('طلب توظيف') && ar.body.includes('الوظيفة المتاحة'), ar.body);
    const en = O.renderTemplate('application', 'en', { name: 'X', degree: 'MBA, KFUPM' }, {}, '');
    assert.ok(en.subject.startsWith('Job application') && en.body.includes('I have an MBA.'), en.body);
    assert.ok(O.renderTemplate('application', 'ar', { name: 'X', degree: 'بكالوريوس محاسبة، جامعة' , skills: ['Excel', 'SAP'] }, {}, '').body.includes('أحمل شهادة بكالوريوس محاسبة. ومن مهاراتي Excel وSAP.'));
    // the cover letter is rendered when used, so a later gender choice changes it
    const p = { name: 'نورة', degree: 'بكالوريوس محاسبة' };
    assert.ok(O.defaultCoverLetter(p, 'ar').includes('ويسعدني إجراء مقابلة'));
    assert.ok(O.defaultCoverLetter({ ...p, gender: 'female' }, 'ar').includes('وأنا مستعدة للمقابلة'));
    const sp = read(ext, 'js/sidepanel.js');
    assert.ok(!/merged\.coverLetter = defaultCoverLetter/.test(sp), 'CV import no longer stores a frozen cover letter');
    assert.ok(!/\{g:سعدت\|سعدتُ\}/.test(read(ext, 'js/outreach.js')));
    assert.ok(!O.recruiterMessage({}, {}, 'ar').includes('  ') && !/وظيفة\s+،|لدى\s*،/.test(O.recruiterMessage({}, {}, 'ar')));
  });
  await test('copy kit: no invented answers (notice, relocation) and no filler phrases; answers come from the profile', () => {
    const k = KIT.buildKit({ title: 'Data Analyst', company: 'Tamara' }, { name: 'Sara', degree: 'BSc Computer Science', skills: ['SQL'] }, { lang: 'en' });
    const keys = k.questions.map((q) => q.key);
    assert.ok(!keys.includes('notice') && !keys.includes('relocate'), keys.join());
    assert.equal(KIT.templateAnswer('notice', {}, {}, 'en'), '');
    assert.equal(KIT.templateAnswer('relocate', {}, {}, 'ar'), '');
    assert.equal(KIT.templateAnswer('notice', { noticePeriod: '1 month' }, {}, 'en'), 'In 1 month');
    assert.equal(KIT.templateAnswer('relocate', { relocate: 'yes' }, {}, 'ar'), 'نعم، يمكنني الانتقال إلى مدينة أخرى.');
    for (const lang of ['en', 'ar']) {
      const text = KIT.kitText(KIT.buildKit({ title: 'Data Analyst', company: 'Tamara' }, { name: 'Sara', degree: 'BSc Computer Science', university: 'KSU', graduationYear: '2023', skills: ['SQL', 'Excel'], experience: ['Intern at STC'], noticePeriod: 'Immediately', relocate: 'no' }, { lang }));
      assert.ok(!/eager to learn|team player|fast learner|reliable|passionate|سرعة التعلم|العمل ضمن فريق|الإسهام في نجاح|شغوف|Immediately.*Immediately/i.test(text), text);
      assert.ok(!/[–—]/.test(text));
    }
  });
  await test('copy AI: style rule (no stock openers or filler, Saudi MSA) and neutral Arabic when the gender is unknown', () => {
    const unknown = { name: 'ندى', genderAuto: 'f', genderConfidence: 0.55 };
    for (const tk of ['answer', 'coverLetter', 'summary', 'interview', 'tailor']) {
      const task = tk === 'answer' ? AI.TASKS.answer(unknown, 'لماذا؟', 'ar') : tk === 'summary' ? AI.TASKS.summary(unknown, 'ar') : AI.TASKS[tk](unknown, { title: 'x' }, 'ar');
      assert.ok(task.system.includes(AI.STYLE) && task.system.includes(AI.STYLE_AR), tk);
      assert.ok(/gender-neutral Arabic/.test(task.system) && /Never default to the masculine/.test(task.system), `${tk}: neutral rule`);
    }
    assert.ok(/stock opener/.test(AI.STYLE) && /Saudi/.test(AI.STYLE) && /filler/.test(AI.STYLE));
    // English prompts stay pure English (no Arabic script), so the router can still use Chrome's built-in AI.
    assert.ok(!/[\u0600-\u06FF]/.test(AI.STYLE) && /[\u0600-\u06FF]/.test(AI.STYLE_AR));
    for (const tk of ['answer', 'coverLetter', 'summary', 'interview', 'tailor']) {
      const task = tk === 'answer' ? AI.TASKS.answer({ name: 'Sara' }, 'Why us?', 'en') : tk === 'summary' ? AI.TASKS.summary({ name: 'Sara' }, 'en') : AI.TASKS[tk]({ name: 'Sara' }, { title: 'Analyst' }, 'en');
      assert.ok(task.system.includes(AI.STYLE) && !task.system.includes(AI.STYLE_AR), `${tk}: en style`);
      assert.ok(!/[\u0600-\u06FF]/.test(task.system + task.user), `${tk}: en prompt has Arabic script`);
    }
    assert.ok(/feminine/.test(AI.genderRule({ gender: 'female' }, 'ar')) && /masculine first-person/.test(AI.genderRule({ genderAuto: 'm', genderConfidence: 0.9 }, 'ar')));
    const cl = AI.TASKS.coverLetter({ name: 'X' }, {}, 'en');
    assert.ok(!/the position|the company"/.test(cl.user) && /do not name one/.test(cl.user));
    assert.ok(/availability or willingness to relocate/.test(AI.TASKS.answer({}, 'q').system));
  });

  // ---------------- English in the Arabic UI ----------------
  await test('copy AR UI: no English leaks (source labels, untitled role, boot errors, Close, AI draft tooltip) and small fixes', () => {
    I18N.setLang('ar');
    assert.equal(TR.jobTitle({ title: '' }, 'ar'), 'وظيفة بلا مسمى');
    assert.equal(TR.jobTitle({ title: 'Untitled role' }, 'ar'), 'وظيفة بلا مسمى');
    assert.equal(TR.jobTitle({ title: 'محاسب' }, 'ar'), 'محاسب');
    assert.equal(TR.makeEntry({ url: 'https://x' }).title, '');
    for (const k of ['srcLabelWeb', 'srcLabelManual', 'srcLabelPage', 'bootFail', 'dbBootFail', 'dbMore', 'srcAi', 'aiChromeName', 'every24', 'lvSenior']) assert.ok(/[\u0600-\u06FF]/.test(I18N.STRINGS.ar[k]), k);
    I18N.setLang('en');
    const S = I18N.STRINGS;
    assert.equal(S.en.every24, '24 hours'); assert.equal(S.ar.every24, '24 ساعة');
    assert.equal(S.ar.kitApplied, 'تسجيل التقديم'); assert.equal(S.ar.wzSkip, 'تخطي'); assert.equal(S.ar.tourSkip, 'تخطي');
    assert.equal(S.ar.orMyWa, 'رقم واتسابك'); assert.equal(S.ar.lvSenior, 'متقدم');
    assert.ok(!/شاهد|المطلوبة من سيرتك/.test(S.ar.tour3B));
    const sp = read(ext, 'js/sidepanel.js'), db = read(ext, 'js/dashboard.js'), af = read(ext, 'content/autofill.js');
    assert.ok(!/text: 'Wazifati AI could not start/.test(sp) && !/dashboard failed to start/.test(db));
    assert.ok(/lang === 'ar' \? 'إغلاق' : 'Close'/.test(af) && !/'احفظ الإجابة'/.test(af));
    assert.ok(!/aria-label="More"/.test(read(ext, 'dashboard.html')));
    // wizard: no silent Riyadh default before the CV is read
    assert.ok(!/citySelect\(\$\('#wzLoc'\)[^\n]*'riyadh'/.test(sp) && /ocNeedCity/.test(sp));
    // brand: "Wazifati AI" in English running text
    for (const k of ['savedNotif', 'fillNoAccess', 'restoreBad', 'restoreTip']) assert.ok(/Wazifati AI/.test(S.en[k]), k);
    const loc = JSON.parse(read(ext, '_locales/en/messages.json'));
    assert.equal(loc.ctxSave.message, 'Save job to Wazifati AI');
    assert.equal(JSON.parse(read(ext, '_locales/ar/messages.json')).actionTitle.message, 'فتح وظيفتي');
  });

  // ---------------- parser + extract ----------------
  await test('copy parser: "Umm Al-Qura University" kept whole, degree without the university, languages are not skills, level words are not titles', () => {
    const cv = 'Abdulsamee Bukhari\nMakkah | 0551234567 | a@b.sa\nEducation\nBachelor of Science in Information Technology, Umm Al-Qura University, Makkah, 2021 - 2025\nExperience\nIntern – Saudi German Hospital\nTechnician (part-time)\nSkills\nNetworking, Arabic, English, Linux\nLanguages\nArabic, English';
    const p = P.parseCvText(cv, dict);
    assert.equal(p.university, 'Umm Al-Qura University');
    assert.equal(p.degree, 'Bachelor of Science in Information Technology');
    assert.ok(!p.skills.some((s) => /^(arabic|english|languages)$/i.test(s)), p.skills.join());
    assert.ok(p.skills.includes('Networking') && p.skills.includes('Linux'));
    assert.ok(!p.titles.some((x) => /^(intern|technician|trainee|متدرب)$/i.test(x)), p.titles.join());
    const mk = P.parseCvText(read(root, 'tests/fixtures/cv-makkah.txt'), dict);
    assert.equal(mk.university, 'جامعة أم القرى'); assert.equal(mk.degree, 'بكالوريوس نظم المعلومات');
    assert.ok(!mk.titles.includes('متدرب') && !mk.titles.includes('Intern'), mk.titles.join());
    const ar = P.parseCvText(read(root, 'tests/fixtures/cv-ar.txt'), dict);
    assert.ok(!ar.skills.includes('العربية') && !ar.titles.includes('متدرب') && ar.university === 'جامعة الملك عبدالعزيز', JSON.stringify(ar));
    assert.equal(P.extractUniversity(['BSc Computer Science – Al-Imam Mohammad Ibn Saud Islamic University']), 'Al-Imam Mohammad Ibn Saud Islamic University');
  });
  await test('copy extract: Arabic PDF lines keep tanween on its letter ("فورًا") and brackets in reading order', () => {
    // visually ordered glyph items as pdf.js returns them for "متاح فورًا." and "فني (تدريب)"
    const row = (y, items) => items.map(([str, x, w]) => ({ str, transform: [12, 0, 0, 12, x, y], width: w }));
    const items = [
      ...row(100, [['ا.', 57.3, 4.6], ['\u064B', 61.7, 0], ['ر', 61.6, 3.3], ['ﻮ', 64.9, 4.2], ['ﻓ', 69.1, 4.0], [' ', 73.2, 3.1], ['ح', 76.3, 5.8], ['ﺎ', 82.1, 2.6], ['ﺘ', 84.7, 3.4], ['ﻣ', 88.1, 4.7]]),
      ...row(80, [['(', 40, 3.5], ['ﺐ', 44, 9.8], ['ﻳ', 54, 2.7], ['ر', 56.7, 3.3], ['ﺪ', 60, 4.8], ['ﺗ', 64.8, 2.7], [')', 67.5, 3.5], [' ', 71, 3], ['ﻲ', 74, 6.6], ['ﻨ', 80.6, 3.1], ['ﻓ', 83.7, 4.0]]),
    ];
    const [l1, l2] = X.itemsToLines(items).normalize('NFKC').split('\n');
    assert.equal(l1, 'متاح فورًا.');
    assert.equal(l2, 'فني (تدريب)');
    // English lines are untouched
    assert.equal(X.itemsToLines(row(50, [['(Co', 10, 16.9], ['op)', 30, 16.7]])), '(Co op)');
  });

  // ---------------- storage ----------------
  await test('copy storage: cvParsedAt normalised to ISO; the old frozen auto cover letter is dropped, a user-written one is kept', async () => {
    const S = await import(path.join(ext, 'js/storage.js') + '?copy');
    assert.equal(S.normalizeProfile({ cvParsedAt: 1766140800000 }).profile.cvParsedAt, new Date(1766140800000).toISOString());
    assert.equal(S.normalizeProfile({ cvParsedAt: '2026-12-19T10:00:00.000Z' }).changed, false);
    const old = 'السلام عليكم ورحمة الله وبركاته،\n\nيسرني التقدم لوظيفة المتاحة لدى شركتكم. درست Bachelor of Science، وأعمل بمهارات مثل SQL تتوافق مع متطلبات الوظيفة.';
    assert.equal(S.normalizeProfile({ coverLetter: old }).profile.coverLetter, '');
    assert.equal(S.normalizeProfile({ coverLetter: 'My own letter.' }).changed, false);
  });

  // ---------------- privacy page + store copy ----------------
  await test('copy privacy + store: match the product (sends after confirm, stores the CV, LinkedIn, https://*/*, 6/12/24 h alerts), no dashes', () => {
    const priv = read(ext, 'privacy.html').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const listing = read(root, 'store/listing.md'), perms = read(root, 'store/permissions.md');
    for (const [name, s] of [['privacy', priv], ['listing', listing], ['permissions', perms]]) {
      assert.ok(!/[–—]/.test(s), `${name}: dashes`);
      assert.ok(!/never sends emails|only opens a draft|only opens a compose|No data is sent to any server|once a day|one daily check|daily nudge|Auto-fill each step|Find my jobs|Open in Gmail/i.test(s), `${name}: outdated claim`);
      assert.ok(/6, 12 or 24 hours|6 أو 12 أو 24 ساعة/.test(s), `${name}: alert interval`);
    }
    for (const re of [/Gmail/, /WhatsApp Web/, /LinkedIn/, /https:\/\/\*\/\*/, /CV file/, /4 MB/, /Google/, /Fill each step/, /Fill page/]) assert.ok(re.test(priv), `privacy ${re}`);
    assert.ok(/واتساب ويب/.test(priv) && /تعبئة كل خطوة/.test(priv));
    for (const re of [/https:\/\/\*\/\*/, /Gmail or WhatsApp Web/, /LinkedIn/, /http:\/\/\*\/\*/]) assert.ok(re.test(perms), `permissions ${re}`);
    assert.ok(!/optional host: `https:\/\/\*\.greenhouse|boards-api\.greenhouse\.io\/\*`/i.test(perms), 'no host permissions the manifest does not have');
    const arListing = listing.slice(listing.indexOf('## Detailed description (AR)'), listing.indexOf('## Assets'));
    assert.ok(!/(^|\s)(أضف|اختر|فعّلت|أجب|عبّئ|قدّم|اضغط)(\s|$)/m.test(arListing), 'AR listing: no masculine imperatives');
    assert.ok(/"Find jobs"/.test(listing) && /"Apply kit"/.test(listing) && /"Gmail" and "WhatsApp" send buttons/.test(listing));
  });
}
