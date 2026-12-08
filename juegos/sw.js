// Service worker: app offline (núcleo en caché), datos de juegos con red primero y miniaturas en caché.
const VERSION = 'ludoteca-v1.1.0';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/utils.js', 'js/ui.js', 'js/drive.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Google (login y Drive) siempre por red.
  if (/googleapis\.com$|accounts\.google\.com$/.test(url.hostname) && !/fonts\.googleapis\.com$/.test(url.hostname)) return;
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(staleWhileRevalidate(e.request, VERSION + '-fonts'));
    return;
  }
  if (url.origin !== location.origin) return;
  // Datos de juegos: red primero para ver las actualizaciones, caché si no hay conexión.
  if (/\/data\/(users\/[^/]+|demo)\.json$/.test(url.pathname)) {
    e.respondWith(
      fetch(e.request).then((r) => {
        if (r.ok) caches.open(VERSION + '-data').then((c) => c.put(url.pathname, r.clone()));
        return r;
      }).catch(() => caches.match(url.pathname)),
    );
    return;
  }
  if (/\/data\/img\//.test(url.pathname)) {
    e.respondWith(staleWhileRevalidate(e.request, VERSION + '-img'));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) =>
      hit ||
      fetch(e.request).then((r) => {
        if (r.ok) caches.open(VERSION).then((c) => c.put(e.request, r.clone()));
        return r;
      }).catch(() => caches.match('index.html')),
    ),
  );
});

function staleWhileRevalidate(req, name) {
  return caches.open(name).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => {
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    }).catch(() => hit);
    return hit || net;
  });
}
