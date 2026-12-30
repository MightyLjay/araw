// Lets Araw open without a connection, once it has been opened with one. sw.js does the work.
export async function keepForLater() {
  // On your own computer the page is always there, and an old copy would only get in the way.
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  try {
    await navigator.serviceWorker.register('sw.js');
    if (navigator.serviceWorker.controller) return; // everything already passes through it
    const files = performance.getEntriesByType('resource').map((entry) => entry.name)
      .filter((name) => new URL(name).origin === location.origin && !/^\/(api|local)\//.test(new URL(name).pathname));
    await (await caches.open('araw')).addAll([...new Set(['./', 'about', 'about.css'].map((name) => new URL(name, location).href).concat(files))]);
  } catch { /* the page still works, it just needs a connection to open */ }
}
