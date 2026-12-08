import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import proxyHandler from './api/proxy.js';
import bareHandler from './api/bare.js';
const root = resolve('public');
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === '/api/proxy' || url.pathname === '/api/bare') {
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const request = new Request(url, { method: req.method, headers: req.headers, ...(!['GET', 'HEAD'].includes(req.method) ? { body: Buffer.concat(chunks), duplex: 'half' } : {}) });
      const response = await (url.pathname === '/api/bare' ? bareHandler : proxyHandler)(request); res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) { const reader = response.body.getReader(); while (true) { const { done, value } = await reader.read(); if (done) break; res.write(value); } } res.end(); return;
    }
    const name = url.pathname === '/' ? '/index.html' : url.pathname.startsWith('/service/') ? '/bootstrap.html' : url.pathname;
    const file = resolve(root, '.' + decodeURIComponent(name));
    if (!file.startsWith(root + '/')) throw new Error('Invalid path');
    const content = await readFile(file);
    const types = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', ...((name === '/sw.js' || name === '/onyx.config.js' || name.startsWith('/uv/') || name.startsWith('/baremux/')) ? { 'Service-Worker-Allowed': '/', 'Cache-Control': 'no-cache' } : {}) }); res.end(content);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Onyx running on port ' + (process.env.PORT || 3000)));
