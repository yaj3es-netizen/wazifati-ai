// Wazifati AI – language toggle for static pages (onboarding, help, privacy). No inline scripts (CSP).
(async () => {
  let lang = /^ar\b/i.test(navigator.language) ? 'ar' : 'en';
  try {
    const { settings } = await chrome.storage.local.get('settings');
    if (settings && settings.lang) lang = settings.lang;
    const th = settings && settings.theme;
    if (th === 'dark' || ((!th || th === 'system') && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.theme = 'dark';
  } catch (_) { /* opened outside the extension */ }
  const apply = () => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-lang]').forEach((el) => { el.hidden = el.dataset.lang !== lang; });
    const b = document.getElementById('langBtn');
    if (b) b.textContent = lang === 'ar' ? 'English' : 'العربية';
  };
  apply();
  document.getElementById('langBtn')?.addEventListener('click', async () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    apply();
    try { const { settings = {} } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, lang } }); } catch (_) { /* ignore */ }
  });
  let winId = null;
  try { winId = (await chrome.windows.getCurrent()).id; } catch (_) { /* not in extension */ }
  document.querySelectorAll('.openPanel').forEach((btn) => btn.addEventListener('click', () => {
    // sidePanel.open must be called synchronously inside the click (user gesture).
    try {
      chrome.sidePanel.open({ windowId: winId }).catch(() => { location.href = 'sidepanel.html'; });
    } catch (_) { location.href = 'sidepanel.html'; }
  }));
})();
