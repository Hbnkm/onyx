import EpoxyTransport from '/epoxy/index.mjs';

// Bare-Mux v2 expects header objects; Epoxy v3 expects raw header pairs.
export default class OnyxTransport {
  constructor({ bare, wisp }) { this.bare = bare; this.wisp = wisp; this.ready = false; }
  async init() {
    if (this.wisp) { this.epoxy = new EpoxyTransport({ wisp: this.wisp }); await this.epoxy.init(); }
    this.ready = true;
  }
  meta() { return {}; }
  async request(remote, method, body, headers, signal) {
    const response = await fetch(this.bare, {
      method, body: ['GET', 'HEAD'].includes(method) ? undefined : body, signal,
      headers: { 'x-bare-url': remote.href, 'x-bare-headers': JSON.stringify(headers) },
    });
    if (!response.ok) throw new Error(`Bare endpoint returned ${response.status}: ${await response.text()}`);
    const status = Number(response.headers.get('x-bare-status'));
    const raw = response.headers.get('x-bare-headers');
    if (!status || !raw) throw new Error('Invalid Bare v3 response');
    return { body: response.body, status, statusText: response.headers.get('x-bare-status-text') || '', headers: JSON.parse(raw) };
  }
  connect(url, protocols, headers, onopen, onmessage, onclose, onerror) {
    if (!this.epoxy) { queueMicrotask(() => onerror('WebSockets require a configured Wisp server.')); return [() => {}, () => {}]; }
    const pairs = Object.entries(headers).flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map(v => [key, v]));
    return this.epoxy.connect(url, protocols, pairs, onopen, onmessage, onclose, onerror);
  }
}
