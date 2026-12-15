// Offline shell for the patient app: the app opens with no network once it has been opened online.
// The plan itself and taken taps are kept in localStorage by the app (services/backend.js).
const CACHE = 'dawai-patient-v2';
const AUDIO = 'dawai-patient-audio-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== AUDIO).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Approved-plan voice clips: keep them, so instructions still play with no network.
  if (/\/api\/plans\/[^/]+\/voice\/\d+/.test(url.pathname)) {
    e.respondWith(
      caches.open(AUDIO).then((c) =>
        c.match(e.request).then(
          (hit) =>
            hit ||
            fetch(e.request).then((res) => {
              if (res.ok) c.put(e.request, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }
  if (url.pathname.startsWith('/api/')) return; // other API calls: always network
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && (url.origin === self.location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
