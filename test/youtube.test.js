import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as tldts from 'tldts';
import { prepareHeaders } from '../public/baremux/headers.mjs';
import Transport from '../public/baremux/onyx-transport.mjs';
import bare from '../api/bare.js';

test('YouTube headers have upstream origin and referer, without changing other origins', () => {
  const headers = prepareHeaders('https://www.youtube.com/youtubei/v1/browse', { Origin: 'https://onyx.test', Referer: 'https://onyx.test/service/path', 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'empty', 'Content-Type': 'application/json' });
  assert.equal(headers.origin, 'https://www.youtube.com'); assert.equal(headers.referer, 'https://www.youtube.com/'); assert.equal(headers['content-type'], 'application/json');
  assert.equal(headers['sec-fetch-site'], undefined); assert.equal(headers['sec-fetch-dest'], undefined);
  assert.equal(prepareHeaders('https://www.youtube.com/api', { Referer: 'https://www.youtube.com/watch?v=abc#fragment' }).referer, 'https://www.youtube.com/watch?v=abc');
  assert.equal(prepareHeaders('https://youtube.com.evil.test/', { Origin: 'https://elsewhere.test' }).origin, 'https://elsewhere.test');
});
test('proxied service worker registration rejects without touching the launcher container', async () => {
  const self = { tldts }; vm.runInNewContext(readFileSync(new URL('../src/uv.config.js', import.meta.url), 'utf8'), { self, Ultraviolet: { codec: { xor: { encode() {}, decode() {} } } }, URL, Date, Promise });
  let called = false;
  const native = { register() { called = true; } };
  const win = { navigator: { serviceWorker: native }, DOMException };
  self.__uv$config.disableNestedServiceWorkers(win);
  await assert.rejects(win.navigator.serviceWorker.register('/sw.js'), { name: 'NotSupportedError' });
  assert.equal(called, false); assert.equal((await win.navigator.serviceWorker.getRegistrations()).length, 0); assert.equal(typeof native.register, 'function');
});
test('transport preserves stream body bytes and Content-Type inside the Bare envelope', async () => {
  const original = globalThis.fetch;
  try {
    const expected = Uint8Array.of(0, 123, 255, 0, 34, 1);
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://onyx.test/api/bare'); assert.equal(init.method, 'POST');
      const headers = JSON.parse(init.headers['x-bare-headers']); assert.equal(headers['content-type'], 'application/octet-stream'); assert.equal(headers.origin, 'https://www.youtube.com');
      assert.ok(init.body instanceof ArrayBuffer); assert.deepEqual(new Uint8Array(init.body), expected);
      return new Response('ok', { headers: { 'x-bare-status': '200', 'x-bare-headers': '{}' } });
    };
    const transport = new Transport({ bare: 'https://onyx.test/api/bare', wisp: '' }); await transport.init();
    const body = new ReadableStream({ start(c) { c.enqueue(expected.subarray(0, 3)); c.enqueue(expected.subarray(3)); c.close(); } });
    const res = await transport.request(new URL('https://www.youtube.com/youtubei/v1/player'), 'POST', body, { 'Content-Type': 'application/octet-stream' });
    assert.equal(await new Response(res.body).text(), 'ok');
  } finally { globalThis.fetch = original; }
});
test('Edge forwards JSON POST body and first-party headers without fetch metadata', async () => {
  const original = globalThis.fetch;
  const json = '{"context":{"client":{"clientName":"WEB"}},"bytes":"é"}';
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://www.youtube.com/youtubei/v1/browse');
      assert.equal(init.method, 'POST'); assert.equal(init.headers.get('origin'), 'https://www.youtube.com'); assert.equal(init.headers.get('referer'), 'https://www.youtube.com/');
      assert.equal(init.headers.get('sec-fetch-site'), null); assert.equal(init.headers.get('content-type'), 'application/json');
      assert.equal(await new Response(init.body).text(), json);
      return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
    };
    const req = new Request('https://onyx.test/api/bare', { method: 'POST', body: json, headers: { 'x-bare-url': 'https://www.youtube.com/youtubei/v1/browse', 'x-bare-headers': JSON.stringify({ 'content-type': 'application/json', origin: 'https://onyx.test', 'sec-fetch-site': 'same-origin' }) } });
    const response = await bare(req); assert.equal(response.status, 200); assert.equal(await response.text(), '{"ok":true}');
  } finally { globalThis.fetch = original; }
});
