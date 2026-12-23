// The build fills in both lines below: a version made from the files, and the list of files.
const VERSION = 'dev';
const FILES = [];
const CACHE = `oneflow-${VERSION}`;

// All files of one version are saved together, or the new version is not used at all.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      // The first version of this app could not open offline and has no update button, so it is replaced at once.
      .then(() => caches.has('flowops-cache-v2'))
      .then((old) => old && self.skipWaiting()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Only this site's own files. Firebase traffic goes straight to the network.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => (
    await cache.match(request.mode === 'navigate' ? '/' : request, { ignoreSearch: true }) || fetch(request)
  )));
});
