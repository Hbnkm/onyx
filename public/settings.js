(() => {
  const key = 'onyx-settings-v1';
  const engines = {
    duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
    google: ['Google', 'https://www.google.com/search?q='],
    brave: ['Brave Search', 'https://search.brave.com/search?q='],
    bing: ['Bing', 'https://www.bing.com/search?q='],
  };
  const presets = {
    onyx: ['Onyx — a quieter way to browse', '◈', '#bfaad1', '#17121b'],
    drive: ['My Drive - Google Drive', '▲', '#7ec596', '#fff'],
    docs: ['Google Docs', '▤', '#4285f4', '#fff'],
    canvas: ['Dashboard', '◉', '#e13a3e', '#fff'],
    wikipedia: ['Wikipedia', 'W', '#181818', '#fff'],
  };
  const defaultWisp = typeof window.ONYX_CONFIG?.wisp === 'string' ? window.ONYX_CONFIG.wisp : '';
  let stored = {}; try { stored = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const settings = { wisp: typeof stored.wisp === 'string' ? stored.wisp : defaultWisp, engine: engines[stored.engine] ? stored.engine : 'duckduckgo', disguise: presets[stored.disguise] ? stored.disguise : 'onyx' };
  const $ = id => document.getElementById(id);
  let probe, probeTimer, probeVersion = 0;
  function save() { try { localStorage.setItem(key, JSON.stringify(settings)); return true; } catch { $('wispError').textContent = 'Settings could not be saved. Check your browser storage permissions.'; return false; } }
  function updateTransport() { if (window.OnyxSettingsStore) window.OnyxSettingsStore.setWisp(settings.wisp).then(() => navigator.serviceWorker?.controller?.postMessage({ type: 'onyx-settings-updated', wisp: settings.wisp })).catch(error => console.warn('Could not sync Wisp settings:', error)); if (!window.OnyxTransportManager) return; window.OnyxTransportManager.apply(settings.wisp).catch(error => { console.error('Unable to configure transport:', error); $('wispError').textContent = 'Transport configuration failed: ' + error.message; }); }
  function validWisp(value) { if (!value) return true; try { const u = new URL(value); return (u.protocol === 'wss:' || (u.protocol === 'ws:' && location.protocol !== 'https:')) && !u.username && !u.password && !u.hash; } catch { return false; } }
  function setStatus(state, text) { const el = $('wispStatus'); el.dataset.state = state; el.lastElementChild.textContent = text; }
  function stopProbe() { probeVersion++; clearTimeout(probeTimer); if (probe) { probe.onopen = probe.onerror = probe.onclose = null; probe.close(); probe = null; } }
  function checkWisp() {
    stopProbe(); const value = $('wispInput').value.trim();
    if (!value) { setStatus('idle', 'Not configured'); return; }
    if (!validWisp(value)) { setStatus('offline', 'Invalid URL'); return; }
    const version = probeVersion;
    setStatus('checking', 'Checking connection…');
    try {
      probe = new WebSocket(value);
      probeTimer = setTimeout(() => { if (version !== probeVersion) return; setStatus('offline', 'Connection timed out'); stopProbe(); }, 5000);
      probe.onopen = () => { if (version !== probeVersion) return; setStatus('online', 'WebSocket reachable'); stopProbe(); };
      probe.onerror = () => { if (version !== probeVersion) return; setStatus('offline', 'Could not connect'); stopProbe(); };
      probe.onclose = () => { if (version !== probeVersion) return; setStatus('offline', 'Connection closed'); stopProbe(); };
    } catch { setStatus('offline', 'Could not connect'); }
  }
  function applyDisguise() {
    const [title, glyph, color, bg] = presets[settings.disguise];
    document.title = title;
    let icon = document.querySelector('link[rel="icon"]'); if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${bg}"/><text x="32" y="46" text-anchor="middle" font-size="44" font-family="Arial,serif" fill="${color}">${glyph}</text></svg>`;
    icon.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    document.querySelectorAll('[data-disguise]').forEach(button => { const selected = button.dataset.disguise === settings.disguise; button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected)); });
  }
  function openSettings() { $('wispInput').value = settings.wisp; $('searchEngine').value = settings.engine; $('wispError').textContent = ''; if (!$('settingsDialog').open) $('settingsDialog').showModal(); checkWisp(); }
  async function clearData() {
    if (!confirm('Clear Onyx proxy cookies, cached data and service worker? Your settings will be kept.')) return;
    $('clearData').disabled = true; $('clearStatus').textContent = 'Clearing browsing data…';
    try {
      // Open without a version: only clear UV's cookie store, never unrelated databases.
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('__op');
        request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains('cookies')) { const store = db.createObjectStore('cookies', { keyPath: 'id' }); store.createIndex('path', 'path'); } };
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Close other Onyx tabs and try again.'));
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('cookies')) { db.close(); resolve(); return; }
          const tx = db.transaction('cookies', 'readwrite'); tx.objectStore('cookies').clear();
          tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); }; tx.onabort = () => { db.close(); reject(tx.error || new Error('Cookie clearing was aborted.')); };
        };
      });
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) { const worker = registration.active || registration.waiting || registration.installing; if (worker && new URL(worker.scriptURL).origin === location.origin && new URL(worker.scriptURL).pathname === '/sw.js') await registration.unregister(); }
      }
      if ('caches' in window) for (const name of await caches.keys()) if (/^(onyx|uv)[-_:]/i.test(name)) await caches.delete(name);
      sessionStorage.removeItem('onyx-tabs'); sessionStorage.removeItem('onyx-active');
      // The current page remains controlled until navigation; reload releases it.
      sessionStorage.setItem('onyx-cleared', '1'); location.reload();
    } catch (error) { $('clearStatus').textContent = 'Could not clear data: ' + error.message; $('clearData').disabled = false; }
  }
  function launchBlank() {
    const popup = window.open('about:blank', '_blank');
    if (!popup) { alert('Popup blocked. Allow popups for Onyx and try again.'); return; }
    try {
      const doc = popup.document; doc.title = presets[settings.disguise][0];
      const icon = doc.createElement('link'); icon.rel = 'icon'; icon.href = document.querySelector('link[rel="icon"]').href; doc.head.appendChild(icon);
      doc.body.style.cssText = 'margin:0;background:#0b0b0e';
      const frame = doc.createElement('iframe'); frame.title = 'Onyx'; frame.src = location.origin + '/'; frame.style.cssText = 'border:0;width:100%;height:100vh;display:block'; doc.body.appendChild(frame);
    } catch { popup.close(); alert('The browser prevented the about:blank launcher from opening.'); }
  }
  if (!validWisp(settings.wisp)) { settings.wisp = validWisp(defaultWisp) ? defaultWisp : ''; }
  window.OnyxSettings = { settings, engines, validWisp, search: value => engines[settings.engine][1] + encodeURIComponent(value) };
  $('settingsNav').onclick = $('settingsLanding').onclick = openSettings;
  $('closeSettings').onclick = $('doneSettings').onclick = () => $('settingsDialog').close();
  $('settingsDialog').addEventListener('close', stopProbe);
  $('settingsDialog').addEventListener('click', event => { if (event.target === $('settingsDialog')) $('settingsDialog').close(); });
  $('wispInput').addEventListener('input', () => { stopProbe(); const value = $('wispInput').value.trim(); if (!validWisp(value)) { $('wispError').textContent = 'Enter a valid wss:// URL (ws:// is allowed only on HTTP).'; setStatus('offline', 'Invalid URL'); return; } $('wispError').textContent = ''; settings.wisp = value; save(); updateTransport(); setStatus('idle', value ? 'Not checked' : 'Not configured'); });
  $('checkWisp').onclick = checkWisp;
  $('resetWisp').onclick = () => { settings.wisp = defaultWisp; $('wispInput').value = defaultWisp; $('wispError').textContent = ''; save(); updateTransport(); checkWisp(); };
  $('searchEngine').onchange = event => { settings.engine = event.target.value; save(); $('searchProvider').textContent = engines[settings.engine][0].toUpperCase(); };
  document.querySelectorAll('[data-disguise]').forEach(button => button.onclick = () => { settings.disguise = button.dataset.disguise; save(); applyDisguise(); });
  $('launchBlank').onclick = launchBlank; $('clearData').onclick = clearData;
  $('searchProvider').textContent = engines[settings.engine][0].toUpperCase(); applyDisguise(); updateTransport();
  window.addEventListener('storage', event => { if (event.key !== key || !event.newValue) return; try { const next = JSON.parse(event.newValue); if (typeof next.wisp === 'string' && validWisp(next.wisp) && next.wisp !== settings.wisp) { settings.wisp = next.wisp; $('wispInput').value = next.wisp; updateTransport(); setStatus('idle', next.wisp ? 'Not checked' : 'Not configured'); } } catch {} });
  if (sessionStorage.getItem('onyx-cleared')) { sessionStorage.removeItem('onyx-cleared'); $('clearStatus').textContent = 'Browsing data cleared.'; }
})();
