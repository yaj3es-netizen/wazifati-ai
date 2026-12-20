// Wazifati AI – sending through the user's own accounts, from the service worker, after the user confirmed each message:
//   • WhatsApp: WhatsApp Web, linked once by scanning its QR code; each message opens the chat with the text in place and
//     presses Send in that tab.
//   • Gmail: the user's signed-in Gmail (web compose), with the CV attached; presses Send.
// There is no server: raw SMTP with a Gmail app password needs a TCP socket that Chrome extensions cannot open.
// The page functions below are injected with chrome.scripting and must stay self-contained.

export const WA_URL = 'https://web.whatsapp.com/';
export const GMAIL_URL = 'https://mail.google.com/';

/** "055 123 4567" / "+966551234567" / "00966…" → "966551234567"; other countries' full numbers are kept as digits. */
export function waNumber(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (/^05\d{8}$/.test(d)) d = `966${d.slice(1)}`;
  if (/^5\d{8}$/.test(d)) d = `966${d}`;
  return /^\d{9,15}$/.test(d) ? d : '';
}

export function waSendUrl(phone, text) { return `${WA_URL}send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}&type=phone_number&app_absent=0`; }
export function gmailComposeFullUrl({ to = '', subject = '', body = '' }) {
  return `${GMAIL_URL}mail/?view=cm&fs=1&tf=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// ---------------- page functions (run inside web.whatsapp.com / mail.google.com) ----------------
export function waPageState() {
  if (document.querySelector('#pane-side, [data-testid="chat-list"], div[aria-label="Chat list"], div[aria-label="قائمة الدردشات"], div[data-testid="wa-ready"]')) return 'ready';
  if (document.querySelector('canvas[aria-label*="Scan" i], canvas[aria-label*="QR" i], div[data-ref] canvas, div[data-testid="qrcode"], [data-testid="link-device-qrcode"]')) return 'qr';
  return 'loading';
}

export async function waPageSend(text, timeoutMs = 30000) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const outCount = () => document.querySelectorAll('div.message-out, [data-testid="msg-out"], div[class*="message-out"]').length;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (document.querySelector('canvas[aria-label*="Scan" i], div[data-testid="qrcode"], div[data-ref] canvas')) return { ok: false, state: 'qr' };
    const dlg = document.querySelector('div[role="dialog"], [data-animate-modal-popup="true"]');
    if (dlg && /invalid|not on whatsapp|غير صالح|ليس على واتساب|غير مسجل/i.test(dlg.innerText || '')) return { ok: false, error: 'invalid' };
    const box = document.querySelector('footer div[contenteditable="true"], div[contenteditable="true"][data-tab="10"], div[aria-label="Type a message"][contenteditable="true"], div[aria-label="اكتب رسالة"][contenteditable="true"]');
    if (box) {
      if (!(box.innerText || '').trim()) { box.focus(); document.execCommand('insertText', false, text); await sleep(300); }
      const icon = document.querySelector('button[aria-label="Send"], button[aria-label="إرسال"], span[data-icon="send"], span[data-icon="wds-ic-send-filled"], [data-testid="send"]');
      const btn = icon && (icon.closest('button, [role="button"]') || icon);
      if (btn) {
        const before = outCount();
        btn.click();
        for (let i = 0; i < 40; i++) {
          await sleep(250);
          if (outCount() > before) return { ok: true };
        }
        return { ok: true, unverified: true };
      }
    }
    await sleep(250);
  }
  return { ok: false, error: 'timeout' };
}

export async function gmailPageSend(att, timeoutMs = 45000) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const t0 = Date.now();
  const left = () => timeoutMs - (Date.now() - t0);
  if (/accounts\.google\.com/.test(location.host) || /ServiceLogin|signin/.test(location.href)) return { ok: false, error: 'signin' };
  let body = null;
  while (left() > 0) {
    body = document.querySelector('div[aria-label="Message Body"], div[aria-label="نص الرسالة"], div[g_editable="true"], div.editable[contenteditable="true"], div[role="textbox"][contenteditable="true"]');
    if (body) break;
    if (/accounts\.google\.com/.test(location.host)) return { ok: false, error: 'signin' };
    await sleep(250);
  }
  if (!body) return { ok: false, error: 'no-compose' };
  const scope = body.closest('div[role="dialog"], div[role="region"], form, table') || document;
  if (att && att.base64) {
    const input = scope.querySelector('input[type="file"][name="Filedata"]') || document.querySelector('input[type="file"][name="Filedata"]') || document.querySelector('input[type="file"]');
    if (!input) return { ok: false, error: 'no-attach' };
    const bin = atob(att.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], att.name, { type: att.type || 'application/octet-stream' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const stem = att.name.replace(/\.[^.]+$/, '');
    let attached = false;
    while (left() > 0) {
      await sleep(300);
      const busy = document.querySelector('div[role="progressbar"]:not([aria-valuenow="100"])');
      const chip = [...document.querySelectorAll('[aria-label], a, span, div')].some((e) => e.childElementCount === 0 && ((e.textContent || '').includes(stem) || (e.getAttribute('aria-label') || '').includes(stem)));
      if (chip && !busy) { attached = true; break; }
    }
    if (!attached) return { ok: false, error: 'attach-timeout' };
  }
  const send = document.querySelector('div[role="button"][data-tooltip^="Send"], div[role="button"][aria-label^="Send"], div[role="button"][data-tooltip^="إرسال"], div[role="button"][aria-label^="إرسال"], button[aria-label^="Send"]');
  if (!send) return { ok: false, error: 'no-send' };
  for (const type of ['mousedown', 'mouseup', 'click']) send.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
  while (left() > 0) {
    await sleep(250);
    if (document.querySelector('#link_vsm') || /Message sent|تم إرسال الرسالة/.test(document.body.innerText || '')) return { ok: true };
    const alert = document.querySelector('div[role="alertdialog"]');
    if (alert && (alert.innerText || '').trim()) return { ok: false, error: 'gmail', detail: alert.innerText.slice(0, 140) };
    if (!document.contains(send)) return { ok: true, unverified: true };
  }
  return { ok: true, unverified: true };
}

// ---------------- service-worker side ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function waitComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; chrome.tabs.onUpdated.removeListener(on); clearTimeout(timer); resolve(v); } };
    const on = (id, info, tab) => { if (id === tabId && info.status === 'complete') finish(tab); };
    const timer = setTimeout(() => finish(null), timeoutMs);
    chrome.tabs.onUpdated.addListener(on);
    chrome.tabs.get(tabId).then((tab) => { if (tab && tab.status === 'complete') finish(tab); }).catch(() => finish(null));
  });
}

async function run(tabId, func, args = []) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return r && r.result;
}

async function waTab({ create = true } = {}) {
  const [tab] = await chrome.tabs.query({ url: `${WA_URL}*` });
  if (tab) return tab;
  if (!create) return null;
  return chrome.tabs.create({ url: WA_URL, active: false, pinned: true });
}

/** 'none' (no WhatsApp tab) | 'loading' | 'qr' (needs linking) | 'ready'. With open: true a WhatsApp Web tab is opened. */
export async function waStatus({ open = false, waitMs = 12000 } = {}) {
  const tab = await waTab({ create: open });
  if (!tab) return { state: 'none' };
  await waitComplete(tab.id, waitMs);
  const t0 = Date.now();
  let state = 'loading';
  while (Date.now() - t0 < waitMs) {
    try { state = await run(tab.id, waPageState); } catch (_) { state = 'loading'; }
    if (state !== 'loading') break;
    await sleep(500);
  }
  return { state, tabId: tab.id };
}

/** Bring the WhatsApp Web tab forward so the user can scan the QR code with their phone (one time). */
export async function waShowLink() {
  const tab = await waTab({ create: true });
  await chrome.tabs.update(tab.id, { active: true });
  if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true });
  return { tabId: tab.id };
}

/** Send one WhatsApp message (the user confirmed it in the side panel). */
export async function waSend({ phone, text }) {
  const num = waNumber(phone);
  if (!num) return { ok: false, error: 'number' };
  if (!String(text || '').trim()) return { ok: false, error: 'empty' };
  const tab = await waTab({ create: true });
  await chrome.tabs.update(tab.id, { url: waSendUrl(num, text) });
  await sleep(400);
  await waitComplete(tab.id, 30000);
  let res = null;
  for (let i = 0; i < 3 && !res; i++) {
    try { res = await run(tab.id, waPageSend, [text, 30000]); } catch (_) { await sleep(1000); }
  }
  return res || { ok: false, error: 'timeout' };
}

/** Is the user signed in to Gmail in this browser? (Gmail's own Atom feed answers 200 when signed in, 401 when not.) */
export async function gmailStatus({ fetchImpl = globalThis.fetch } = {}) {
  try {
    const r = await fetchImpl(`${GMAIL_URL}mail/u/0/feed/atom`, { credentials: 'include', redirect: 'manual' });
    if (r.status === 200) {
      const txt = await r.text();
      return { state: 'ready', email: (txt.match(/<title>Gmail - [^<]*?for ([^<\s]+)<\/title>/) || [])[1] || '' };
    }
    return { state: 'signin' };
  } catch (_) { return { state: 'unknown' }; }
}

/** Send one email through the user's Gmail web compose (the user confirmed it), with the CV attached when given. */
export async function gmailSend({ to, subject, body, attachment }) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to || '').trim())) return { ok: false, error: 'to' };
  const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
  await chrome.tabs.update(tab.id, { url: gmailComposeFullUrl({ to, subject, body }) });
  await sleep(300);
  await waitComplete(tab.id, 30000);
  let res;
  // Gmail can still be redirecting when the tab first reports complete, so injection can fail; wait and retry (as for WhatsApp).
  for (let i = 0; i < 3; i++) {
    try { res = await run(tab.id, gmailPageSend, [attachment || null, 45000]); break; } catch (e) { res = { ok: false, error: 'inject', detail: e.message }; await sleep(1000); await waitComplete(tab.id, 15000); }
  }
  if (res && res.ok) { await sleep(1200); chrome.tabs.remove(tab.id).catch(() => {}); }
  else if (res && res.error === 'signin') chrome.tabs.update(tab.id, { active: true }).catch(() => {});
  return res || { ok: false, error: 'timeout' };
}

// ---------------- web search (dorks) in a background window ----------------
/**
 * Run search queries on Google in a minimised background window (never focused) and read the result links.
 * Stops early when Google asks for a captcha. Returns [{ q, kind, results, blocked }].
 */
export async function runDorks(queries, scrape, { gapMs = 1500, urlFor } = {}) {
  const out = [];
  let win = null;
  try {
    for (const d of queries) {
      const url = urlFor(d.q);
      let tabId;
      if (!win) {
        try { win = await chrome.windows.create({ url, focused: false, state: 'minimized', type: 'normal' }); }
        catch (_) { win = await chrome.windows.create({ url, focused: false, type: 'normal' }); }
        tabId = win.tabs[0].id;
      } else {
        tabId = win.tabs[0].id;
        await chrome.tabs.update(tabId, { url });
        await sleep(300);
      }
      await waitComplete(tabId, 20000);
      await sleep(600);
      let r = null;
      try { r = await run(tabId, scrape); } catch (e) { r = { results: [], blocked: false, error: e.message }; }
      out.push({ q: d.q, kind: d.kind, results: (r && r.results) || [], blocked: !!(r && r.blocked) });
      if (r && r.blocked) break;
      await sleep(gapMs);
    }
  } finally {
    if (win) chrome.windows.remove(win.id).catch(() => {});
  }
  return out;
}
