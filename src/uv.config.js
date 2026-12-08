// Cookie virtualization shared by the UV service worker and injected client.
// The original Domain attribute is retained only as internal scope metadata;
// flags are not emitted as browser cookies.
(function (root) {
  const domainMatch = (host, domain) => host === domain || host.endsWith('.' + domain);
  function defaultPath(path) {
    if (!path || path[0] !== '/' || path.lastIndexOf('/') === 0) return '/';
    return path.slice(0, path.lastIndexOf('/'));
  }
  function pathMatch(path, cookiePath) {
    return path === cookiePath || (path.startsWith(cookiePath) && (cookiePath.endsWith('/') || path[cookiePath.length] === '/'));
  }
  function parseCookie(text, url) {
    const segments = text.split(';');
    const first = segments.shift();
    const equals = first.indexOf('=');
    if (equals <= 0) return null;
    const name = first.slice(0, equals).trim();
    const value = first.slice(equals + 1).trim();
    if (!name || /[\x00-\x20\x7f()<>@,;:\\"/\[\]?={}]/.test(name) || /[\x00-\x1f\x7f;]/.test(value)) return null;
    const host = url.hostname.toLowerCase();
    let domain = host, hostOnly = true, path = defaultPath(url.pathname), expires = null, maxAge;
    for (const segment of segments) {
      const split = segment.indexOf('=');
      const key = (split < 0 ? segment : segment.slice(0, split)).trim().toLowerCase();
      const val = split < 0 ? '' : segment.slice(split + 1).trim();
      if (key === 'domain') {
        const candidate = val.toLowerCase().replace(/^\./, '');
        if (!candidate || candidate.endsWith('.') || !domainMatch(host, candidate)) return null;
        // Reject public suffixes (including private suffixes such as github.io).
        const parsed = root.tldts.parse(candidate, { allowPrivateDomains: true });
        if (!parsed.domain || parsed.publicSuffix === candidate || parsed.isIp) return null;
        domain = candidate; hostOnly = false;
      } else if (key === 'path' && val.startsWith('/')) path = val;
      else if (key === 'expires') { const time = Date.parse(val); if (Number.isFinite(time)) expires = time; }
      else if (key === 'max-age' && /^-?\d+$/.test(val)) maxAge = Number(val);
      // Secure, HttpOnly and SameSite are deliberately not retained.
    }
    if (maxAge !== undefined) expires = maxAge <= 0 ? 0 : Math.min(Date.now() + maxAge * 1000, 8640000000000000);
    return { id: `${domain}@${path}@${name}`, name, value, domain, hostOnly, path, expires, onyxVersion: 1 };
  }
  function validateCookie(cookie, meta) {
    if (!cookie || cookie.onyxVersion !== 1 || !meta?.url) return false;
    const host = meta.url.hostname.toLowerCase();
    return (cookie.hostOnly ? host === cookie.domain : domainMatch(host, cookie.domain)) && pathMatch(meta.url.pathname || '/', cookie.path) && (cookie.expires === null || cookie.expires > Date.now());
  }
  function construct(uv, context) {
    if (context === 'service') {
      // A direct /service/ navigation may not have visited the launcher. Set up
      // the page's WebSocket worker before UV's handler creates its BareClient.
      const originalInject = uv.createHtmlInject;
      uv.createHtmlInject = function (...args) {
        const elements = originalInject.apply(this, args);
        const handlerIndex = elements.findIndex(element => element.attrs?.some(attr => attr.name === 'src' && attr.value === uv.handlerScript));
        if (handlerIndex >= 0) elements.splice(handlerIndex, 0, ...['/baremux/index.js', '/onyx.config.js', '/page-init.js'].map(src => ({ tagName: 'script', nodeName: 'script', childNodes: [], attrs: [{ name: 'src', value: src, skip: true }, { name: '__uv-script', value: '1', skip: true }] })));
        return elements;
      };
    }
    const jar = uv.cookie;
    jar.validateCookie = validateCookie;
    jar.setCookies = (data, db, meta) => {
      const values = Array.isArray(data) ? data : [data];
      // Queue writes immediately: UV's window handler does not await setCookies.
      const writes = [];
      for (const value of values) {
        if (typeof value !== 'string') continue;
        const cookie = parseCookie(value, meta.url);
        if (!cookie) continue;
        writes.push(cookie.expires !== null && cookie.expires <= Date.now() ? db.delete('cookies', cookie.id) : db.put('cookies', cookie));
      }
      return Promise.all(writes);
    };
    jar.getCookies = async db => {
      const cookies = await db.getAll('cookies');
      const valid = [];
      for (const cookie of cookies) {
        // Ignore legacy UV entries whose scope cannot be trusted.
        if (cookie.onyxVersion !== 1 || (cookie.expires !== null && cookie.expires <= Date.now())) { await db.delete('cookies', cookie.id); continue; }
        valid.push(cookie);
      }
      return valid;
    };
    jar.serialize = (cookies, meta) => cookies.filter(cookie => validateCookie(cookie, meta)).sort((a, b) => b.path.length - a.path.length).map(cookie => `${cookie.name}=${cookie.value}`).join('; ');
    // UV uses this parser for its synchronous document.cookie fast path.
    jar.setCookie = input => { const cookie = parseCookie(input, uv.meta.url); return cookie ? [cookie] : [{ name: '', value: '', domain: '', path: '/', onyxVersion: 0 }]; };
  }
  // UV executes this inside proxied windows only, after its own Bare-Mux
  // listener has captured the real container. Never alter Onyx's launcher.
  function disableNestedServiceWorkers(win) {
    if (!win.navigator || !('serviceWorker' in win.navigator)) return;
    const noop = () => {};
    const inertRegistration = { active: null, waiting: null, installing: null, scope: '', unregister: async () => false, update: async () => {}, addEventListener: noop, removeEventListener: noop };
    const blocked = {
      controller: null, ready: Promise.resolve(inertRegistration),
      register: () => Promise.reject(new win.DOMException('Service worker registration is disabled inside proxied pages.', 'NotSupportedError')),
      getRegistration: () => Promise.resolve(undefined),
      getRegistrations: () => Promise.resolve([]),
      addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
      onmessage: null, onmessageerror: null, oncontrollerchange: null,
    };
    Object.defineProperty(win.navigator, 'serviceWorker', { configurable: true, value: blocked });
  }
  root.OnyxCookieHooks = { construct, parseCookie, validateCookie };
  root.__uv$config = {
    prefix: '/service/', encodeUrl: Ultraviolet.codec.xor.encode, decodeUrl: Ultraviolet.codec.xor.decode,
    handler: '/uv/uv.handler.js', client: '/uv/uv.client.js', bundle: '/uv/uv.bundle.js',
    config: '/uv/uv.config.js', sw: '/uv/uv.sw.js', construct, disableNestedServiceWorkers,
  };
})(self);
