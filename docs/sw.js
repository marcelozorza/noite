/* Guarda a casca do app para abrir sem internet. Não toca nas chamadas ao Google. */
const CASCA = 'noite-05cf57a7e9', ARQUIVOS = ['./', 'config.js', 'manifest.webmanifest', 'icones/192.png', 'icones/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('noite-') && k !== CASCA).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const pagina = e.request.mode === 'navigate';
  e.respondWith((pagina ? fetch(u.href, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' })).then(r => { if (r.ok) { const copia = r.clone(); caches.open(CASCA).then(c => c.put(pagina ? './' : e.request, copia)); } return r; }).catch(() => caches.match(pagina ? './' : e.request, { ignoreSearch: true })));
});
