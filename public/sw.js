// Lets Araw open without a connection. The newest copy always comes first, and the last one that
// loaded is used when nothing answers. What the server says about you is never kept here.
const KEPT = 'araw';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || /^\/(api|local)\//.test(url.pathname)) return;
  url.search = ''; // "/?signin=done" is the same page as "/"
  e.respondWith(newest(e, url.href));
});

async function newest(e, key) {
  const kept = await caches.open(KEPT);
  try {
    const answer = await fetch(e.request);
    if (answer.ok) e.waitUntil(kept.put(key, answer.clone()));
    return answer;
  } catch (error) {
    const old = await kept.match(key);
    if (old) return old;
    throw error;
  }
}
