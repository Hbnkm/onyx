import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as tldts from 'tldts';

const self = { tldts };
vm.runInNewContext(readFileSync(new URL('../src/uv.config.js', import.meta.url), 'utf8'), { self, Ultraviolet: { codec: { xor: { encode() {}, decode() {} } } }, URL, Date, Promise });
const hooks = self.OnyxCookieHooks;
function makeDb() {
  const map = new Map();
  return { async put(_, item) { map.set(item.id, item); }, async delete(_, id) { map.delete(id); }, async getAll() { return [...map.values()]; } };
}
test('cookie jar applies domain, host-only, path, expiration and public suffix rules', async () => {
  const db = makeDb(), uv = { cookie: {}, meta: { url: new URL('https://login.example.com/account/login') } };
  hooks.construct(uv);
  await uv.cookie.setCookies(['host=1; HttpOnly; Secure; SameSite=Strict', 'shared=2; Domain=.example.com; Path=/account', 'bad=3; Domain=evil.com', 'suffix=4; Domain=com', 'expired=5; Max-Age=0'], db, uv.meta);
  let cookies = await uv.cookie.getCookies(db);
  assert.equal(cookies.length, 2);
  assert.equal(uv.cookie.serialize(cookies, uv.meta, true), 'host=1; shared=2');
  assert.equal(uv.cookie.serialize(cookies, { url: new URL('https://shop.example.com/account/x') }), 'shared=2');
  assert.equal(uv.cookie.serialize(cookies, { url: new URL('https://badexample.com/account/x') }), '');
  assert.equal(uv.cookie.serialize(cookies, { url: new URL('https://login.example.com/accounting') }), '');
  assert.equal(uv.cookie.serialize(cookies, { url: new URL('http://login.example.com/account') }), 'host=1; shared=2');
  await uv.cookie.setCookies('shared=; Domain=example.com; Path=/account; Max-Age=0', db, uv.meta);
  cookies = await uv.cookie.getCookies(db); assert.equal(cookies.length, 1);
});
test('cookie jar stores same-name cookies by path and ignores legacy entries', async () => {
  const db = makeDb(), uv = { cookie: {}, meta: { url: new URL('https://example.com/a/b') } };
  hooks.construct(uv);
  await uv.cookie.setCookies(['sid=root; Path=/', 'sid=child; Path=/a'], db, uv.meta);
  await db.put('cookies', { id: 'legacy', domain: '.com', path: '/', name: 'bad', value: 'x' });
  assert.equal(uv.cookie.serialize(await uv.cookie.getCookies(db), uv.meta), 'sid=child; sid=root');
});
test('generated config loads PSL and cookie hooks as a browser script', () => {
  const context = { console, URL, Date, Promise, Ultraviolet: { codec: { xor: { encode() {}, decode() {} } } } };
  context.self = context;
  vm.runInNewContext(readFileSync(new URL('../public/uv/uv.config.js', import.meta.url), 'utf8'), context);
  assert.equal(context.OnyxCookieHooks.parseCookie('x=1; Domain=com', new URL('https://example.com/')), null);
  assert.equal(context.OnyxCookieHooks.parseCookie('x=1; Domain=example.com', new URL('https://example.com/')).domain, 'example.com');
});
