const $ = id => document.getElementById(id);
const sites = [
  { name: 'YouTube', url: 'https://www.youtube.com', icon: '▶', color: '#e66c73', bg: '#392225' },
  { name: 'Instagram', url: 'https://www.instagram.com', icon: '◎', color: '#dc91ba', bg: '#3c2936' },
  { name: 'Reddit', url: 'https://www.reddit.com', icon: '●', color: '#e9926c', bg: '#3c2b24' },
  { name: 'Wikipedia', url: 'https://www.wikipedia.org', icon: 'W', color: '#c1b8ca', bg: '#333039' },
];
let tabs; try { tabs = JSON.parse(sessionStorage.getItem('onyx-tabs')) || [{ id: Date.now(), title: 'New tab', url: '' }]; if (!Array.isArray(tabs) || !tabs.length) throw 0; } catch { tabs = [{ id: Date.now(), title: 'New tab', url: '' }]; }
let active = Number(sessionStorage.getItem('onyx-active')) || tabs[0].id;
if (!tabs.some(tab => tab.id === active)) active = tabs[0].id;
function save() { sessionStorage.setItem('onyx-tabs', JSON.stringify(tabs)); sessionStorage.setItem('onyx-active', active); }
function render() { $('tabs').replaceChildren(); tabs.forEach(tab => { const el = document.createElement('div'); el.className = 'tab' + (tab.id === active ? ' active' : ''); const dot = document.createElement('span'); dot.className = 'tab-dot'; dot.textContent = '◈'; const label = document.createElement('span'); label.className = 'tab-label'; label.textContent = tab.title; const close = document.createElement('button'); close.className = 'tab-close'; close.title = 'Close tab'; close.textContent = '×'; close.onclick = e => { e.stopPropagation(); tabs = tabs.filter(t => t.id !== tab.id); if (!tabs.length) tabs.push({ id: Date.now(), title: 'New tab', url: '' }); if (active === tab.id) active = tabs[0].id; save(); render(); }; el.append(dot, label, close); el.onclick = () => { active = tab.id; save(); if (tab.url) navigate(tab.url); else render(); }; $('tabs').appendChild(el); }); $('addressInput').value = tabs.find(t => t.id === active)?.url || ''; }
function resolveInput(input) { const value = input.trim(); if (!value) return ''; if (/^https?:\/\//i.test(value)) return value; if (/^(localhost|[^\s.]+\.[^\s.]+)(:\d+)?(\/.*)?$/i.test(value)) return 'https://' + value; return OnyxSettings.search(value); }
async function navigate(input) { const url = resolveInput(input); if (!url) return; const tab = tabs.find(t => t.id === active); tab.url = url; try { tab.title = new URL(url).hostname.replace(/^www\./, ''); } catch { tab.title = 'New tab'; } save(); try { await OnyxLauncher.connectWorker(); location.href = __uv$config.prefix + __uv$config.encodeUrl(url); } catch (error) { alert('Unable to start Onyx: ' + error.message); } }
$('searchForm').onsubmit = e => { e.preventDefault(); navigate($('searchInput').value); }; $('addressForm').onsubmit = e => { e.preventDefault(); navigate($('addressInput').value); };
$('addTab').onclick = () => { const tab = { id: Date.now(), title: 'New tab', url: '' }; tabs.push(tab); active = tab.id; save(); render(); $('searchInput').focus(); };
$('back').onclick = () => history.back(); $('forward').onclick = () => history.forward(); $('refresh').onclick = () => location.reload(); $('collapse').onclick = () => document.body.classList.add('collapsed'); $('expand').onclick = () => document.body.classList.remove('collapsed');
$('console').onclick = () => { if (window.eruda) { window.eruda.show(); return; } const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/eruda'; s.onload = () => window.eruda.init(); document.head.appendChild(s); };
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('searchInput').focus(); } });
sites.forEach(site => { const button = document.createElement('button'); button.className = 'shortcut'; button.innerHTML = `<span class="shortcut-top"><span class="site-icon" style="color:${site.color};background:${site.bg}">${site.icon}</span><span class="site-arrow">↗</span></span><span><span class="site-name">${site.name}</span><div class="site-url">${new URL(site.url).hostname.replace('www.', '')}</div></span>`; button.onclick = () => navigate(site.url); $('shortcuts').appendChild(button); });
render();
