// App shell: network-first so updates show up; falls back to cache offline or when the
// network is too slow (weak venue wifi). Firebase SDK and fonts (other hosts): cache-first,
// kept in a long-lived cache that new versions do not delete.
const CACHE = 'bad88-v17';
const CDN_CACHE = 'bad88-cdn';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/store.js', 'js/seed.js', 'js/themes.js', 'js/firebase-config.js', 'manifest.webmanifest', 'icons/logo-mask.png', 'icons/favicon.png', 'icons/icon-192.png'];
const FB_SDK = ['https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'];
const CDN = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const NET_TIMEOUT = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([
    // cache: 'no-cache' so install stores the new files, not stale HTTP-cache copies.
    caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))),
    // Firebase SDK: precache so the app can start offline. Each file on its own and failures
    // ignored, so install still succeeds without network.
    caches.open(CDN_CACHE).then((c) => Promise.all(FB_SDK.map((u) => c.match(u).then((hit) => hit || c.add(u)).catch(() => {})))),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== CDN_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function put(e, cacheName, req, res) {
  const p = caches.open(cacheName).then((c) => c.put(req, res)).catch(() => {});
  try { e.waitUntil(p); } catch { /* event already finished */ }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (CDN.includes(url.hostname) && (url.hostname !== 'www.gstatic.com' || url.pathname.startsWith('/firebasejs/'))) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      // Only good responses; the fonts stylesheet is loaded no-cors (opaque), allowed for that host only.
      if (r.ok || (r.type === 'opaque' && url.hostname === 'fonts.googleapis.com')) put(e, CDN_CACHE, e.request, r.clone());
      return r;
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  // no-cache: always ask GitHub whether files changed, so a new version shows on the next open.
  // If the network has not answered within NET_TIMEOUT, serve the cached copy instead.
  e.respondWith((async () => {
    const net = fetch(e.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok) put(e, CACHE, e.request, r.clone());
      return r;
    });
    net.catch(() => {});
    const fromCache = () => caches.match(e.request, { ignoreSearch: true });
    try {
      const r = await Promise.race([net, new Promise((res) => setTimeout(res, NET_TIMEOUT, null))]);
      if (r && r.status >= 500) return (await fromCache()) || r; // server error: prefer the cached copy
      if (r) return r;
      return (await fromCache()) || net; // nothing cached: keep waiting for the network
    } catch {
      return (await fromCache()) || Response.error();
    }
  })());
});
