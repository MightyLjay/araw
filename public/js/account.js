// Saving your day online, when Araw runs with its server. Without one, none of this does anything
// and your day stays in this browser.
import { keyOf } from './dates.js';
import * as store from './store.js';
import { again, note, sameDay, take, together, unsent } from './sync.js';

const SOON = 700; // waits this long after a change, so quick ones go together
const AGAIN = 30000; // how often to look for changes from your other devices
const LONG = 80 * 864e5; // the server forgets deletions after 90 days, so read everything after that

class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
async function ask(path, body) {
  const response = await fetch(path, {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
    ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 60000 }),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Refused(response.status, answer?.error ?? "Araw's server can't be reached right now.");
  return answer;
}

export const signInPage = (view, again) => `/api/google/start?back=${view}${again ? '&ask' : ''}`;
export const googlePass = () => ask('/api/google/pass');

/** onDay(state): your day changed on another device. onChange(): the sign-in or saving changed. */
export function createAccount({ onDay, onChange }) {
  let state = 'unknown'; // unknown, none (no server), out, in
  let trouble = ''; // why the last try didn't save
  let last = 0;
  let timer;
  let asked = null;
  let running = null;

  const kept = () => ({ seq: 0, at: 0, items: {}, ...store.syncState() });
  const today = () => store.load('mine', keyOf());
  const set = (next) => { if (next === state) return; state = next; onChange(); };

  /** Notes what is different in the saved day. Read from storage, so another tab's changes count too. */
  function catchUp() {
    const mine = kept();
    // With nothing saved here there is nothing to compare, and it must not look like you deleted it all.
    if (store.has('mine')) mine.items = note(mine.items, today(), Date.now()); else mine.seq = 0;
    return mine;
  }

  async function exchange() {
    const mine = catchUp();
    const whole = !mine.seq || Date.now() - mine.at > LONG;
    const sent = unsent(mine.items).slice(0, 1500);
    store.setSyncState(mine);
    const answer = await ask('/api/sync', { since: whole ? 0 : mine.seq, items: sent, now: Date.now() });
    const after = catchUp(); // you may have changed something while it was on its way
    if (mine.era && mine.era !== answer.era) { // everything online was deleted since, so start over from what is here
      store.setSyncState({ ...after, era: answer.era, seq: 0, items: again(after.items) });
      return exchange();
    }
    const items = take(after.items, sent, answer.items, whole);
    const day = together(items, keyOf());
    store.setSyncState({ era: answer.era, seq: answer.seq, at: Date.now(), items });
    if (!store.has('mine') || !sameDay(day, today())) { store.save('mine', day); onDay(day); }
    if (unsent(items).length) later();
  }

  function sync() {
    if (state !== 'in') return Promise.resolve();
    clearTimeout(timer);
    // One tab at a time, and one turn at a time in this tab.
    const turn = () => (navigator.locks ? navigator.locks.request('araw-sync', exchange) : exchange());
    running = (running ?? Promise.resolve()).then(turn).then(() => { trouble = ''; }, (error) => {
      if (error.status === 401) return set('out');
      trouble = error instanceof Refused ? error.message : "You're offline, or Araw's server can't be reached.";
    }).then(() => { last = Date.now(); onChange(); });
    return running;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, SOON); };

  return {
    get state() { return state; },
    get trouble() { return trouble; },
    get waiting() { return unsent(catchUp().items).length; },

    /** Asks once whether there is a server and whether you're signed in to it. */
    check() {
      asked ??= ask('/api/me').then((me) => {
        if (me.google) store.setSetting('google', true);
        set(!me.server ? 'none' : me.in ? 'in' : 'out');
        return sync();
      }).catch(() => {
        // Nothing answered. If this browser has saved online before, that is a bad connection, so try again later.
        if (store.syncState()) { asked = null; trouble = "You're offline, or Araw's server can't be reached."; onChange(); } else set('none');
      });
      return asked;
    },
    changed() { if (state === 'in') later(); },
    /** Sends what is waiting right away, because the page is being put away. */
    hurry() { if (state === 'in' && unsent(catchUp().items).length) sync(); },
    /** Called often. Looks for news now and then. */
    tick() { if (state === 'unknown') this.check(); else if (Date.now() - last > AGAIN) sync(); },
    sync,

    /** Signs this browser out. Your day leaves it only once it is safely saved. */
    async signOut() {
      await sync();
      if (state === 'in' && (trouble || unsent(catchUp().items).length)) throw new Error(`Some changes aren't saved online yet, so you're still signed in. ${trouble}`.trim());
      await ask('/api/signout', {});
      this.leave(true);
    },
    /** Deletes everything saved online. This browser keeps its copy. */
    async erase() {
      await ask('/api/erase', {});
      this.leave(false);
    },
    leave(clean) {
      clearTimeout(timer);
      store.setSyncState(null);
      if (clean) store.clear('mine');
      set('out');
    },
  };
}
