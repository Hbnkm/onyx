// YouTube's first-party API expects its own origin rather than the proxy origin.
// Do not change initiator headers for other destinations.
export function prepareHeaders(remote, input = {}) {
  const url = remote instanceof URL ? remote : new URL(remote);
  const headers = {};
  for (const [key, value] of Object.entries(input)) {
    const lower = key.toLowerCase();
    if (lower === 'sec-fetch-site' || lower === 'sec-fetch-dest') continue;
    headers[lower] = value;
  }
  const host = url.hostname.toLowerCase();
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    let referer = url.origin + '/';
    try {
      const previous = new URL(Array.isArray(headers.referer) ? headers.referer[0] : headers.referer);
      if (previous.origin === url.origin) { previous.hash = ''; referer = previous.href; }
    } catch {}
    headers.origin = url.origin;
    headers.referer = referer;
  }
  return headers;
}
