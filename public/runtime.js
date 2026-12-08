(() => {
  const base = window.__ONYX_TARGET__;
  if (!base) return;
  const wrap = input => {
    if (typeof input !== 'string' && !(input instanceof URL)) return input;
    const value = String(input);
    if (/^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(value) || value.startsWith('/service/') || value.startsWith('/runtime.js')) return value;
    try { const url = new URL(value, base); return /^https?:$/.test(url.protocol) ? '/service/' + encodeURIComponent(url.href) : value; } catch { return value; }
  };
  const originalFetch = window.fetch;
  window.fetch = function(input, init) { return originalFetch.call(this, input instanceof Request ? new Request(wrap(input.url), input) : wrap(input), init); };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) { return open.call(this, method, wrap(url), ...rest); };
  const windowOpen = window.open;
  window.open = function(url, ...rest) { return windowOpen.call(this, wrap(url), ...rest); };
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(name, value) { return setAttribute.call(this, name, /^(src|href|action|poster)$/i.test(name) ? wrap(value) : value); };
  for (const [type, prop] of [[HTMLScriptElement, 'src'], [HTMLImageElement, 'src'], [HTMLLinkElement, 'href'], [HTMLAnchorElement, 'href'], [HTMLFormElement, 'action']]) {
    const descriptor = Object.getOwnPropertyDescriptor(type.prototype, prop);
    if (descriptor?.set && descriptor.configurable) Object.defineProperty(type.prototype, prop, { ...descriptor, set(value) { descriptor.set.call(this, wrap(value)); } });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.id = 'onyx-proxy-bar';
    bar.innerHTML = `<style>#onyx-proxy-bar{position:fixed;top:0;left:0;right:0;height:48px;background:#111115;color:#eee;z-index:2147483647;display:flex;align-items:center;gap:8px;padding:0 12px;font:13px system-ui;box-sizing:border-box;border-bottom:1px solid #303036}#onyx-proxy-bar button{background:#25252c;color:#fff;border:0;border-radius:6px;padding:7px 10px;cursor:pointer}#onyx-proxy-bar input{flex:1;background:#202027;border:1px solid #373740;border-radius:6px;color:white;padding:7px 10px;min-width:0}html{scroll-padding-top:48px!important}body{margin-top:48px!important}</style><button title="Home" data-action="home">◈</button><button title="Back" data-action="back">←</button><button title="Forward" data-action="forward">→</button><button title="Refresh" data-action="refresh">↻</button><input aria-label="Address"/><button data-action="console">Console</button><button title="Collapse" data-action="collapse">⌃</button>`;
    document.documentElement.appendChild(bar);
    bar.querySelector('input').value = base;
    bar.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') { let value = e.target.value.trim(); if (!/^https?:\/\//i.test(value)) value = /^(localhost|[^\s.]+\.[^\s]+)(\/|$)/i.test(value) ? 'https://' + value : 'https://duckduckgo.com/?q=' + encodeURIComponent(value); location.href = wrap(value); } });
    bar.addEventListener('click', e => { const action = e.target.dataset.action; if (action === 'home') location.href = '/'; if (action === 'back') history.back(); if (action === 'forward') history.forward(); if (action === 'refresh') location.reload(); if (action === 'console') { if (window.eruda) window.eruda._isInit ? window.eruda.show() : window.eruda.init(); else { const script = document.createElement('script'); script.src = 'https://cdn.jsdelivr.net/npm/eruda'; script.onload = () => window.eruda.init(); document.head.appendChild(script); } } if (action === 'collapse') { const collapsed = bar.dataset.collapsed === 'true'; bar.dataset.collapsed = String(!collapsed); [...bar.children].forEach(el => { if (el !== e.target && el.tagName !== 'STYLE') el.style.display = collapsed ? '' : 'none'; }); bar.style.right = collapsed ? '0' : 'auto'; e.target.textContent = collapsed ? '⌃' : '⌄'; } });
  });
})();
