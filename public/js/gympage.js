// The Gym page. It opens the gym that belongs to the open day, your own or the sample's, puts the sky over it, and
// hands the rest to the part that draws it: gym-app/, which is built from the gym/ folder.
import { createAccount } from './account.js';
import { keyOf, nearName, shift, weekStart } from './dates.js';
import { $, h } from './dom.js';
import { gymOf } from './gym.js';
import { keepForLater } from './offline.js';
import { sky } from './sky.js';
import * as store from './store.js';
import { at, clock } from './time.js';
import { toast } from './toast.js';

const own = store.setting('mode') === 'mine';
const tuesday = shift(weekStart(keyOf()), 1); // the sample is always this week's Tuesday, at 7:40 in the morning
const [y, m, d] = tuesday.split('-').map(Number);
const ahead = own ? 0 : new Date(y, m - 1, d, 7, 40).getTime() - Date.now();
const now = () => Date.now() + ahead;

/** The same sky as over the rest of Araw. */
function paintSky() {
  const time = new Date(now());
  const s = sky(at(time.getHours(), time.getMinutes()));
  const root = document.documentElement.style;
  for (const name of ['top', 'middle', 'haze', 'horizon']) root.setProperty(`--sky-${name}`, s[name]);
  root.setProperty('--water', s.deep);
  document.body.toggleAttribute('data-night', s.night);
}
paintSky();
setInterval(paintSky, 60000);
$('made-up').hidden = own;

const listeners = new Set();
let gym = null;
let asked = false;
const account = own && createAccount({ gym: async () => gym, onDay() {}, onChange: tellWhere });

/** Where the gym is saved, in the words of the rest of Araw. */
function where() {
  if (!own) return 'What you change here stays in this browser.';
  if (!gym.lasts) return "This browser can't save anything, so what you log is gone when you close the page.";
  if (account.state !== 'in') return account.state === 'unknown' && store.setting('google') ? 'Saved in this browser. It goes online once there is a connection.' : 'Saved in this browser only.';
  return gym.book.waiting ? `Saved in this browser, and not online yet.${account.trouble ? ` ${account.trouble}` : ''}` : 'Saved online.';
}
function tellWhere() { if (gym) $('gym-where').textContent = where(); }

/** The next time the gym is on your to-do list, as the rest of Araw last saw it. Gone once you logged that day. */
function tellNext() {
  const next = store.setting('nextWorkout');
  const today = own ? keyOf() : tuesday;
  const day = store.load(own ? 'mine' : 'sample', today);
  const coming = next?.mode === (own ? 'mine' : 'sample') && next.date >= today && !day.done[next.id] && day.tasks.some((t) => t.id === next.id)
    && !gym.data.workouts.some((w) => keyOf(new Date(w.start)) === next.date);
  $('gym-next').hidden = !coming;
  if (coming) $('gym-next').textContent = `Planned for ${nearName(next.date, today)}${next.start == null ? '' : `, ${clock(next.start)}`}`;
}

async function open() {
  if (own) await store.open();
  gym = await gymOf(own ? 'mine' : 'sample', {
    tuesday, now,
    hear() { for (const listener of listeners) listener(); tellWhere(); if (gym) tellNext(); },
    wrote() {
      if (!own) return;
      account.wrote();
      if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); } // so the browser doesn't clear it to make room
    },
  });
  // On a device that hasn't read your gym yet, it comes first. But not for long, as you may be waiting to start.
  if (own && !gym.book.online && !gym.data.workouts.length && store.syncState()?.seq) await Promise.race([account.check(), new Promise((done) => setTimeout(done, 4000))]);
  const app = await import('../gym-app/gym.js');
  app.open($('gym'), {
    store: gym, now, toast, where,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    places: { tabs: $('gym-tabs'), actions: $('gym-actions') },
  });
  tellWhere();
  tellNext();
  store.setSetting('gym', true); // from now on its files are kept up to date for when there is no connection
  if (!own) return;
  await account.check();
  setInterval(() => account.tick(), 5000);
  addEventListener('online', () => account.sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') account.hurry(); else account.tick(); });
}

// Pressing Back can bring this page back just as it was left, with a workout that is long finished.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

open().catch((error) => {
  console.error(error);
  $('gym').replaceChildren(h('div', { class: 'gym-wait' }, h('div', { role: 'alert' }, h('p', {}, "The gym couldn't open. Check your connection and try again. What you logged is still here."),
    h('button', { type: 'button', class: 'ghost', onclick: () => location.reload() }, 'Try again'))));
});
keepForLater({ gym: true });
