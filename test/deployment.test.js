import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';

test('build ships required browser bundles and valid WASM', () => {
  for (const file of ['uv/uv.bundle.js', 'uv/uv.handler.js', 'uv/uv.client.js', 'uv/uv.config.js', 'uv/uv.sw.js', 'baremux/index.js', 'baremux/worker.js', 'baremux/onyx-transport.mjs', 'epoxy/index.mjs', 'epoxy/epoxy.wasm']) assert.ok(statSync(new URL('../public/' + file, import.meta.url)).size > 0, file);
  assert.equal(WebAssembly.validate(readFileSync(new URL('../public/epoxy/epoxy.wasm', import.meta.url))), true);
});
test('deployment routes only proxied pages and uses no-cache for worker and config', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.deepEqual(config.rewrites, [{ source: '/service/:path*', destination: '/bootstrap.html' }]);
  for (const source of ['/sw.js', '/onyx.config.js']) {
    const headers = config.headers.find(item => item.source === source).headers;
    assert.ok(headers.some(header => header.key === 'Cache-Control' && header.value === 'no-cache'));
    assert.ok(headers.some(header => header.key === 'Service-Worker-Allowed' && header.value === '/'));
  }
  assert.ok(config.headers.find(item => item.source === '/epoxy/epoxy.wasm').headers.some(header => header.key === 'Content-Type' && header.value === 'application/wasm'));
});
