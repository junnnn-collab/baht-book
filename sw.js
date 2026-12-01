const CACHE = 'samud-ngern-v4:' + self.registration.scope;
const BASE = self.registration.scope;
const assets = ['./', './index.html', './style.css?v=3', './app.js?v=3', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== CACHE && key.startsWith('samud-ngern-v') && key.endsWith(':' + BASE))
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(BASE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? new URL('./', BASE).href : request;
    try {
      const response = await fetch(request);
      if (response.ok && (request.mode === 'navigate' || assets.some(asset => new URL(asset, BASE).href === request.url))) {
        await cache.put(key, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      return (await cache.match(key)) ?? Response.error();
    }
  })());
});
