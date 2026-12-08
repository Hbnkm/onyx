// Shared startup path for the omnibox and direct /service/ navigations.
(() => {
  function withTimeout(promise, message) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(message)), 15000);
      Promise.resolve(promise).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
    });
  }
  async function control() {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are not supported in this browser.');
    // Remove legacy nested proxy workers which can intercept /service/ before
    // Onyx's root worker. Never unregister unrelated origin registrations.
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      const scope = new URL(registration.scope);
      if (scope.origin === location.origin && scope.pathname.startsWith('/service/')) await registration.unregister();
    }
    await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    await withTimeout(navigator.serviceWorker.ready, 'Service worker failed to activate.');
    if (!navigator.serviceWorker.controller) await new Promise((resolve, reject) => {
      const onChange = () => { if (navigator.serviceWorker.controller) { cleanup(); resolve(); } };
      const timer = setTimeout(() => { cleanup(); reject(new Error('Service worker did not take control. Reload and try again.')); }, 10000);
      function cleanup() { clearTimeout(timer); navigator.serviceWorker.removeEventListener('controllerchange', onChange); }
      navigator.serviceWorker.addEventListener('controllerchange', onChange);
      onChange(); // Avoid missing a controllerchange between the check and listener.
    });
  }
  async function connectWorker() {
    await control();
    // HTTP requests are self-contained in the SW. Bare-Mux is only needed for
    // page WebSockets, so a stalled or unavailable SharedWorker cannot block navigation.
    try { await Promise.race([OnyxTransportManager.ready(), new Promise((_, reject) => setTimeout(() => reject(new Error('WebSocket transport is still starting.')), 3000))]); }
    catch (error) { console.warn('Continuing with HTTP transport:', error); }
  }
  window.OnyxLauncher = { control, connectWorker };
})();
