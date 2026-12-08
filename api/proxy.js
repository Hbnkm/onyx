export const config = { runtime: 'edge' };

// This is a best-effort hostname filter, not a substitute for network-level SSRF
// controls. A public deployment should additionally require authentication and
// enforce outbound IP policy at a network boundary.
export function validTarget(input) {
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.includes(':')) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const [a, b] = host.split('.').map(Number);
      if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
    }
    return true;
  } catch { return false; }
}
const blocked = new Set(['host', 'cookie', 'origin', 'referer', 'connection', 'content-length', 'accept-encoding', 'x-onyx-target']);
const stripped = new Set(['x-frame-options', 'content-security-policy', 'content-security-policy-report-only', 'cross-origin-resource-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'strict-transport-security', 'set-cookie', 'content-length', 'content-encoding', 'transfer-encoding']);
export default async function handler(request) {
  const target = new URL(request.url).searchParams.get('url');
  if (!target || !validTarget(target)) return new Response('Invalid or blocked target URL', { status: 400, headers: { 'Access-Control-Allow-Origin': '*' } });
  const headers = new Headers();
  for (const [key, value] of request.headers) if (!blocked.has(key.toLowerCase()) && !key.toLowerCase().startsWith('sec-') && !key.toLowerCase().startsWith('x-forwarded-')) headers.set(key, value);
  try {
    // Redirects must be handled by the client so every destination is validated.
    const response = await fetch(target, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, redirect: 'manual' });
    const output = new Headers();
    for (const [key, value] of response.headers) if (!stripped.has(key.toLowerCase()) && key.toLowerCase() !== 'location') output.append(key, value);
    const location = response.headers.get('location');
    if (location) output.set('x-onyx-location', new URL(location, target).href);
    output.set('Access-Control-Allow-Origin', '*');
    output.set('Access-Control-Expose-Headers', 'x-onyx-location, content-type');
    output.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers: output });
  } catch { return new Response('Unable to reach the upstream website.', { status: 502, headers: { 'Access-Control-Allow-Origin': '*' } }); }
}
