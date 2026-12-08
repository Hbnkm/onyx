// Changing this version forces a service-worker update, including imported UV assets.
const ONYX_WORKER_VERSION = '2026-12-08-youtube-1';
importScripts(...['/uv/uv.bundle.js', '/uv/uv.config.js', '/uv/uv.sw.js'].map(url => `${url}?v=${ONYX_WORKER_VERSION}`));
const uv = new UVServiceWorker();
let transportReady = false;
// Bare-Mux broadcasts this when its SharedWorker restarts. Require a fresh
// port handshake rather than leaving UV waiting on a stale worker.
uv.bareClient.worker.channel.onmessage = event => { if (event.data?.type === 'refreshPort') transportReady = false; };
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (event.data?.type !== 'onyx-connect' || event.ports.length < 2) return;
  uv.bareClient.worker.port = event.ports[0];
  transportReady = true;
  event.ports[1].postMessage({ ok: true });
  event.ports[1].close();
});
self.addEventListener('fetch', event => {
  if (!uv.route(event)) return;
  if (!transportReady) {
    // A fresh tab, a direct link, or a restarted SW needs a document to set up
    // Bare-Mux before the proxied navigation. Do not serve an empty fallback.
    event.respondWith(event.request.mode === 'navigate'
      ? fetch('/bootstrap.html', { cache: 'no-store' })
      : new Response('Onyx proxy is starting. Reload the page.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
    return;
  }
  event.respondWith(uv.fetch(event));
});
