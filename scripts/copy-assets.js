import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const groups = [
  ['node_modules/@titaniumnetwork-dev/ultraviolet/dist', 'public/uv', ['uv.bundle.js', 'uv.client.js']],
  ['node_modules/@mercuryworkshop/bare-mux/dist', 'public/baremux', ['index.js', 'index.mjs', 'worker.js']],
  ['node_modules/@mercuryworkshop/epoxy-transport/dist', 'public/epoxy', ['index.mjs']],
];
for (const [source, destination, files] of groups) {
  await mkdir(destination, { recursive: true });
  for (const file of files) await copyFile(`${source}/${file}`, `${destination}/${file}`);
}
// Epoxy 3 currently embeds WASM in index.mjs. Ship the matching external
// full build as well, so its documented fallback URL is available.
const epoxyRuntime = fileURLToPath(import.meta.resolve('@mercuryworkshop/epoxy-tls/epoxy'));
await copyFile(join(dirname(epoxyRuntime), 'epoxy.wasm'), 'public/epoxy/epoxy.wasm');
// UV 3.2.10 comments out the client construct hook. Re-enable it so
// document.cookie uses the same scoped jar as the service worker.
let handler = await readFile('node_modules/@titaniumnetwork-dev/ultraviolet/dist/uv.handler.js', 'utf8');
const marker = 'e=new m(A),c;h?';
if (handler.split(marker).length !== 2) throw new Error('Unsupported Ultraviolet handler bundle');
handler = handler.replace(marker, 'e=new m(A),c;typeof A.construct==="function"&&A.construct(e,h?"worker":"window");h?');
const workerMarker = '"serviceWorker"in o.navigator&&delete o.Navigator.prototype.serviceWorker';
if (handler.split(workerMarker).length !== 2) throw new Error('Unsupported Ultraviolet service worker hook');
handler = handler.replace(workerMarker, '"serviceWorker"in o.navigator&&A.disableNestedServiceWorkers(o)');
await writeFile('public/uv/uv.handler.js', handler);
// UV 3.2.10 otherwise follows redirects inside BareClient before the worker can
// persist their cookies and does not wait for IndexedDB writes. Fail the build
// if an upstream version changes these sites rather than silently regressing.
let sw = await readFile('node_modules/@titaniumnetwork-dev/ultraviolet/dist/uv.sw.js', 'utf8');
function replaceOnce(old, replacement) {
  if (sw.split(old).length !== 2) throw new Error('Unsupported Ultraviolet service worker bundle');
  sw = sw.replace(old, replacement);
}
replaceOnce('this.bareClient=new h.BareClient', 'this.bareClient=new self.OnyxWorkerTransport');
replaceOnce('redirect:o.redirect', 'redirect:"manual"');
replaceOnce('o.headers["user-agent"]=navigator.userAgent,x&&(o.headers.cookie=x)', 'delete o.headers.cookie,o.headers["user-agent"]=navigator.userAgent,x&&(o.headers.cookie=x)');
replaceOnce('Promise.resolve(t.cookie.setCookies(r.headers["set-cookie"],w,t.meta)).then(()=>{self.clients.matchAll().then(function(i){i.forEach(function(n){n.postMessage({msg:"updateCookies",url:t.meta.url.href})})})})', 'await t.cookie.setCookies(r.headers["set-cookie"],w,t.meta),f.splice(0,f.length,...await t.cookie.getCookies(w)),self.clients.matchAll().then(function(i){i.forEach(function(n){n.postMessage({msg:"updateCookies",url:t.meta.url.href})})})');
await writeFile('public/uv/uv.sw.js', sw);
// Embed the PSL implementation so the same config works in windows and workers.
const psl = await readFile('node_modules/tldts/dist/index.umd.min.js', 'utf8');
const config = await readFile('src/uv.config.js', 'utf8');
await writeFile('public/uv/uv.config.js', psl + '\n' + config);
