// Wazifati AI – the "Wazifati cloud (optional)" card. One component, used by Options, the side panel (settings +
// last wizard step) and the popup. Every button that needs a permission asks for it directly inside the click.
import { t } from './i18n.js';
import { loadConfig, getCloud, getBaseUrl, normalizeBase, requestCloudPermissions, connectWithGoogle, connectWithCode, disconnect, syncProfile } from './cloud.js';

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const ICON_CLOUD = 'M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z';
const svg = (d, size = 20) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p);
  return s;
};
const GOOGLE_G = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('width', '18'); s.setAttribute('height', '18'); s.setAttribute('aria-hidden', 'true');
  for (const [fill, d] of [['#FFC107', 'M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z'], ['#FF3D00', 'M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z'], ['#4CAF50', 'M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z'], ['#1976D2', 'M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z']]) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', fill); p.setAttribute('d', d); s.append(p);
  }
  return s;
};

export function cloudErrorText(e) {
  const code = (e && e.code) || 'network';
  const key = `clErr_${code}`;
  const s = t(key);
  return s === key ? t('clErr_generic', { e: (e && e.message) || code }) : s;
}

/**
 * Render the card into `root`. opts: {compact:boolean, onChange:fn(state)}
 * compact: hides the server field when the operator configured a default (wizard / popup).
 */
export async function mountCloudCard(root, opts = {}) {
  const cfg = await loadConfig();
  const state = { base: await getBaseUrl(), cloud: await getCloud(), busy: false };
  const statusEl = h('p', { class: 'status', role: 'status', 'aria-live': 'polite', id: opts.idPrefix ? `${opts.idPrefix}Status` : undefined });
  const setStatus = (msg, kind = '') => { statusEl.textContent = msg || ''; statusEl.classList.toggle('ok', kind === 'ok'); statusEl.classList.toggle('err', kind === 'err'); };
  const id = (s) => (opts.idPrefix ? `${opts.idPrefix}${s}` : undefined);

  async function refresh() { state.cloud = await getCloud(); state.base = await getBaseUrl(); render(); if (opts.onChange) opts.onChange(state.cloud); }

  async function afterConnect() {
    setStatus(t('clSyncing'));
    try {
      const r = await syncProfile();
      setStatus(r.changed.length ? t('clSynced', { n: r.changed.length }) : t('clSyncedNone'), 'ok');
    } catch (e) { setStatus(cloudErrorText(e), 'err'); }
    const keep = statusEl.textContent; const kind = statusEl.className.includes('err') ? 'err' : 'ok';
    await refresh();
    setStatus(keep, kind);
  }

  function baseFromField() {
    const f = root.querySelector('[data-cl="base"]');
    const raw = f ? f.value : state.base;
    return normalizeBase(raw);
  }

  async function saveBase(base) {
    const { settings = {} } = await chrome.storage.local.get('settings');
    const def = normalizeBase(cfg.backendUrl || '');
    await chrome.storage.local.set({ settings: { ...settings, cloudBaseUrl: base && base !== def ? base : '' } });
  }

  function onGoogle() {
    const base = baseFromField();
    if (!base) { setStatus(t('clErr_bad_backend'), 'err'); return; }
    // permission prompt must be the first thing in the click
    const perm = requestCloudPermissions(base, { identity: true });
    (async () => {
      let ok = false;
      try { ok = await perm; } catch (e) { setStatus(cloudErrorText(e), 'err'); return; }
      if (!ok) { setStatus(t('clErr_denied'), 'err'); return; }
      await saveBase(base);
      setStatus(t('clConnecting'));
      try { await connectWithGoogle(base); await afterConnect(); }
      catch (e) { setStatus(cloudErrorText(e), 'err'); }
    })();
  }

  function onCode() {
    const base = baseFromField();
    const code = (root.querySelector('[data-cl="code"]') || {}).value || '';
    if (!base) { setStatus(t('clErr_bad_backend'), 'err'); return; }
    const perm = requestCloudPermissions(base, { identity: false });
    (async () => {
      let ok = false;
      try { ok = await perm; } catch (e) { setStatus(cloudErrorText(e), 'err'); return; }
      if (!ok) { setStatus(t('clErr_denied'), 'err'); return; }
      await saveBase(base);
      setStatus(t('clConnecting'));
      try { await connectWithCode(base, code); await afterConnect(); }
      catch (e) { setStatus(cloudErrorText(e), 'err'); }
    })();
  }

  async function onSync() {
    setStatus(t('clSyncing'));
    try { const r = await syncProfile(); setStatus(r.changed.length ? t('clSynced', { n: r.changed.length }) : t('clSyncedNone'), 'ok'); const keep = statusEl.textContent; await refresh(); setStatus(keep, 'ok'); }
    catch (e) { setStatus(cloudErrorText(e), 'err'); await refresh(); }
  }

  async function onDisconnect() {
    await disconnect();
    await refresh();
    setStatus(t('clDisconnected'), 'ok');
  }

  function render() {
    const c = state.cloud;
    const connected = !!(c.token && c.baseUrl);
    const who = (c.candidate && (c.candidate.email || c.candidate.display_name)) || '';
    const showServer = !opts.compact || !normalizeBase(cfg.backendUrl || '');
    const dash = normalizeBase(cfg.dashboardUrl || '') || c.baseUrl || state.base;
    const head = h('div', { class: 'cloud-head' },
      h('span', { class: 'cloud-ic' }, svg(ICON_CLOUD, 20)),
      h('div', { class: 'cloud-titles' }, h('strong', { text: t('clTitle') }), h('span', { class: 'muted small', text: t('clOptional') })),
      h('span', { class: `badge${connected ? '' : ' off'}`, id: id('Badge'), text: connected ? t('clConnected') : t('clNotConnected') }));
    const kids = [head];
    if (connected) {
      kids.push(
        h('p', { class: 'small', id: id('Who') }, t('clSignedInAs', { who: `\u2068${who || '—'}\u2069` })),
        h('p', { class: 'muted small', text: c.lastSync ? t('clLastSync', { t: new Date(c.lastSync).toLocaleString(document.documentElement.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) }) : t('clHowItWorks') }),
        h('div', { class: 'row wrap' },
          h('button', { type: 'button', class: 'primary small', id: id('Sync'), onclick: onSync, text: t('clSyncNow') }),
          dash ? h('a', { class: 'button ghost small', href: dash, target: '_blank', rel: 'noopener', text: t('clOpenDashboard') }) : null,
          h('button', { type: 'button', class: 'ghost small danger', id: id('Disconnect'), onclick: onDisconnect, text: t('clDisconnect') })),
      );
    } else {
      kids.push(h('p', { class: 'muted small', text: t('clPitch') }));
      if (showServer) {
        kids.push(h('label', { class: 'field' }, h('span', { text: t('clServer') }),
          h('input', { 'data-cl': 'base', id: id('Base'), type: 'url', dir: 'ltr', inputmode: 'url', placeholder: 'https://wazifati.example.com', value: state.base || '' })));
      }
      kids.push(h('button', { type: 'button', class: 'google-btn', id: id('Google'), onclick: onGoogle }, GOOGLE_G(), h('span', { text: t('clGoogle') })));
      kids.push(h('details', { class: 'pair' }, h('summary', { text: t('clPairTitle') }),
        h('p', { class: 'muted small', text: t('clPairHint') }),
        h('div', { class: 'row' },
          h('input', { 'data-cl': 'code', id: id('Code'), dir: 'ltr', maxlength: '7', autocomplete: 'one-time-code', placeholder: '7K3M9Q', class: 'code' }),
          h('button', { type: 'button', class: 'ghost', id: id('CodeBtn'), onclick: onCode, text: t('clPairBtn') }))));
    }
    kids.push(statusEl);
    root.replaceChildren(...kids);
    root.classList.add('cloud-card');
    root.classList.toggle('on', connected);
  }

  render();
  return { refresh, setStatus };
}
