// Service workers cannot construct SharedWorkers. UV's HTTP client therefore
// speaks the same Bare HTTP envelope directly rather than waiting on a page's
// MessagePort. WebSockets remain on the page's Bare-Mux/Epoxy worker.
class OnyxWorkerTransport {
  constructor() { this.wisp = ''; }
  async initialize() { try { this.wisp = await OnyxSettingsStore.getWisp(); } catch { this.wisp = ''; } }
  async fetch(remote, options = {}) {
    const target = new URL(remote);
    if (target.protocol === 'blob:') {
      const result = await fetch(target);
      result.rawHeaders = Object.fromEntries(result.headers); result.finalURL = target.href; return result;
    }
    const headers = options.headers instanceof Headers ? Object.fromEntries(options.headers) : { ...(options.headers || {}) };
    const data = await OnyxRequest.request('/api/bare', target.href, options.method || 'GET', options.body, headers, options.signal);
    const empty = [101, 204, 205, 304].includes(data.status);
    const result = new Response(empty ? null : data.body, { status: data.status, statusText: data.statusText, headers: data.headers });
    result.rawHeaders = data.headers; result.finalURL = target.href; return result;
  }
}
self.OnyxWorkerTransport = OnyxWorkerTransport;
