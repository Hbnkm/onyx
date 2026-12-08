import { validTarget } from './proxy.js';
import setCookieParser from 'set-cookie-parser';
import { prepareHeaders } from '../public/baremux/headers.mjs';
export const config = { runtime: 'edge' };
const prohibited = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'accept-encoding']);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'x-bare-status,x-bare-status-text,x-bare-headers' };
function error(message, status = 400) { return new Response(message, { status, headers: cors }); }
export default async function handler(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const target = request.headers.get('x-bare-url');
  if (!target || !validTarget(target)) return error('Invalid or blocked target URL');
  let raw;
  try { raw = JSON.parse(request.headers.get('x-bare-headers') || '{}'); if (!raw || Array.isArray(raw) || typeof raw !== 'object') throw 0; } catch { return error('Invalid X-Bare-Headers'); }
  const headers = new Headers();
  try {
    for (const [key, value] of Object.entries(prepareHeaders(target, raw))) {
      if (prohibited.has(key.toLowerCase()) || key.toLowerCase().startsWith('sec-')) continue;
      for (const item of Array.isArray(value) ? value : [value]) headers.append(key, String(item));
    }
    // Some callers send Range outside the Bare metadata; prefer explicit upstream metadata.
    for (const name of ['range', 'if-range']) if (!headers.has(name) && request.headers.has(name)) headers.set(name, request.headers.get(name));
  } catch { return error('Invalid upstream headers'); }
  try {
    const upstream = await fetch(target, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, duplex: 'half', redirect: 'manual' });
    const responseHeaders = {};
    for (const [key, value] of upstream.headers) if (!['content-length', 'content-encoding', 'transfer-encoding', 'set-cookie'].includes(key.toLowerCase())) responseHeaders[key] = value;
    // Edge runtimes differ in whether they expose individual Set-Cookie values.
    const cookies = typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : setCookieParser.splitCookiesString(upstream.headers.get('set-cookie'));
    if (cookies.length) responseHeaders['set-cookie'] = cookies;
    const body = request.method === 'HEAD' || [204, 205, 304].includes(upstream.status) ? null : upstream.body;
    return new Response(body, { status: 200, headers: { ...cors, 'cache-control': 'no-store', 'x-bare-status': String(upstream.status), 'x-bare-status-text': upstream.statusText || '', 'x-bare-headers': JSON.stringify(responseHeaders) } });
  } catch { return error('Unable to reach the upstream website', 502); }
}
