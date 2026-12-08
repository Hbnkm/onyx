(async () => {
  const status = document.getElementById('status');
  try {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('onyx-settings-v1')) || {}; } catch {}
    let wisp = typeof saved.wisp === 'string' ? saved.wisp : window.ONYX_CONFIG.wisp || '';
    try { if (wisp) { const parsed = new URL(wisp); if (!['ws:', 'wss:'].includes(parsed.protocol) || (location.protocol === 'https:' && parsed.protocol !== 'wss:') || parsed.username || parsed.password || parsed.hash) wisp = ''; } } catch { wisp = ''; }
    if (window.OnyxSettingsStore) OnyxSettingsStore.setWisp(wisp).catch(() => {});
    OnyxTransportManager.apply(wisp).catch(error => console.warn('WebSocket transport unavailable:', error));
    await OnyxLauncher.connectWorker();
    // Do not loop forever if a stale worker or broken deployment returns this
    // bootstrap page again after the handshake.
    const key = 'onyx-bootstrap-attempt';
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 10000) throw new Error('The proxy worker did not intercept the request. Try reloading or clearing browsing data.');
    sessionStorage.setItem(key, String(Date.now()));
    location.replace(location.href);
  } catch (error) { status.textContent = 'Could not start the proxy: ' + error.message; }
})();
