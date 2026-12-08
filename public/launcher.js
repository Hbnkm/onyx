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
    await withTimeout(OnyxTransportManager.ready(), 'Bare-Mux did not become ready.');
    // Give the SW its own port on the same named SharedWorker. A navigation in
    // a fresh tab otherwise has no loaded document able to answer getPort.
    const worker = new SharedWorker('/baremux/worker.js', 'bare-mux-worker');
    const channel = new MessageChannel();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Proxy worker did not confirm its connection.')); }, 10000);
      channel.port1.onmessage = event => { clearTimeout(timer); channel.port1.close(); event.data?.ok ? resolve() : reject(new Error('Proxy worker could not initialize.')); };
      try { navigator.serviceWorker.controller.postMessage({ type: 'onyx-connect' }, [worker.port, channel.port2]); }
      catch (error) { clearTimeout(timer); channel.port1.close(); reject(error); }
    });
  }
  window.OnyxLauncher = { control, connectWorker };
})();
