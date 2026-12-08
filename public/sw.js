const ONYX_WORKER_VERSION = '2026-12-08-self-http-2';
importScripts('/settings-store.js', '/baremux/request-core.js', '/worker-http.js', ...['/uv/uv.bundle.js', '/uv/uv.config.js', '/uv/uv.sw.js'].map(url => `${url}?v=${ONYX_WORKER_VERSION}`));
const uv = new UVServiceWorker();
const CACHE_NAME = 'onyx-rewritten-v2';
const MAX_CACHE_ITEMS = 64;
const MAX_CACHE_AGE = 3600 * 1000;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  // HTTP works even if IndexedDB is blocked; config is only needed for Wisp.
  await Promise.race([uv.bareClient.initialize(), new Promise(resolve => setTimeout(resolve, 2000))]);
  try { for (const key of await caches.keys()) if (key.startsWith('onyx-rewritten-') && key !== CACHE_NAME) await caches.delete(key); } catch { /* Cache Storage may be disabled. */ }
  await self.clients.claim();
})()));
self.addEventListener('message', event => {
  if (event.data?.type === 'onyx-settings-updated' && typeof event.data.wisp === 'string') uv.bareClient.wisp = event.data.wisp;
});
async function cacheCandidate(request) {
  if (request.method !== 'GET' || !['script', 'style'].includes(request.destination) || request.headers.has('authorization')) return false;
  try {
    const instance = new Ultraviolet(__uv$config);
    const url = new URL(instance.sourceUrl(request.url));
    const host = url.hostname.toLowerCase();
    if (!(host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'ytimg.com' || host.endsWith('.ytimg.com'))) return false;
    // Never cache a response for a URL with matching virtual cookies.
    instance.meta.url = url;
    const db = await instance.cookie.db();
    const cookies = await instance.cookie.getCookies(db);
    if (typeof db.close === 'function') db.close();
    return !instance.cookie.serialize(cookies, instance.meta, false);
  } catch { return false; }
}
async function serve(event) {
  const cacheable = await cacheCandidate(event.request);
  let cache;
  if (cacheable) {
    try {
      cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(event.request);
      if (cached) {
        const expires = Number(cached.headers.get('x-onyx-cache-expires'));
        if (expires && Date.now() < expires) return { response: cached };
        await cache.delete(event.request);
      }
    } catch { cache = undefined; }
  }
  const response = await uv.fetch(event);
  const control = response.headers.get('cache-control') || '';
  const vary = response.headers.get('vary') || '';
  const maxAge = /(?:^|,)\s*max-age\s*=\s*(\d+)/i.exec(control);
  if (cache && response.status === 200 && /(?:^|,)\s*public\b/i.test(control) && /(?:^|,)\s*max-age\s*=\s*[1-9]\d*/i.test(control) && !/\b(?:private|no-store|no-cache)\b/i.test(control) && !/(?:\*|cookie|authorization)/i.test(vary) && await cacheCandidate(event.request)) {
    const headers = new Headers(response.headers); headers.set('x-onyx-cache-expires', String(Date.now() + Math.min(Number(maxAge[1]) * 1000, MAX_CACHE_AGE)));
    const copy = new Response(response.clone().body, { status: response.status, statusText: response.statusText, headers });
    const cacheWrite = (async () => { await cache.put(event.request, copy); const keys = await cache.keys(); for (const key of keys.slice(0, Math.max(0, keys.length - MAX_CACHE_ITEMS))) await cache.delete(key); })().catch(() => {});
    return { response, cacheWrite };
  }
  return { response };
}
self.addEventListener('fetch', event => {
  if (!uv.route(event)) return;
  const result = serve(event);
  event.respondWith(result.then(value => value.response));
  event.waitUntil(result.then(value => value.cacheWrite).catch(() => {}));
});
