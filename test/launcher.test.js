import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import Transport from '../public/baremux/onyx-transport.mjs';

test('HTTP requests work without Wisp, even with a configured unreachable Wisp', async () => {
  const original = globalThis.fetch;
  try {
    let count = 0; globalThis.fetch = async () => { count++; return new Response('<h1>Loaded</h1>', { headers: { 'x-bare-status': '200', 'x-bare-headers': '{"content-type":"text/html"}' } }); };
    for (const wisp of ['', 'wss://unreachable.invalid/']) {
      const transport = new Transport({ bare: 'https://onyx.test/api/bare', wisp });
      await transport.init();
      const response = await transport.request(new URL('https://example.com/'), 'GET', null, {}, undefined);
      assert.equal(response.status, 200); assert.equal(await new Response(response.body).text(), '<h1>Loaded</h1>');
    }
    assert.equal(count, 2);
  } finally { globalThis.fetch = original; }
});
test('service worker intercepts navigations without a page MessagePort', async () => {
  const listeners = {}, fakeUv = { bareClient: {}, route: () => true, fetch: async () => new Response('proxied') };
  const self = { addEventListener(name, fn) { listeners[name] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, importScripts() {}, UVServiceWorker: function () { return fakeUv; }, Response, fetch: async path => new Response('bootstrap:' + path) });
  let result;
  listeners.fetch({ request: { mode: 'navigate', method: 'GET', destination: '', headers: new Headers() }, respondWith(promise) { result = promise; }, waitUntil() {} });
  assert.equal(await (await result).text(), 'proxied');
});
