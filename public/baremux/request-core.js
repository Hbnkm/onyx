(() => {
  // Timeout covers the upstream response headers, not the lifetime of a video
  // stream. Keeping the timer on after headers would cut off long media playback.
  async function request(bare, remote, method, body, headers, signal, timeoutMs = 15000) {
    if (body instanceof ReadableStream) body = await new Response(body).arrayBuffer();
    else if (body instanceof Blob) body = await body.arrayBuffer();
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const response = await fetch(bare, {
        method, body: ['GET', 'HEAD'].includes(method.toUpperCase()) ? undefined : body,
        signal: controller.signal,
        headers: { 'x-bare-url': String(remote), 'x-bare-headers': JSON.stringify(headers) },
      });
      if (!response.ok) throw new Error(`Bare endpoint returned ${response.status}: ${await response.text()}`);
      const status = Number(response.headers.get('x-bare-status'));
      const raw = response.headers.get('x-bare-headers');
      if (!status || !raw) throw new Error('Invalid Bare v3 response');
      return { body: response.body, status, statusText: response.headers.get('x-bare-status-text') || '', headers: JSON.parse(raw) };
    } catch (error) {
      if (timedOut) throw new Error('Upstream request timed out after 15 seconds.');
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
  }
  globalThis.OnyxRequest = { request };
})();
