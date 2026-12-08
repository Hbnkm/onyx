import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import handler from '../api/bare.js';

test('Bare HTTP envelope returns upstream status, headers and body without following redirects', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, 'https://example.com/path');
      assert.equal(init.redirect, 'manual');
      assert.equal(init.headers.get('x-test'), 'yes');
      const headers = new Headers({ 'content-type': 'text/plain' }); headers.append('set-cookie', 'a=b; Path=/; HttpOnly'); headers.append('set-cookie', 'c=d; Expires=Wed, 21 Oct 2037 07:28:00 GMT; Path=/'); return new Response('hello', { status: 201, headers });
    };
    const request = new Request('https://onyx.test/api/bare', { headers: { 'x-bare-url': 'https://example.com/path', 'x-bare-headers': JSON.stringify({ 'x-test': 'yes' }) } });
    const response = await handler(request);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-bare-status'), '201');
    const returned = JSON.parse(response.headers.get('x-bare-headers')); assert.equal(returned['content-type'], 'text/plain'); assert.deepEqual(returned['set-cookie'], ['a=b; Path=/; HttpOnly', 'c=d; Expires=Wed, 21 Oct 2037 07:28:00 GMT; Path=/']);
    assert.equal(await response.text(), 'hello');
  } finally { globalThis.fetch = original; }
});
test('Bare rejects private destinations and malformed headers', async () => {
  assert.equal((await handler(new Request('https://onyx.test/api/bare', { headers: { 'x-bare-url': 'http://127.0.0.1/' } }))).status, 400);
  assert.equal((await handler(new Request('https://onyx.test/api/bare', { headers: { 'x-bare-url': 'https://example.com/', 'x-bare-headers': '[]' } }))).status, 400);
  assert.equal((await handler(new Request('https://onyx.test/api/bare', { method: 'OPTIONS' }))).status, 204);
});
test('binary range responses stream unchanged with Bare metadata', async () => {
  const original = globalThis.fetch;
  const bytes = Uint8Array.from([0, 255, 128, 17, 99]);
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(init.headers.get('range'), 'bytes=10-14');
      return new Response(new ReadableStream({ start(controller) { controller.enqueue(bytes.subarray(0, 2)); controller.enqueue(bytes.subarray(2)); controller.close(); } }), { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 10-14/100', 'accept-ranges': 'bytes' } });
    };
    const request = new Request('https://onyx.test/api/bare', { headers: { 'x-bare-url': 'https://example.com/movie', 'x-bare-headers': '{}', 'range': 'bytes=10-14' } });
    const res = await handler(request);
    assert.equal(res.headers.get('x-bare-status'), '206');
    const meta = JSON.parse(res.headers.get('x-bare-headers'));
    assert.equal(meta['content-range'], 'bytes 10-14/100');
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes);
  } finally { globalThis.fetch = original; }
});
test('204 and 304 have no body and retain upstream status metadata', async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [204, 304]) {
      globalThis.fetch = async () => new Response(null, { status });
      const res = await handler(new Request('https://onyx.test/api/bare', { headers: { 'x-bare-url': 'https://example.com/' } }));
      assert.equal(res.status, 200); assert.equal(res.headers.get('x-bare-status'), String(status)); assert.equal(await res.text(), '');
    }
  } finally { globalThis.fetch = original; }
});
