// Wazifati AI – on-demand universal form autofill. Injected ONLY when the user clicks "Fill this page" / presses the shortcut,
// or (if the user switched on "Auto-fill each step" for this tab) when that tab shows a new step.
// It fills fields and highlights them. It NEVER clicks Next/Submit and NEVER submits a form: the user reviews and submits.
(() => {
  if (globalThis.__wazifatiAutofill) return;
  const TX = globalThis.__wazifatiText || { normalize: (s) => String(s || '').toLowerCase().trim(), similarity: () => 0, bestMatch: () => null, pickOption: () => -1 };

  const BLOCKED = [/(^|\.)linkedin\.com$/i, /(^|\.)indeed\.[a-z.]+$/i, /(^|\.)bayt\.com$/i, /(^|\.)gulftalent\.com$/i, /(^|\.)naukrigulf\.com$/i, /(^|\.)jadarat\.sa$/i, /(^|\.)hrsd\.gov\.sa$/i];

  // Field key -> descriptor regex (English + Arabic). Order matters: more specific keys first.
  const PATTERNS = [
    ['confirmEmail', /(confirm|re-?enter|repeat|verify).{0,12}e-?mail|تأكيد البريد/i],
    ['email', /e-?mail|البريد/i],
    ['firstName', /first.?name|given.?name|\bfname\b|forename|first_name|firstname|الاسم الأول|الاسم الاول|الإسم الأول/i],
    ['lastName', /last.?name|family.?name|surname|\blname\b|last_name|lastname|اسم العائلة|الاسم الأخير|اسم العائله|الاسم الاخير/i],
    ['middleName', /middle.?name|الاسم الأوسط|اسم الأب/i],
    ['linkedin', /linked.?in|لينكد/i],
    ['github', /git.?hub/i],
    ['website', /website|portfolio|personal.?(site|url|page)|other.?url|blog|الموقع الشخصي|معرض الأعمال/i],
    ['phone', /phone|mobile|\btel\b|telephone|cell|whats.?app|الجوال|الهاتف|الموبايل|رقم التواصل|الجوّال|جوال/i],
    ['salary', /salary|compensation|expected.?(pay|ctc)|desired.?pay|الراتب|الأجر/i],
    ['notice', /notice.?period|availability|available.?(to|from)|start.?date|when can you start|فترة الإشعار|مدة الإشعار|تاريخ المباشرة|متى يمكنك/i],
    ['nationality', /nationality|citizenship|الجنسية/i],
    ['idType', /iqama.?type|id.?type|residency.?(status|type)|نوع الهوية|نوع الإقامة/i],
    ['gpa', /\bgpa\b|grade.?point|cgpa|المعدل/i],
    ['graduationYear', /graduation.?(year|date)|year.?of.?graduation|grad.?year|سنة التخرج|تاريخ التخرج/i],
    ['university', /university|college|school|institution|الجامعة|الكلية|المؤسسة التعليمية/i],
    ['degree', /degree|qualification|major|discipline|field.?of.?study|المؤهل|التخصص|الدرجة العلمية/i],
    ['relocate', /relocat|انتقال|willing to move/i],
    ['gender', /gender|\bsex\b|الجنس/i],
    ['country', /country|الدولة|البلد/i],
    ['city', /\bcity\b|town|current.?location|^\s*location\s*\*?\s*$|where.*(live|based)|المدينة|مكان الإقامة|الموقع الحالي|المنطقة|مدينة/i],
    ['coverLetter', /cover.?letter|motivation|why.*(join|work|interested|company|role)|additional.?information|message to|tell us about (yourself|you\b)|introduce yourself|رسالة|خطاب التغطية|خطاب تعريفي|لماذا ترغب|معلومات إضافية/i],
    ['fullName', /full.?name|^\s*name\s*\*?\s*$|your.?name|candidate.?name|legal.?name|الاسم الكامل|^\s*الاسم\s*\*?\s*$|الاسم الثلاثي|الاسم الرباعي|اسمك/i],
  ];

  const PLATFORM_SELECTORS = {
    greenhouse: {
      firstName: '#first_name, input[name="job_application[first_name]"]', lastName: '#last_name, input[name="job_application[last_name]"]',
      email: '#email, input[name="job_application[email]"]', phone: '#phone, input[name="job_application[phone]"]',
      city: '#candidate-location, #job_application_location, input[name="job_application[location]"]',
      coverLetter: '#cover_letter_text, textarea[name="job_application[cover_letter_text]"]',
    },
    lever: {
      fullName: 'input[name="name"]', email: 'input[name="email"]', phone: 'input[name="phone"]', city: 'input[name="location"]',
      linkedin: 'input[name="urls[LinkedIn]"]', github: 'input[name="urls[GitHub]"]', website: 'input[name="urls[Portfolio]"], input[name="urls[Other]"]',
      coverLetter: 'textarea[name="comments"]',
    },
    workday: {
      firstName: '[data-automation-id="legalNameSection_firstName"]', lastName: '[data-automation-id="legalNameSection_lastName"]',
      email: '[data-automation-id="email"]', phone: '[data-automation-id="phone-number"]', city: '[data-automation-id="addressSection_city"]',
      linkedin: '[data-automation-id="linkedinQuestion"]', website: '[data-automation-id="website"]',
    },
    smartrecruiters: {
      firstName: '#first-name-input, input[name="firstName"]', lastName: '#last-name-input, input[name="lastName"]',
      email: '#email-input, input[name="email"]', confirmEmail: '#confirm-email-input, input[name="confirmEmail"]',
      phone: '#phone-number-input, input[name="phoneNumber"]', city: '#location-input, input[name="location"]',
      linkedin: '#linkedin-input, input[name="linkedin"]', website: '#website-input, input[name="website"]',
      coverLetter: 'textarea[name="message"], #hiring-manager-message-input',
    },
  };

  const AUTOCOMPLETE = { 'given-name': 'firstName', 'family-name': 'lastName', name: 'fullName', email: 'email', tel: 'phone', 'tel-national': 'phone', 'address-level2': 'city', 'country-name': 'country', country: 'country', url: 'website', 'additional-name': 'middleName' };
  const QUESTION_BOX = '[role="listitem"], [data-automation-id="questionItem"], [data-automation-id^="formField"], fieldset, [role="radiogroup"], [role="group"], .form-group, .field, .question, .application-question, li';
  const TITLE_SEL = '[role="heading"], [data-automation-id="questionTitle"], legend, .question-title, label, h1, h2, h3, h4, [class*="title"], [class*="label"]';
  const DANGER = /\b(submit|send|next|continue|apply|finish|done|review)\b|التالي|إرسال|ارسال|تقديم|متابعة|إنهاء|التقديم/i;
  const CONSENT = /agree|consent|terms|privacy|policy|certify|acknowledge|confirm that|أوافق|موافق|الشروط|الخصوصية|أقر|أتعهد/i;
  const PLACEHOLDER = /^(choose|select|pick|please select|--+|اختر|اختيار|حدد|-+)?\s*(an? )?(option|one|…|\.\.\.)?\s*$/i;

  function detectPlatform(doc) {
    const h = location.hostname, p = location.pathname;
    if (/(^|\.)docs\.google\.com$/.test(h) && /^\/forms\//.test(p)) return 'googleforms';
    if (/(^|\.)forms\.(office|microsoft)\.com$|(^|\.)forms\.cloud\.microsoft$/.test(h)) return 'msforms';
    if (/greenhouse\.io$/.test(h) || doc.querySelector('#application_form, form#application-form, #grnhse_app, input[name^="job_application["]')) return 'greenhouse';
    if (/lever\.co$/.test(h) || doc.querySelector('form[action*="lever.co"], .application-form input[name="urls[LinkedIn]"], .lever-application')) return 'lever';
    if (/myworkdayjobs\.com$|workday\.com$/.test(h) || doc.querySelector('[data-automation-id="legalNameSection_firstName"], [data-automation-id^="formField-"]')) return 'workday';
    if (/smartrecruiters\.com$/.test(h) || doc.querySelector('oneclick-ui, spl-form-field, #first-name-input')) return 'smartrecruiters';
    if (doc.querySelector('form[action*="formResponse"], .freebirdFormviewerViewFormCard, [jsmodel][data-params*="%.@."]')) return 'googleforms';
    if (doc.querySelector('[data-automation-id="questionItem"], [data-automation-id="questionTitle"]')) return 'msforms';
    return 'generic';
  }

  // tag checks (not instanceof) so controls inside same-origin iframes – another JS realm – are handled too
  const isTA = (el) => !!el && el.tagName === 'TEXTAREA';
  const isSel = (el) => !!el && el.tagName === 'SELECT';
  const isIn = (el) => !!el && el.tagName === 'INPUT';
  const isNative = (el) => isIn(el) || isTA(el) || isSel(el);
  const textOf = (el) => (el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim();

  const typeOf = (el) => (el.getAttribute && (el.getAttribute('type') || '').toLowerCase()) || '';
  const roleOf = (el) => (el.getAttribute && (el.getAttribute('role') || '').toLowerCase()) || '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Walk every element, descending into open shadow roots and (optionally) same-origin iframes not filled by their own copy. */
  function walk(root, cb, descendFrames) {
    const all = root.querySelectorAll('*');
    for (const el of all) {
      cb(el);
      if (el.shadowRoot) walk(el.shadowRoot, cb, descendFrames);
      if (descendFrames && el.tagName === 'IFRAME') {
        try {
          const w = el.contentWindow, d = el.contentDocument;
          if (d && w && !w.__wazifatiAutofill && d.documentElement) walk(d, cb, descendFrames);
        } catch (_) { /* cross-origin: filled by its own injected copy when permitted */ }
      }
    }
  }

  function isEditable(el) {
    const ce = el.getAttribute && el.getAttribute('contenteditable');
    return ce === '' || ce === 'true' || ce === 'plaintext-only';
  }

  function visible(el) {
    if (el.disabled || el.readOnly || el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-readonly') === 'true') return false;
    const type = typeOf(el);
    if (isNative(el) && ['hidden', 'submit', 'button', 'reset', 'image', 'file', 'password', 'search'].includes(type)) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    if (r.width > 0 || r.height > 0) return true;
    // native radios/checkboxes are often visually hidden behind a styled label
    if ((type === 'radio' || type === 'checkbox') && el.closest('label')) { const lr = el.closest('label').getBoundingClientRect(); return lr.width > 0 || lr.height > 0; }
    return false;
  }

  function byId(root, id) { try { return root.getElementById ? root.getElementById(id) : root.querySelector(`#${CSS.escape(id)}`); } catch (_) { return null; } }

  /** Own label of a control (label[for], wrapping label, aria-*, placeholder, name, id…). */
  function describe(el) {
    const parts = [];
    const root = el.getRootNode();
    if (el.id && root.querySelector) {
      try { const l = root.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) parts.push(textOf(l)); } catch (_) { /* ignore */ }
    }
    const wrap = el.closest('label'); if (wrap && !['radio', 'checkbox'].includes(typeOf(el))) parts.push(textOf(wrap));
    const al = el.getAttribute('aria-label'); if (al) parts.push(al);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach((id) => { const n = byId(root, id); if (n) parts.push(textOf(n)); });
    ['placeholder', 'name', 'id', 'title', 'data-automation-id', 'data-qa', 'autocomplete', 'aria-placeholder', 'data-placeholder'].forEach((a) => { const v = el.getAttribute(a); if (v && !/^[a-z]{0,3}\d{2,}$|^(i\d+|r\d+|:r\w+:)$/i.test(v)) parts.push(v.replace(/[_\-[\]]+/g, ' ')); });
    if (parts.join('').length < 3) {
      const box = el.closest('[data-automation-id^="formField"], .field, .form-group, .application-question, li, fieldset, div');
      if (box) { const lab = box.querySelector('label, legend, .label, [class*="label"]'); if (lab) parts.push(textOf(lab)); }
    }
    return parts.join(' | ').slice(0, 300);
  }

  /** The question a control belongs to (Google/Microsoft Forms titles, fieldset legends, group labels…). */
  function questionOf(el) {
    let box = el.closest(QUESTION_BOX);
    // climb out of the radiogroup/group to the question item when the group itself has no title
    for (let i = 0; box && i < 3; i++) {
      const lb = box.getAttribute('aria-labelledby');
      if (lb) { const t = lb.split(/\s+/).map((id) => textOf(byId(box.getRootNode(), id))).join(' ').trim(); if (t) return clean(t); }
      const al = box.getAttribute('aria-label'); if (al && roleOf(box) !== 'listitem') return clean(al);
      const title = [...box.querySelectorAll(TITLE_SEL)].find((n) => !n.contains(el) && !n.closest('[role="radio"], [role="checkbox"], [role="option"]') && textOf(n).length > 1 && textOf(n).length < 300 && !(n.tagName === 'LABEL' && n.querySelector('input[type="radio"], input[type="checkbox"]')));
      if (title) return clean(textOf(title));
      const parent = box.parentElement && box.parentElement.closest(QUESTION_BOX);
      if (!parent || parent === box) break;
      box = parent;
    }
    return '';
  }
  const clean = (s) => String(s || '').replace(/\s*\*\s*$/, '').replace(/\b(required( question)?|optional)\b|مطلوب|إلزامي|\(اختياري\)/gi, '').replace(/\s+/g, ' ').trim().slice(0, 300);

  function setNativeValue(el, value) {
    const proto = isTA(el) ? HTMLTextAreaElement.prototype : isSel(el) ? HTMLSelectElement.prototype : HTMLInputElement.prototype; // brand checks are realm-independent
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    el.focus({ preventScroll: true });
    if (setter) setter.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
  }

  function setEditable(el, value) {
    el.focus({ preventScroll: true });
    let ok = false;
    try {
      const sel = (el.getRootNode().getSelection ? el.getRootNode() : document).getSelection();
      sel.selectAllChildren(el);
      ok = document.execCommand('insertText', false, value);
    } catch (_) { ok = false; }
    if (!ok || textOf(el) !== value.replace(/\s+/g, ' ').trim()) {
      el.textContent = value;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
  }

  /** Click like a user (pointer + mouse + click), but never on anything that could submit or advance the form. */
  function safeClick(el) {
    const r = roleOf(el);
    const okRole = ['radio', 'checkbox', 'switch', 'option', 'listbox', 'combobox', 'menuitemradio', 'menuitemcheckbox'].includes(r) || (isIn(el) && ['radio', 'checkbox'].includes(typeOf(el)));
    const btn = el.closest('button, [role="button"], input[type="submit"]');
    if (btn && (typeOf(btn) === 'submit' || (btn.tagName === 'BUTTON' && !btn.getAttribute('type') && btn.form)) && !okRole) return false;
    if (!okRole && DANGER.test(textOf(el) + ' ' + (el.getAttribute('aria-label') || ''))) return false;
    const o = { bubbles: true, composed: true, cancelable: true, view: window };
    try { el.dispatchEvent(new PointerEvent('pointerdown', o)); } catch (_) { /* old */ }
    el.dispatchEvent(new MouseEvent('mousedown', o));
    try { el.dispatchEvent(new PointerEvent('pointerup', o)); } catch (_) { /* old */ }
    el.dispatchEvent(new MouseEvent('mouseup', o));
    el.click();
    return true;
  }

  const SYN = { yes: ['yes', 'نعم', 'true'], no: ['no', 'لا', 'false'], male: ['male', 'man', 'ذكر'], female: ['female', 'woman', 'انثى', 'أنثى'] };
  const n = (s) => TX.normalize(s);

  function chooseOption(select, value, key) {
    const want = n(value);
    if (!want) return false;
    const opts = [...select.options].filter((o) => o.value !== '' || o.text.trim());
    const wants = (SYN[want] || [want]).map(n);
    let best = opts.find((o) => wants.includes(n(o.text)) || wants.includes(n(o.value)));
    if (!best) best = opts.find((o) => wants.some((w) => n(o.text).includes(w) || (w.length > 3 && w.includes(n(o.text)) && n(o.text).length > 3)));
    if (!best && key === 'country') best = opts.find((o) => /saudi|سعودي/.test(n(o.text)) && /saudi|سعود/.test(want));
    if (!best) { const usable = opts.filter((o) => !PLACEHOLDER.test(o.text.trim())); const i = TX.pickOption(value, usable.map((o) => o.text)); if (i >= 0) best = usable[i]; }
    if (!best || PLACEHOLDER.test(best.text.trim())) return false;
    setNativeValue(select, best.value);
    return true;
  }

  function highlight(el, draft) {
    el.setAttribute(draft ? 'data-wazifati-draft' : 'data-wazifati-filled', '1');
    el.style.setProperty('outline', draft ? '3px dashed #f59e0b' : '2px solid #10b981', 'important');
    el.style.setProperty('outline-offset', '1px');
    if (!['radio', 'checkbox', 'option'].includes(roleOf(el))) el.style.setProperty('background-color', draft ? '#fffbeb' : '#ecfdf5', 'important');
  }

  function valuesFrom(p) {
    const full = p.name || [p.firstName, p.lastName].filter(Boolean).join(' ');
    const parts = full.trim().split(/\s+/);
    return {
      firstName: p.firstName || parts[0] || '', lastName: p.lastName || parts.slice(1).join(' ') || '', middleName: '', fullName: full,
      email: p.email || '', confirmEmail: p.email || '', phone: p.phone || '',
      city: p.city || '', country: p.country || '',
      linkedin: p.links?.linkedin || p.linkedin || '', github: p.links?.github || p.github || '', website: p.links?.portfolio || p.website || '',
      salary: p.expectedSalary ? String(p.expectedSalary) : '', notice: p.noticePeriod || '',
      nationality: p.nationality || '', idType: p.idType || '',
      gpa: p.gpa || '', graduationYear: p.graduationYear || '', university: p.university || '', degree: p.degree || '',
      relocate: p.relocate === true || p.relocate === 'yes' ? 'yes' : p.relocate === false || p.relocate === 'no' ? 'no' : '',
      gender: p.gender || '', coverLetter: p.coverLetter || '',
    };
  }

  function keyFromText(desc, el) {
    const tests = [desc, n(desc)];
    for (const [key, re] of PATTERNS) {
      if (!tests.some((t) => re.test(t))) continue;
      if (key === 'coverLetter' && el && !(isTA(el)) && !isEditable(el)) continue;
      if (key === 'city' && /country|الدولة/i.test(desc) && !/city|المدينة/i.test(desc)) continue;
      if (key === 'website' && /linked.?in|git.?hub/i.test(desc)) continue;
      if (key === 'email' && /e-?mail.{0,20}(updates|newsletter|alerts|marketing)/i.test(desc)) continue;
      return key;
    }
    return null;
  }

  function keyFor(el, desc) {
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).pop();
    if (AUTOCOMPLETE[ac]) return AUTOCOMPLETE[ac];
    const type = typeOf(el);
    if (type === 'email') return /(confirm|re-?enter|repeat|verify)/i.test(desc) ? 'confirmEmail' : 'email';
    if (type === 'tel') return 'phone';
    const k = keyFromText(desc, el);
    if (k) return k;
    if ((isTA(el) || isEditable(el)) && /cover|letter|message|additional|comments|رسالة/i.test(desc)) return 'coverLetter';
    return null;
  }

  // ---------------- toast UI (shadow DOM, never inherits page CSS) ----------------
  function showToast(text, lang, { id = 'wazifati-toast-host', ms = 8000, actions = [] } = {}) {
    try {
      document.getElementById(id)?.remove();
      const host = document.createElement('div');
      host.id = id;
      host.style.cssText = `position:fixed;z-index:2147483647;${id === 'wazifati-toast-host' ? 'bottom:20px' : 'bottom:84px'};left:50%;transform:translateX(-50%);`;
      const sh = host.attachShadow({ mode: 'open' });
      const box = document.createElement('div');
      box.setAttribute('role', 'status');
      box.dir = lang === 'ar' ? 'rtl' : 'ltr';
      box.style.cssText = 'font:15px/1.45 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#064e3b;color:#fff;padding:12px 16px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center;max-width:min(560px,92vw);flex-wrap:wrap;';
      const msg = document.createElement('span');
      msg.textContent = text;
      msg.style.cssText = 'flex:1 1 200px;';
      box.append('✦', msg);
      for (const a of actions) {
        const b = document.createElement('button');
        b.textContent = a.label;
        b.style.cssText = `font:inherit;font-weight:600;border:0;border-radius:10px;padding:6px 12px;cursor:pointer;${a.primary ? 'background:#fff;color:#064e3b;' : 'background:transparent;color:#d1fae5;'}`;
        b.onclick = () => { host.remove(); a.onClick && a.onClick(); };
        box.append(b);
      }
      const x = document.createElement('button');
      x.textContent = '×';
      x.setAttribute('aria-label', 'Close');
      x.style.cssText = 'background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer;';
      x.onclick = () => host.remove();
      box.append(x);
      sh.append(box);
      (document.body || document.documentElement).append(host);
      if (ms) setTimeout(() => host.remove(), ms);
    } catch (_) { /* ignore */ }
  }
  globalThis.__wazifatiToast = function (text, lang) { if (window === window.top) showToast(text, lang); };

  // ---------------- collect fill units ----------------
  const CE_SEL = '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
  function collect(descend) {
    const natives = [], aria = [], editables = [];
    walk(document, (el) => {
      if (el.matches('input, textarea, select')) natives.push(el);
      else if (el.matches('[role="radio"], [role="checkbox"], [role="switch"], [role="listbox"], [role="combobox"], [role="textbox"], button[aria-haspopup="listbox"]')) aria.push(el);
      else if (el.matches(CE_SEL) && !el.parentElement?.closest(CE_SEL)) editables.push(el);
    }, descend);
    const units = [];
    const groups = new Map();
    const groupKey = (el) => {
      const named = isIn(el) && el.name ? `name:${el.getRootNode() === document ? '' : 'sr'}${el.name}` : null;
      const box = el.closest('[role="radiogroup"], [role="group"], fieldset, [role="listitem"], [data-automation-id="questionItem"], [role="list"]') || el.parentElement;
      return named || box;
    };
    for (const el of natives) {
      const type = typeOf(el);
      if (type === 'radio' || type === 'checkbox') {
        const k = groupKey(el);
        if (!groups.has(k)) groups.set(k, { kind: 'choice', options: [], multi: type === 'checkbox', anchor: el });
        groups.get(k).options.push({ el, label: optionLabel(el), native: true });
      } else if (isSel(el)) units.push({ kind: 'select', el });
      else if (type === 'date' || type === 'time' || type === 'datetime-local' || type === 'month') units.push({ kind: 'date', el });
      else if (roleOf(el) === 'combobox' || el.getAttribute('aria-autocomplete') === 'list') units.push({ kind: 'combo-input', el });
      else units.push({ kind: 'text', el });
    }
    for (const el of aria) {
      const r = roleOf(el);
      if (r === 'radio' || r === 'checkbox' || r === 'switch') {
        const k = groupKey(el);
        if (!groups.has(k)) groups.set(k, { kind: 'choice', options: [], multi: r !== 'radio', anchor: el });
        groups.get(k).options.push({ el, label: optionLabel(el), native: false });
      } else if (r === 'textbox') { if (isEditable(el)) units.push({ kind: 'editable', el }); }
      else if (r === 'listbox' && (el.closest('[role="combobox"]') || isPopup(el))) continue; // popup list of a combobox / dropdown button
      else units.push({ kind: 'listbox', el });
    }
    for (const el of editables) if (!units.some((u) => u.el === el)) units.push({ kind: 'editable', el });
    for (const g of groups.values()) units.push(g);
    return units;
  }

  function isPopup(el) {
    if (!el.id) return el.tagName === 'UL';
    try { return !!el.getRootNode().querySelector(`[aria-controls~="${CSS.escape(el.id)}"], [aria-owns~="${CSS.escape(el.id)}"]`) || !!document.querySelector(`[aria-controls~="${CSS.escape(el.id)}"], [aria-owns~="${CSS.escape(el.id)}"]`); } catch (_) { return false; }
  }

  function optionLabel(el) {
    const own = el.getAttribute('aria-label') || el.getAttribute('data-value') || el.getAttribute('data-answer-value');
    if (own) return own.trim();
    if (el.id) { try { const l = el.getRootNode().querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return textOf(l); } catch (_) { /* ignore */ } }
    const lab = el.closest('label'); if (lab) return textOf(lab);
    const lb = el.getAttribute('aria-labelledby'); if (lb) return lb.split(/\s+/).map((id) => textOf(byId(el.getRootNode(), id))).join(' ');
    const t = textOf(el); if (t) return t;
    const sib = el.nextElementSibling || el.parentElement?.nextElementSibling; return sib ? textOf(sib) : el.value || '';
  }

  // ---------------- value resolution ----------------
  /** Strong label only (label[for], wrapping label, aria-label/labelledby): what a user would read as the field's question. */
  function labelText(el) {
    const parts = [];
    const root = el.getRootNode();
    if (el.id && root.querySelector) { try { const l = root.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) parts.push(textOf(l)); } catch (_) { /* ignore */ } }
    const wrap = el.closest('label'); if (wrap) parts.push(textOf(wrap));
    const al = el.getAttribute('aria-label'); if (al) parts.push(al);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach((id) => { const x = byId(root, id); if (x) parts.push(textOf(x)); });
    return clean(parts.join(' ')).slice(0, 300);
  }

  function resolve(unit, ctx) {
    const el = unit.anchor || unit.el;
    const q = questionOf(el);
    let key;
    let question;
    if (unit.kind === 'choice') { question = q || (unit.options.length === 1 ? labelText(unit.options[0].el) : ''); key = question ? keyFromText(question, null) : null; }
    else {
      const own = describe(el);
      question = labelText(el) || q || clean(el.getAttribute('placeholder') || '');
      key = unit.kind === 'listbox' ? keyFromText(own, null) || (q ? keyFromText(q, null) : null) : keyFor(el, own) || (q ? keyFromText(q, el) : null);
    }
    unit.q = question;
    if (key === 'coverLetter' && !(unit.kind === 'text' && isTA(el)) && unit.kind !== 'editable') key = null;
    if (key === 'coverLetter' && question && ctx.answers.length) {
      const strong = TX.bestMatch(question, ctx.answers, 0.75);
      if (strong) return { key: 'answer', value: strong.item.a, from: 'answer', answerId: strong.item.id };
    }
    if (key && ctx.values[key]) return { key, value: ctx.values[key], from: 'profile' };
    if (question && ctx.answers.length) {
      const m = TX.bestMatch(question, ctx.answers, 0.62);
      if (m) return { key: 'answer', value: m.item.a, from: 'answer', answerId: m.item.id };
    }
    return { key, value: '' };
  }

  async function waitFor(fn, ms = 1500) {
    const end = Date.now() + ms;
    for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) return null; await sleep(40); }
  }

  function popupOptions(el) {
    const ids = [el.getAttribute('aria-controls'), el.getAttribute('aria-owns')].filter(Boolean).join(' ').split(/\s+/).filter(Boolean);
    let opts = [];
    for (const id of ids) { const box = byId(el.getRootNode(), id) || document.getElementById(id); if (box) opts.push(...box.querySelectorAll('[role="option"]')); }
    if (!opts.length) opts = [...el.querySelectorAll('[role="option"]')];
    const vis = (o) => { const r = o.getBoundingClientRect(); return (r.width > 0 || r.height > 0) && getComputedStyle(o).visibility !== 'hidden'; };
    let shown = opts.filter(vis);
    if (!shown.length) { const all = []; walk(document, (x) => { if (roleOf(x) === 'option') all.push(x); }, false); shown = all.filter(vis); }
    return shown.filter((o) => o.getAttribute('aria-disabled') !== 'true');
  }

  const optText = (o) => o.getAttribute('aria-label') || o.getAttribute('data-value') || textOf(o);

  async function fillListbox(el, value) {
    const cur = textOf(el.querySelector('[aria-selected="true"]') || el);
    if (cur && !PLACEHOLDER.test(cur) && !/choose|select|اختر/i.test(cur) && !el.getAttribute('data-wazifati-filled')) return false;
    if (!safeClick(el)) return false;
    const opts = await waitFor(() => { const o = popupOptions(el).filter((x) => !PLACEHOLDER.test(optText(x).trim()) && (x.getAttribute('data-value') ?? 'x') !== ''); return o.length ? o : null; }, 1500);
    if (!opts) { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })); return false; }
    const i = TX.pickOption(value, opts.map(optText));
    if (i < 0) { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })); try { safeClick(el); } catch (_) { /* close */ } return false; }
    safeClick(opts[i]);
    await sleep(60);
    return true;
  }

  async function fillComboInput(el, value) {
    if (el.value && el.value.trim()) return false;
    setNativeValue(el, value);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
    const opts = await waitFor(() => { const o = popupOptions(el); return o.length ? o : null; }, 900);
    if (opts) { const i = TX.pickOption(value, opts.map(optText)); if (i >= 0) safeClick(opts[i]); }
    return true;
  }

  function toDateValue(type, v) {
    const s = String(v || '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    let y, mo, d;
    if (m) [, y, mo, d] = m; else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [, d, mo, y] = m; else if ((m = s.match(/^(\d{1,2}):(\d{2})/)) && type === 'time') return `${m[1].padStart(2, '0')}:${m[2]}`;
    if (!y) return '';
    const date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return type === 'month' ? date.slice(0, 7) : type === 'datetime-local' ? `${date}T09:00` : type === 'date' ? date : '';
  }

  /**
   * Fill the current document. Returns a promise of a summary; never submits.
   * opts: {lang, overwrite, silent, toast, toastNone, toastBlocked, answers, onlyNew, descendFrames}
   */
  async function fillDocument(profile, opts = {}) {
    const lang = opts.lang || 'en';
    if (BLOCKED.some((re) => re.test(location.hostname))) {
      if (!opts.silent && window === window.top) showToast(opts.toastBlocked || 'Wazifati AI does not autofill on this job board. Apply on the site yourself.', lang);
      return { blocked: true, filled: 0, fields: [], platform: 'blocked', url: location.href };
    }
    const platform = detectPlatform(document);
    const ctx = { values: valuesFrom(profile || {}), answers: Array.isArray(opts.answers) ? opts.answers : [] };
    const used = new Set();
    const filled = [];
    const usedAnswers = [];
    const record = (el, key, how, extra = {}) => { highlight(el); el.setAttribute('data-wazifati-key', key); filled.push({ key, name: el.name || el.id || '', how, ...extra }); };

    const fillText = (el, key, val) => {
      if (!el || used.has(el) || !visible(el) || !val) return false;
      used.add(el);
      if (!opts.overwrite && (isEditable(el) ? textOf(el) : el.value && el.value.trim())) return false;
      if (isEditable(el)) setEditable(el, val);
      else {
        let v = val;
        if (typeOf(el) === 'number') v = String(val).replace(/[^\d.]/g, '');
        if (!v) return false;
        if (el.maxLength > 0 && v.length > el.maxLength) v = v.slice(0, el.maxLength);
        setNativeValue(el, v);
        el.setAttribute('data-wazifati-value', v);
      }
      return true;
    };

    // 1) platform-specific selectors
    const sel = PLATFORM_SELECTORS[platform] || {};
    for (const [key, css] of Object.entries(sel)) {
      for (const el of document.querySelectorAll(css)) if (fillText(el, key, ctx.values[key])) { record(el, key, 'value'); break; }
    }

    // 2) every other control, question by question
    const units = collect(opts.descendFrames !== false);
    for (const u of units) {
      const el = u.anchor || u.el;
      if (used.has(el) || (opts.onlyNew && el.hasAttribute('data-wazifati-seen'))) continue;
      if (u.kind === 'choice') { if (!u.options.some((o) => visible(o.el))) continue; } else if (!visible(el)) continue;
      el.setAttribute('data-wazifati-seen', '1');
      const r = resolve(u, ctx);
      if (!r.value) continue;
      // avoid filling the same profile value into unrelated duplicates
      if (r.from === 'profile' && filled.some((f) => f.key === r.key) && !['coverLetter', 'confirmEmail', 'website'].includes(r.key)) continue;
      let ok = false;
      try {
        if (u.kind === 'text' || u.kind === 'editable') {
          ok = fillText(u.el, r.key, r.value);
          if (ok) record(u.el, r.key, 'value');
        } else if (u.kind === 'select') {
          used.add(u.el);
          if (!opts.overwrite && u.el.selectedIndex > 0) continue;
          ok = chooseOption(u.el, r.value, r.key);
          if (ok) record(u.el, r.key, 'select');
        } else if (u.kind === 'date') {
          used.add(u.el);
          let v = toDateValue(typeOf(u.el), r.value);
          if (!v && r.from === 'profile' && u.q && ctx.answers.length) { const m = TX.bestMatch(u.q, ctx.answers, 0.62); if (m) { v = toDateValue(typeOf(u.el), m.item.a); r.answerId = m.item.id; } }
          if (v && (opts.overwrite || !u.el.value)) { setNativeValue(u.el, v); ok = true; record(u.el, r.key, 'date'); }
        } else if (u.kind === 'combo-input') {
          used.add(u.el);
          ok = await fillComboInput(u.el, r.value);
          if (ok) record(u.el, r.key, 'combobox');
        } else if (u.kind === 'listbox') {
          used.add(u.el);
          ok = await fillListbox(u.el, r.value);
          if (ok) record(u.el, r.key, 'listbox');
        } else if (u.kind === 'choice') {
          used.add(el);
          const opts2 = u.options.filter((o) => visible(o.el));
          const checked = (o) => (o.native ? o.el.checked : o.el.getAttribute('aria-checked') === 'true');
          if (!opts.overwrite && opts2.some(checked)) continue;
          const wants = u.multi ? String(r.value).split(/\s*[;,،\n|]\s*/).filter(Boolean) : [String(r.value)];
          let picked = 0;
          for (const w of wants) {
            const i = TX.pickOption(w, opts2.map((o) => o.label));
            if (i < 0) continue;
            const o = opts2[i];
            if (u.multi && CONSENT.test(o.label) && r.from !== 'answer') continue; // never tick consent boxes from the profile
            if (u.multi && opts2.length === 1 && CONSENT.test(o.label + ' ' + (u.q || ''))) continue; // nor a lone "I agree" box
            if (!checked(o) && safeClick(o.el)) { highlight(o.el); o.el.setAttribute('data-wazifati-key', r.key); picked++; }
          }
          if (picked) { ok = true; filled.push({ key: r.key, how: u.multi ? 'checkbox' : 'radio', count: picked }); }
        }
      } catch (e) { ok = false; }
      if (ok && r.answerId) usedAnswers.push(r.answerId);
    }

    // 3) the user's own CV file from Wazifati cloud (only when connected): attached to the CV/resume upload field
    if (opts.resume && opts.resume.b64) {
      try { const el = attachResume(opts.resume, opts.descendFrames !== false); if (el) record(el, 'resume', 'file'); } catch (_) { /* best effort */ }
    }

    const count = filled.length;
    if (!opts.silent && window === window.top) {
      const tmpl = count ? (opts.toast || '{n} fields filled – please review and submit.') : (opts.toastNone || 'No fillable fields found on this page.');
      showToast(tmpl.replace('{n}', String(count)), lang);
    }
    return { blocked: false, filled: count, fields: filled.map((f) => f.key), answersUsed: usedAnswers, platform, url: location.href };
  }

  const RESUME_RE = /resume|résumé|\bcv\b|curriculum|السيرة|سيرة ذاتية|سيرتك/i;
  const COVER_RE = /cover|letter|transcript|certificate|خطاب|شهادة/i;
  /** Attach the CV to the right file input (resume/CV label, or the only file input that is not for a cover letter). */
  function attachResume(resume, descend) {
    const inputs = [];
    walk(document, (el) => { if (el.tagName === 'INPUT' && String(el.type).toLowerCase() === 'file' && !el.disabled) inputs.push(el); }, descend);
    if (!inputs.length) return null;
    const desc = (el) => [labelText(el), questionOf(el), el.name, el.id, el.getAttribute('aria-label'), el.getAttribute('data-automation-id'), el.getAttribute('data-qa')].filter(Boolean).join(' ');
    let target = inputs.find((el) => RES_OK(desc(el)));
    if (!target && inputs.length === 1 && !COVER_RE.test(desc(inputs[0]))) target = inputs[0];
    if (!target || (target.files && target.files.length)) return null;
    const win = target.ownerDocument.defaultView || window;
    const bin = atob(resume.b64);
    const bytes = new win.Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new win.File([bytes], resume.name || 'cv.pdf', { type: resume.mime || 'application/octet-stream' });
    const dt = new win.DataTransfer();
    dt.items.add(file);
    target.files = dt.files;
    target.dispatchEvent(new win.Event('input', { bubbles: true }));
    target.dispatchEvent(new win.Event('change', { bubbles: true }));
    target.setAttribute('data-wazifati-file', resume.name || 'cv');
    return target;
  }
  function RES_OK(text) { return RESUME_RE.test(text) && !/cover/i.test(text); }

  globalThis.__wazifatiAutofill = function (profile, opts = {}) {
    state.profile = profile; state.opts = { ...opts, silent: true };
    if (opts.capture && opts.capture !== 'off') installCapture(opts);
    return fillDocument(profile, opts);
  };

  // ---------------- Auto-fill each step (MutationObserver + URL watcher, debounced) ----------------
  const state = { profile: null, opts: {}, observer: null, timer: 0, poll: 0, lastUrl: location.href, running: false, captureOn: false, capture: 'off', pending: null, stepCount: 0 };

  function schedule() {
    clearTimeout(state.timer);
    state.timer = setTimeout(runStep, 650);
  }

  async function runStep() {
    if (state.running || !state.observer) return;
    state.running = true;
    try {
      const res = await fillDocument(state.profile, { ...state.opts, silent: true, onlyNew: true });
      if (res.filled) {
        state.stepCount += res.filled;
        if (window === window.top) showToast((state.opts.toastStep || 'Wazifati AI filled {n} new fields – review them.').replace('{n}', String(res.filled)), state.opts.lang, { ms: 5000 });
        try { if (globalThis.chrome?.runtime?.id) chrome.runtime.sendMessage({ type: 'wazifati-step-filled', filled: res.filled, answersUsed: res.answersUsed }).catch(() => {}); } catch (_) { /* extension reloaded */ }
      }
    } finally { state.running = false; }
  }

  globalThis.__wazifatiWatch = function (profile, opts = {}) {
    state.profile = profile; state.opts = { ...state.opts, ...opts };
    if (BLOCKED.some((re) => re.test(location.hostname))) return { watching: false, blocked: true };
    if (opts.capture && opts.capture !== 'off') installCapture(opts);
    if (state.observer) return { watching: true };
    // mark what is already there so only NEW fields are handled on later steps
    state.observer = new MutationObserver((muts) => { if (muts.some((m) => m.addedNodes.length || m.type === 'attributes')) schedule(); });
    state.observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class', 'aria-hidden'] });
    state.poll = setInterval(() => { if (location.href !== state.lastUrl) { state.lastUrl = location.href; schedule(); } }, 700);
    window.addEventListener('popstate', schedule);
    window.addEventListener('hashchange', schedule);
    return { watching: true };
  };

  globalThis.__wazifatiUnwatch = function () {
    if (state.observer) state.observer.disconnect();
    state.observer = null;
    clearInterval(state.poll); clearTimeout(state.timer);
    window.removeEventListener('popstate', schedule);
    window.removeEventListener('hashchange', schedule);
    return { watching: false };
  };
  globalThis.__wazifatiWatching = () => !!state.observer;

  // ---------------- Smart answer bank: capture the user's own answers (with consent) ----------------
  function sendCapture(q, a) {
    try {
      if (globalThis.chrome?.runtime?.id) { chrome.runtime.sendMessage({ type: 'wazifati-save-answer', q, a }).catch(() => {}); return; }
    } catch (_) { /* fall through */ }
    (globalThis.__wazifatiCaptured = globalThis.__wazifatiCaptured || []).push({ q, a });
  }

  function looksSensitive(q, a) {
    return /password|passcode|cvv|card|iban|كلمة (السر|المرور)|البطاقة|national id number|iqama number|رقم الهوية|رقم الإقامة|passport number|رقم الجواز/i.test(q) || /\b(?:\d[ -]?){9,19}\b/.test(a);
  }

  function onUserAnswer(target) {
    if (!state.captureOn || !target || !target.getAttribute) return;
    let el = target, a = '';
    const r = roleOf(el);
    if (isIn(el) || isTA(el)) {
      const type = typeOf(el);
      if (['password', 'hidden', 'file', 'email', 'tel', 'search', 'submit', 'button'].includes(type)) return;
      if (type === 'radio') a = el.checked ? optionLabel(el) : '';
      else if (type === 'checkbox') { const box = el.closest('fieldset, [role="group"], [role="list"], [role="listitem"]') || el.parentElement; a = [...box.querySelectorAll('input[type="checkbox"]')].filter((x) => x.checked).map(optionLabel).join('; '); }
      else a = el.value;
    } else if (isSel(el)) a = el.selectedIndex > 0 ? el.options[el.selectedIndex].text : '';
    else if (r === 'radio' || r === 'option') a = optionLabel(el);
    else if (isEditable(el)) a = textOf(el);
    else return;
    a = String(a || '').trim();
    if (!a || a.length > 3000) return;
    if (el.getAttribute('data-wazifati-value') === a || (el.hasAttribute('data-wazifati-filled') && !el.hasAttribute('data-wazifati-value'))) return;
    const anchor = r === 'option' ? (el.closest('[role="listbox"]') || el) : el;
    const isOpt = r === 'radio' || r === 'option' || ['radio', 'checkbox'].includes(typeOf(el));
    const q = (isOpt ? '' : labelText(anchor)) || questionOf(anchor) || (isOpt ? '' : clean(anchor.getAttribute('placeholder') || ''));
    if (!q || q.length < 3 || looksSensitive(q, a)) return;
    const pk = keyFromText(q + ' | ' + (r ? '' : describe(anchor)), el);
    if (pk && pk !== 'coverLetter') return; // profile fields are already known
    const key = TX.normalize(q);
    if (state.lastSaved && state.lastSaved[key] === a) return;
    if (state.capture === 'auto') { (state.lastSaved = state.lastSaved || {})[key] = a; sendCapture(q, a); return; }
    // ask first (one small prompt, latest answer wins)
    clearTimeout(state.askTimer);
    state.askTimer = setTimeout(() => {
      const L = state.opts.lang === 'ar';
      showToast(`${L ? 'حفظ إجابتك لهذا السؤال لاستخدامها لاحقًا؟' : 'Save your answer to reuse next time?'} «${q.slice(0, 60)}»`, state.opts.lang, {
        id: 'wazifati-ask-host', ms: 12000,
        actions: [{ label: L ? 'احفظ الإجابة' : 'Save this answer', primary: true, onClick: () => { (state.lastSaved = state.lastSaved || {})[key] = a; sendCapture(q, a); } }, { label: L ? 'لا' : 'No' }],
      });
    }, 400);
  }

  function installCapture(opts) {
    state.capture = opts.capture;
    if (state.captureOn) return;
    state.captureOn = true;
    const path0 = (e) => (e.composedPath && e.composedPath()[0]) || e.target;
    document.addEventListener('change', (e) => { if (e.isTrusted) onUserAnswer(path0(e)); }, true);
    document.addEventListener('focusout', (e) => { const t = path0(e); if (e.isTrusted && t && isEditable(t)) onUserAnswer(t); }, true);
    document.addEventListener('click', (e) => { const t = path0(e); const opt = t && t.closest && t.closest('[role="radio"], [role="option"]'); if (opt && e.isTrusted) setTimeout(() => onUserAnswer(opt), 60); }, true);
  }

  // ---------------- AI drafts for open questions (the side panel asks the AI, the page shows highlighted drafts) ----------------
  globalThis.__wazifatiOpenQuestions = function (limit = 6) {
    const out = [];
    for (const u of collect(true)) {
      if (out.length >= limit) break;
      const el = u.el;
      if (!el || !(u.kind === 'editable' || (u.kind === 'text' && (isTA(el) || el.maxLength === -1 || el.maxLength > 150)))) continue;
      if (!visible(el) || (isEditable(el) ? textOf(el) : el.value).trim()) continue;
      const q = questionOf(el) || describe(el);
      if (!q || q.length < 8) continue;
      const k = keyFor(el, q);
      if (k && k !== 'coverLetter') continue;
      if (!isTA(el) && !isEditable(el) && !/\b(why|describe|explain|tell us|motivat)|لماذا|اشرح|صف|تحدث|عرّف|عرف/i.test(q)) continue;
      const id = `fq${Math.random().toString(36).slice(2, 9)}`;
      el.setAttribute('data-wazifati-qid', id);
      out.push({ id, q: q.slice(0, 300) });
    }
    return out;
  };

  globalThis.__wazifatiPutDraft = function (id, text) {
    let target = null;
    walk(document, (el) => { if (!target && el.getAttribute && el.getAttribute('data-wazifati-qid') === id) target = el; }, true);
    if (!target) return false;
    if (isEditable(target)) setEditable(target, text); else setNativeValue(target, text);
    highlight(target, true);
    target.setAttribute('title', 'Wazifati AI AI draft – please review and edit before submitting');
    return true;
  };
})();
