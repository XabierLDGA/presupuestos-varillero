// Service worker: guarda la app en el iPhone para que abra sin conexión.
// ⚠ Al publicar cambios, sube VERSION para que los móviles descarguen lo nuevo.
const VERSION = 'v0.10.0';
const CACHE = `presupuestos-${VERSION}`;

const FICHEROS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/formula.js',
  'js/tablas.js',
  'js/coche.js',
  'js/sorpresa.js',
  'js/sorpresa-formas.js',
  'js/presupuesto.js',
  'js/db.js',
  'js/pdf.js',
  'js/compartir.js',
  'js/copia.js',
  'vendor/jspdf.umd.min.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'assets/logo.jpg',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' → baja los ficheros de la red, no de la caché HTTP del navegador
  // (GitHub Pages la mantiene 10 min y podría colarse la versión anterior).
  const peticiones = FICHEROS.map((f) => new Request(f, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(peticiones)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la caché (funciona sin cobertura); si no está, la red.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request)),
  );
});
