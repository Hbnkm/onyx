const PREFIX = '/service/';
const encode = url => PREFIX + encodeURIComponent(url);
const decode = path => { try { return decodeURIComponent(path.slice(PREFIX.length)); } catch { return ''; } };
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
function absolute(value, base) {
  if (!value || /^(#|data:|blob:|javascript:|mailto:|tel:)/i.test(value)) return value;
  try { const u = new URL(value, base); return /^https?:$/.test(u.protocol) ? encode(u.href) : value; } catch { return value; }
}
function css(text, base) {
  return text.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi, (_, q, url) => `url(${q}${absolute(url.trim(), base)}${q})`).replace(/(@import\s+)(['"])([^'"]+)\2/gi, (_, prefix, q, url) => `${prefix}${q}${absolute(url, base)}${q}`);
}
function html(text, base) {
  // This deliberately avoids rewriting script source text, where regex rewriting
  // can corrupt JavaScript. Runtime hooks cover common dynamic requests.
  text = text.replace(/\b(href|src|action|poster|data-src)\s*=\s*(["'])(.*?)\2/gi, (_, attr, q, value) => `${attr}=${q}${absolute(value, base)}${q}`)
    .replace(/\bsrcset\s*=\s*(["'])(.*?)\1/gi, (_, q, value) => `srcset=${q}${value.split(',').map(part => { const [url, ...rest] = part.trim().split(/\s+/); return [absolute(url, base), ...rest].join(' '); }).join(', ')}${q}`)
    .replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_, attrs, value) => `<style${attrs}>${css(value, base)}</style>`)
    .replace(/\s+integrity\s*=\s*(["']).*?\1/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi, '');
  const injection = `<script>window.__ONYX_TARGET__=${JSON.stringify(base).replace(/</g, '\\u003c')}<\/script><script src="/runtime.js"><\/script>`;
  return /<head[^>]*>/i.test(text) ? text.replace(/<head[^>]*>/i, match => match + injection) : injection + text;
}
async function proxy(request, target) {
  for (let i = 0; i < 8; i++) {
    const response = await fetch('/api/proxy?url=' + encodeURIComponent(target), { method: request.method, headers: request.headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.clone().arrayBuffer(), redirect: 'manual' });
    const location = response.headers.get('x-onyx-location');
    if (location && response.status >= 300 && response.status < 400) {
      // Let browser navigations update their address; resource redirects are followed here.
      if (request.mode === 'navigate') return Response.redirect(new URL(encode(location), self.location.origin), 302);
      target = location; continue;
    }
    const type = response.headers.get('content-type') || '';
    const headers = new Headers(response.headers);
    if (type.includes('text/html')) { headers.set('content-type', 'text/html; charset=utf-8'); return new Response(html(await response.text(), target), { status: response.status, headers }); }
    if (type.includes('text/css')) { headers.set('content-type', 'text/css; charset=utf-8'); return new Response(css(await response.text(), target), { status: response.status, headers }); }
    return response;
  }
  return new Response('Too many redirects', { status: 508 });
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return;
  const target = decode(url.pathname) + url.search + url.hash;
  if (!/^https?:\/\//i.test(target)) return;
  event.respondWith(proxy(event.request, target).catch(() => new Response('Onyx could not load this page.', { status: 502 })));
});
