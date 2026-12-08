import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import vm from 'node:vm';
import '../public/baremux/request-core.js';

test('transport aborts stalled requests and honors caller aborts', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => new Promise((resolve, reject) => {
      if (options.signal.aborted) return reject(new Error('aborted'));
      options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    await assert.rejects(OnyxRequest.request('/api/bare', 'https://example.com', 'GET', null, {}, undefined, 15), /timed out/);
    const controller = new AbortController(); const request = OnyxRequest.request('/api/bare', 'https://example.com', 'GET', null, {}, controller.signal); controller.abort();
    await assert.rejects(request, /aborted/);
  } finally { globalThis.fetch = original; }
});
test('Wisp settings are persisted in IndexedDB and writes retain order', async () => {
  const context = { indexedDB: new IDBFactory(), Promise, Error }; context.globalThis = context;
  vm.runInNewContext(readFileSync(new URL('../public/settings-store.js', import.meta.url), 'utf8'), context);
  assert.equal(await context.OnyxSettingsStore.getWisp(), '');
  await Promise.all([context.OnyxSettingsStore.setWisp('wss://first/'), context.OnyxSettingsStore.setWisp('wss://second/')]);
  assert.equal(await context.OnyxSettingsStore.getWisp(), 'wss://second/');
});
test('rewritten public scripts are cached; authenticated and private assets are not', async () => {
  const events = {}, entries = new Map(); let requests = 0, cookies = '';
  const cache = {
    async match(req) { return entries.get(req.url)?.clone(); },
    async put(req, response) { entries.set(req.url, response); },
    async delete(req) { return entries.delete(req.url); },
    async keys() { return [...entries.keys()].map(url => ({ url })); },
  };
  const fakeUv = { route: () => true, bareClient: {}, async fetch(event) { requests++; return new Response('rewritten-' + requests, { headers: { 'cache-control': event.request.url.includes('private') ? 'private, no-store' : 'public, max-age=600' } }); } };
  function Ultraviolet() { this.meta = {}; this.sourceUrl = url => url; this.cookie = { async db() { return { close() {} }; }, async getCookies() { return []; }, serialize() { return cookies; } }; }
  const self = { addEventListener(name, fn) { events[name] = fn; }, clients: {}, skipWaiting() {} };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, importScripts() {}, UVServiceWorker: function () { return fakeUv; }, Ultraviolet, __uv$config: {}, Response, Headers, URL, Date, Promise, caches: { async open() { return cache; } } });
  async function fetch(url, headers = {}) { let result, background; events.fetch({ request: { url, method: 'GET', destination: 'script', headers: new Headers(headers) }, respondWith(p) { result = p; }, waitUntil(p) { background = p; } }); const response = await result; const text = await response.text(); await background; return text; }
  const url = 'https://www.youtube.com/static/a.js';
  assert.equal(await fetch(url), 'rewritten-1'); assert.equal(await fetch(url), 'rewritten-1'); assert.equal(requests, 1);
  cookies = 'sid=secret'; assert.equal(await fetch(url), 'rewritten-2'); cookies = '';
  assert.equal(await fetch('https://www.youtube.com/static/private.js'), 'rewritten-3'); assert.equal(await fetch('https://www.youtube.com/static/private.js'), 'rewritten-4');
  assert.equal(await fetch('https://www.youtube.com/static/auth.js', { authorization: 'Bearer secret' }), 'rewritten-5'); assert.equal(entries.size, 1);
});
