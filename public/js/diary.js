// The journal's place in the page. It writes down each day while it goes on, so any day can be opened later.
import { openJournal } from './journal.js';
import { eventsOn, fillIn, recordOf, weatherOf } from './record.js';

const SOON = 400; // quick changes are written down together

/**
 * act: mode(), today() for its date, shelf() for where things are kept, day() for what recordOf() needs,
 * past() for what fillIn() needs or null while that isn't known, changed(keys) and wrote() after a change.
 */
export async function createDiary(act) {
  const shelf = await act.shelf();
  const book = await openJournal({ shelf, hear: (keys) => act.changed(keys) });
  let timer;
  let seen = ''; // the day as this browser last saw it
  let filled = '';

  const save = (key, value) => { const saved = book.put(key, value); act.wrote(); return saved; };

  /** Writes down today, when something in it changed here. What another device changed is left alone. */
  function writeDown() {
    if (act.mode() !== 'mine') return;
    const date = act.today();
    const day = act.day();
    const now = JSON.stringify([date, recordOf({ ...day, now: 0 })]);
    if (now !== seen) { seen = now; save(`day/${date}`, recordOf(day, book.get(`day/${date}`))); }
    fill();
  }
  /** The days before this one, from what is still known about them. */
  function fill() {
    const past = act.past();
    if (!past || past.known === filled) return;
    filled = past.known;
    for (const [date, day] of Object.entries(fillIn({ ...past, today: act.today(), days: (d) => book.get(`day/${d}`) }))) save(`day/${date}`, day);
  }

  return {
    book,
    /** Something in today changed. */
    remember() { clearTimeout(timer); timer = setTimeout(writeDown, SOON); },
    writeDown,
    eventsOn, weatherOf,
  };
}
