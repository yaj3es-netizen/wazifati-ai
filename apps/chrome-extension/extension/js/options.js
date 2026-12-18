// Wazifati AI – Options: language, theme and the optional Wazifati cloud connection (server address, Google sign-in,
// pairing code, profile sync, disconnect). Everything else lives in the side panel.
import { t, setLang, getLang, applyI18n, detectLang } from './i18n.js';
import { save, getSettings } from './storage.js';
import { mountCloudCard } from './cloud-ui.js';

const $ = (s) => document.querySelector(s);
let settings = {};

function applyTheme() {
  const th = settings.theme;
  const dark = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

async function render() {
  applyI18n(document, getLang());
  document.title = `${t('opTitle')} – ${t('appName')}`;
  $('#opLang').value = getLang();
  $('#opTheme').value = settings.theme || 'system';
  $('#opVersion').textContent = t('version', { v: chrome.runtime.getManifest().version });
  await mountCloudCard($('#opCloudCard'), { idPrefix: 'op' });
}

async function boot() {
  settings = await getSettings();
  setLang(settings.lang || detectLang(navigator.language));
  applyTheme();
  await render();
  $('#opLang').addEventListener('change', async (e) => { setLang(e.target.value); settings = { ...(await getSettings()), lang: e.target.value }; await save({ settings }); render(); });
  $('#opTheme').addEventListener('change', async (e) => { settings = { ...(await getSettings()), theme: e.target.value }; await save({ settings }); applyTheme(); });
  let windowId = null;
  try { windowId = (await chrome.windows.getCurrent()).id; } catch (_) { /* no window */ }
  // sidePanel.open must be called synchronously inside the click (user gesture)
  $('#opPanel').addEventListener('click', () => {
    const fallback = () => chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
    try { chrome.sidePanel.open({ windowId }).catch(fallback); } catch (_) { fallback(); }
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
}

boot().catch((e) => { console.error('[Wazifati] options failed', e); });
