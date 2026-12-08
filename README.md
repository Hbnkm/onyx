# Onyx

A lightweight, experimental HTTP browsing proxy for Vercel. Deploy this repository with Vercel (no build command), or run `npm run dev` on Node 20+.

The service worker intercepts `/service/` requests, routes them through the Edge `/api/proxy` endpoint, and rewrites common HTML and CSS URLs. `/api/bare` is an HTTP transport alias, not a Bare protocol or WebSocket server. The injected runtime handles common dynamic URL assignments, fetch, XHR and window.open. Navigation uses the current page, not an iframe. The landing-page tabs are saved shortcuts to browsing sessions, not isolated browser processes.

## Limitations and security

This is a best-effort proxy, not a full browser virtualization layer. Complex sites including YouTube, Instagram and Roblox may not work: JavaScript syntax, service workers, WebSockets, authentication, cookie isolation, storage, cross-origin APIs, DRM and anti-bot systems are not fully virtualized. Upstream cookies are deliberately not forwarded or stored, and `Set-Cookie` is stripped rather than rewritten: rewriting cookies safely requires per-user isolation and an authenticated server-side cookie jar. Do not use this for sensitive accounts.

A public proxy can be abused and can expose internal services. The hostname filter blocks obvious private addresses but **cannot prevent DNS rebinding** or guarantee outbound network safety. Add authentication, rate limiting and network-level egress controls before public deployment. Proxied pages execute script on the Onyx origin and can access its storage and service worker; use a dedicated disposable domain and never host sensitive applications on the same origin. Vercel execution limits and upstream restrictions still apply; streaming does not eliminate timeouts. Eruda is loaded from a third-party CDN only when requested.
