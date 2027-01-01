// Lets Araw open without a connection, once it has been opened with one. sw.js does the work.

/** What a page fetches only when you ask for it: the journal, its lock and its copies, and what the gym saved. */
export const LATER = ['journal.css', ...['backup', 'copies', 'daypage', 'diary', 'gym', 'gymsample', 'habits', 'journal', 'links', 'lock', 'lookback', 'memories', 'photos', 'recall', 'record', 'safe']
  .map((name) => `js/${name}.js`)];

/** The Gym page, for a device where you have opened it. Its 3D bodies are left out: each is kept once it was on the screen. */
export const GYM = ['gym', ...['gym.css', 'gym.js', 'heat.js', 'BodyStage.js'].map((name) => `gym-app/${name}`), 'js/gympage.js'];

/** `gym` is whether the Gym page has been opened on this device. */
export async function keepForLater({ gym = false } = {}) {
  // On your own computer the page is always there, and an old copy would only get in the way.
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const first = !navigator.serviceWorker.controller; // asked now, because sw.js takes over the page as soon as it starts
  try {
    await navigator.serviceWorker.register('sw.js');
    const kept = await caches.open('araw');
    if (first) { // from the next visit on, everything passes through it
      const files = performance.getEntriesByType('resource').map((entry) => entry.name)
        .filter((name) => new URL(name).origin === location.origin && !/^\/(api|local)\//.test(new URL(name).pathname));
      await kept.addAll([...new Set(['./', 'about', 'about.css'].map((name) => new URL(name, location).href).concat(files))]);
    }
    // On every visit, so these are never older than the page itself. What didn't change isn't sent again.
    if (navigator.connection?.saveData) return;
    if (document.readyState !== 'complete') await new Promise((done) => addEventListener('load', done, { once: true }));
    await new Promise((done) => setTimeout(done, 1500)); // after the page has what it needs
    await kept.addAll([...LATER, ...(gym ? GYM : [])].map((name) => new URL(name, location).href));
  } catch { /* the page still works, it just needs a connection to open */ }
}
