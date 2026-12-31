// Saving your day online, when Araw runs with its server. Without one, none of this does anything
// and your day stays in this browser.
import { keyOf } from './dates.js';
import * as store from './store.js';
import { again, batch, fits, note, sameDay, take, together, unsent } from './sync.js';
import { isPlace, samePlace } from './weather.js';

const SOON = 700; // waits this long after a change, so quick ones go together
const AGAIN = 30000; // how often to look for changes from your other devices
const LONG = 30 * 864e5; // how often to read everything again, as the server forgets old deletions

export class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
async function ask(path, body) {
  const text = body && new TextEncoder().encode(JSON.stringify(body));
  const response = await fetch(path, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
    ...(text && { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: text.length < 60000 }), // more than 64 KB can't be
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Refused(response.status, answer?.error ?? "Araw's server can't be reached right now.");
  return answer;
}

/** One tab at a time. */
const alone = (run) => (navigator.locks ? navigator.locks.request('araw-sync', run) : run());

export const signInPage = (view, again) => `/api/google/start?back=${view}${again ? '&ask' : ''}`;
export const googlePass = () => ask('/api/google/pass');

/**
 * onDay(state): your day changed on another device. onCity(): perhaps the city for the weather too. onChange(): the sign-in or saving changed.
 * journal(): resolves to every day so far (journal.js), or null. photos(): the same for its photos (photos.js), and gym() for the gym (gym.js).
 */
export function createAccount({ onDay, onChange, onCity = () => {}, journal = async () => null, photos = async () => null, gym = async () => null }) {
  let state = 'unknown'; // unknown, none (no server), out, in
  let trouble = ''; // why the last try didn't save
  let last = 0;
  let timer;
  let asked = null;
  let running = null;
  let pages = null; // your journal, once it has been asked for
  let pictures = null; // and its photos
  let workouts = null; // and your gym

  const kept = () => ({ seq: 0, read: 0, items: {}, ...store.syncState() });
  const today = () => store.load('mine', keyOf());
  const set = (next) => { if (next === state) return; state = next; onChange(); };

  /** Notes what is different in the saved day. Read from storage, so another tab's changes count too. */
  function catchUp() {
    const mine = kept();
    // With nothing saved here there is nothing to compare, and it must not look like you deleted it all.
    if (store.has('mine')) mine.items = note(mine.items, today(), Date.now()); else mine.seq = 0;
    return mine;
  }

  /** The city you picked for the weather goes along with your day. The newest pick counts, on every device. */
  const picked = () => { const city = store.setting('city'); return isPlace(city) ? { ...city, at: city.at ?? 0 } : null; }; // one from before it went online only fills an empty place
  const unsentCity = () => { const city = picked(); return city && !city.sent ? 1 : 0; };
  function takeCity(sent, online) {
    const here = picked();
    if (here && !here.sent && here.at !== sent?.at) return; // picked while the answer was on its way
    if (!isPlace(online)) { if (here?.sent) store.setSetting('city', { ...here, sent: false }); return; } // everything online was deleted
    if (!here?.sent || here.at !== online.at || !samePlace(here, online)) store.setSetting('city', { ...online, sent: true });
    onCity(); // also when another tab took it in
  }

  async function exchange() {
    const mine = catchUp();
    const city = picked();
    const whole = !mine.seq || Date.now() - mine.read > LONG;
    const sent = batch(unsent(mine.items));
    store.setSyncState(mine);
    const answer = await ask('/api/sync', { since: whole ? 0 : mine.seq, items: sent, now: Date.now(), ...(city && !city.sent && { city: { name: city.name, lat: city.lat, lon: city.lon, at: city.at } }) });
    takeCity(city, answer.city);
    const after = catchUp(); // you may have changed something while it was on its way
    if (mine.era && mine.era !== answer.era) { // everything online was deleted since, so start over from what is here
      store.setSyncState({ ...after, era: answer.era, seq: 0, items: again(after.items) });
      return exchange();
    }
    const items = take(after.items, sent, answer.items, whole);
    const day = together(items, keyOf());
    store.setSyncState({ era: answer.era, seq: answer.seq, read: whole ? Date.now() : mine.read, items });
    if (!store.has('mine') || !sameDay(day, today())) { store.save('mine', day); onDay(day); }
    pages = await journal();
    if (pages?.behind(answer.seq)) await pages.exchange((body) => ask('/api/journal', body));
    pictures = await photos();
    await pictures?.exchange(answer.era);
    workouts = await gym();
    if (workouts?.book.behind(answer.seq)) await workouts.book.exchange((body) => ask('/api/gym', body));
    const left = unsent(items);
    if (left.some(fits)) later();
    else if (pages?.tooLong().length) throw new Refused(400, `Your page for ${pages.tooLong()[0].slice(-10)} is too long to save online. The rest is saved.`);
    else if (workouts?.book.tooLong().length) throw new Refused(400, 'Something in your gym is too long to save online. The rest is saved.');
    else if (left.length) throw new Refused(400, `“${String(left[0].value?.title ?? 'Something').slice(0, 40)}…” is too long to save online. The rest is saved.`);
  }

  function sync() {
    if (state !== 'in') return Promise.resolve();
    clearTimeout(timer);
    // One tab at a time, and one turn at a time in this tab.
    running = (running ?? Promise.resolve()).then(() => alone(exchange)).then(() => { trouble = ''; }, (error) => {
      if (error.status === 401) return set('out');
      trouble = error instanceof Refused ? error.message : "You're offline, or Araw's server can't be reached.";
    }).then(() => { last = Date.now(); onChange(); });
    return running;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, SOON); };

  return {
    get state() { return state; },
    get trouble() { return trouble; },
    get waiting() { return unsent(catchUp().items).length + unsentCity() + (pages?.waiting ?? 0) + (pictures?.waiting ?? 0) + (workouts?.book.waiting ?? 0); },

    /** Asks once whether there is a server and whether you're signed in to it. */
    check() {
      asked ??= ask('/api/me').then((me) => {
        if (me.google) store.setSetting('google', true);
        set(!me.server ? 'none' : me.in ? 'in' : 'out');
        return sync();
      }).catch((error) => {
        // A plain file server knows nothing about this address. Anything else is a bad moment, so try again later.
        if ([200, 404, 405].includes(error.status)) return set('none');
        asked = null;
        trouble = "You're offline, or Araw's server can't be reached.";
        onChange();
      });
      return asked;
    },
    /** Your day was changed here. When is noted right away, even if it can only be sent much later. */
    changed() {
      if (store.syncState()) store.setSyncState(catchUp());
      if (state === 'in') later();
    },
    /** Sends what is waiting right away, because the page is being put away. */
    hurry() { if (state === 'in' && this.waiting) sync(); },
    /** The same as changed(), for a page of your journal. */
    wrote() { if (state === 'in') later(); },
    /** Called often. Looks for news now and then. */
    tick() { if (state === 'unknown') this.check(); else if (Date.now() - last > AGAIN) sync(); },
    sync,

    /** Signs this browser out. Your day leaves it only once it is safely saved. Answers whether it did. */
    async signOut() {
      if (await (await gym().catch(() => null))?.busy()) throw new Error('A workout is still going on in your gym, and it is only on this device. Finish it there first, so nothing gets lost.');
      await sync();
      // Signed out from somewhere else, or everything online was deleted: this may be the only copy.
      if (state !== 'in') { await this.leave(false); return false; }
      if (trouble || this.waiting) throw new Error(`Some changes aren't saved online yet, so you're still signed in. ${trouble}`.trim());
      if ((await Promise.all([pages, workouts?.book].map((book) => book?.missed()))).some(Boolean)) throw new Error("Another tab of Araw has changes that aren't online yet, so you're still signed in. Reload this page, then sign out.");
      await ask('/api/signout', {});
      await this.leave(true);
      return true;
    },
    /** Deletes everything saved online. This browser keeps its copy. Answers whether Google took its key back. */
    async erase() {
      const { google } = await ask('/api/erase', {});
      await this.leave(false);
      return google;
    },
    async leave(clean) {
      clearTimeout(timer);
      store.setSyncState(null);
      if (clean) store.clear('mine');
      const book = await journal().catch(() => null);
      const album = await photos().catch(() => null);
      const training = await gym().catch(() => null);
      // Not while another tab is taking in what is online, or it would write it back.
      await alone(async () => {
        await (clean ? book?.clear() : book?.leave());
        await (clean ? album?.clear() : album?.leave());
        await (clean ? training?.clear() : training?.leave());
      });
      set('out');
    },
  };
}
