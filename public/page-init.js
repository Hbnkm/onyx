// Runs before UV virtualizes storage on a proxied page. HTTP does not depend
// on this worker; it configures the optional WebSocket transport only.
(() => {
  try {
    if (!globalThis.SharedWorker || !globalThis.BareMux) return;
    let settings = {}; try { settings = JSON.parse(localStorage.getItem('onyx-settings-v1')) || {}; } catch {}
    let wisp = typeof settings.wisp === 'string' ? settings.wisp : (window.ONYX_CONFIG?.wisp || '');
    try { if (wisp) { const url = new URL(wisp); if (!['ws:', 'wss:'].includes(url.protocol) || (location.protocol === 'https:' && url.protocol !== 'wss:') || url.username || url.password || url.hash) wisp = ''; } } catch { wisp = ''; }
    const connection = new BareMux.BareMuxConnection('/baremux/worker.js');
    connection.setTransport('/baremux/onyx-transport.mjs', [{ bare: location.origin + '/api/bare', wisp }]).catch(error => console.warn('WebSocket transport unavailable:', error));
  } catch (error) { console.warn('WebSocket transport unavailable:', error); }
})();
