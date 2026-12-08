import { prepareHeaders } from './headers.mjs';

// HTTP is independent of Epoxy: a broken or unreachable Wisp endpoint must
// never block ordinary proxy fetches. Epoxy is loaded only for WebSockets.
export default class OnyxTransport {
  constructor({ bare, wisp }) { this.bare = bare; this.wisp = wisp; this.ready = false; this.epoxyPromise = null; }
  async init() { this.ready = true; }
  meta() { return {}; }
  async request(remote, method, body, headers, signal) {
    // Bare-Mux transfers Request.body as a stream; browser streaming uploads
    // can fail on HTTP/1.1. Buffer it without decoding so JSON and binary bytes
    // reach the server intact (large uploads are subject to memory limits).
    if (body instanceof ReadableStream) body = await new Response(body).arrayBuffer();
    else if (body instanceof Blob) body = await body.arrayBuffer();
    const upstreamHeaders = prepareHeaders(remote, headers);
    const response = await fetch(this.bare, {
      method, body: ['GET', 'HEAD'].includes(method) ? undefined : body, signal,
      headers: { 'x-bare-url': remote.href, 'x-bare-headers': JSON.stringify(upstreamHeaders) },
    });
    if (!response.ok) throw new Error(`Bare endpoint returned ${response.status}: ${await response.text()}`);
    const status = Number(response.headers.get('x-bare-status'));
    const raw = response.headers.get('x-bare-headers');
    if (!status || !raw) throw new Error('Invalid Bare v3 response');
    return { body: response.body, status, statusText: response.headers.get('x-bare-status-text') || '', headers: JSON.parse(raw) };
  }
  connect(url, protocols, headers, onopen, onmessage, onclose, onerror) {
    if (!this.wisp) { queueMicrotask(() => onerror('WebSockets require a configured Wisp server.')); return [() => {}, () => {}]; }
    if (!this.epoxyPromise) this.epoxyPromise = import('/epoxy/index.mjs').then(async ({ default: EpoxyTransport }) => { const epoxy = new EpoxyTransport({ wisp: this.wisp }); await epoxy.init(); return epoxy; }).catch(error => { this.epoxyPromise = null; throw error; });
    const pairs = Object.entries(prepareHeaders(url, headers)).flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map(v => [key, v]));
    let handlers, closed = false;
    const pending = [];
    this.epoxyPromise.then(epoxy => {
      if (closed) return;
      handlers = epoxy.connect(url, protocols, pairs, onopen, onmessage, onclose, onerror);
      for (const data of pending) handlers[0](data);
    }).catch(error => { if (!closed) onerror(String(error)); });
    return [data => { if (!closed) handlers ? handlers[0](data) : pending.push(data); }, (code, reason) => { closed = true; if (handlers) handlers[1](code, reason); else onclose(code || 1000, reason || ''); }];
  }
}
