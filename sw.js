/* ==========================================================
   Service Worker — PWA Çevrimdışı Kabuk & Hızlı Açılış
   Ağ öncelikli (Network-First) strateji: güncelleme geldiğinde
   iki telefon da yeni sürümü anında alır; internet yoksa önbellekten açılır.
   ========================================================== */
const CACHE = 'seka-diyet-v11';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/firebase-config.js',
  './js/store.js',
  './js/body.js',
  './js/scoring.js',
  './js/badges.js',
  './js/ai.js',
  './js/reminders.js',
  './js/auth.js',
  './js/dashboard.js',
  './js/meals.js',
  './js/weight.js',
  './js/champions.js',
  './js/profile.js',
  './js/app.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Firestore, Google API ve dış servis isteklerini önbellekleme
  if (url.origin !== location.origin) return;

  e.respondWith(
    fetch(req, { cache: 'no-store' })
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
