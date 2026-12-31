// One task, and a sun that crosses the whole sky in the time you give it.
import { $, h } from './dom.js';
import { clock, shortDuration } from './time.js';

const KEY = 'araw.focus.v1';
const LENGTHS = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120];
const FAST = 9000; // how long the rest takes when it is fast forwarded

/* ---------- the clock: plain values, so a sleeping tab or a reload can't make it wrong ---------- */

export const begin = (task, minutes, at) => ({ id: task.id, title: task.title, total: minutes * 60000, spent: 0, since: at, speed: 1 });
export const spent = (run, at) => Math.min(run.total, run.spent + (run.since == null ? 0 : Math.max(0, at - run.since) * run.speed));
export const pause = (run, at) => ({ ...run, spent: spent(run, at), since: null, speed: 1 });
export const resume = (run, at) => ({ ...run, since: at, speed: 1 });
export const hurry = (run, at) => ({ ...run, spent: spent(run, at), since: at, speed: Math.max(1, (run.total - spent(run, at)) / FAST) });

/** 1:29:59, 24:10 or 0:07. It rounds up, so it only says 0:00 when the time is really up. */
export function countdown(ms) {
  const s = Math.ceil(ms / 1000);
  const two = (n) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

/** The lengths to choose from, with the task's own among them. */
export const lengths = (minutes) => [...new Set([...LENGTHS, minutes])].sort((a, b) => a - b);

function remember(value) {
  try {
    if (value) sessionStorage.setItem(KEY, JSON.stringify(value)); else sessionStorage.removeItem(KEY);
  } catch { /* it still runs, it just won't survive a reload */ }
}
function remembered() {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; }
}

/* ---------- the screen ---------- */

/**
 * act: mode(), now() in minutes, tasks() that are open with the best one to start first, enter() and leave() for
 * the page around it, paint(share of the sky crossed, how far into the night), still() for
 * reduced motion, and done(task).
 */
export function createFocus(act) {
  let state = null; // null, 'ready', 'on', 'paused' or 'over'
  let run = null;
  let timer = 0;
  let dusk = 0; // when the sun went down, for the change to night
  const buttons = { start: 'ready', pause: 'on', more: 'over', on: 'paused', done: 'on paused over', fast: 'on', leave: 'ready on paused over' };

  const shown = () => (state === 'ready' ? 0 : spent(run, Date.now()) / run.total);
  function paint() {
    const night = state !== 'over' ? 0 : act.still() ? 1 : Math.min(1, (Date.now() - dusk) / 2600);
    act.paint(shown(), night);
    const minutes = Number($('focus-minutes').value);
    $('sun-time').textContent = countdown(state === 'ready' ? minutes * 60000 : run.total - spent(run, Date.now()));
    return night;
  }

  function beat() {
    clearTimeout(timer);
    if (!state) return;
    const now = Date.now();
    if (state === 'on' && spent(run, now) >= run.total) return over();
    const night = paint();
    if (state !== 'ready') {
      const left = countdown(run.total - spent(run, now));
      $('focus-left').textContent = `${left} left`;
      document.title = api.title;
    }
    const quick = !act.still() && ((state === 'on' && run.speed > 1) || (state === 'over' && night < 1));
    if (quick) timer = setTimeout(() => requestAnimationFrame(beat), 0);
    else if (state === 'on') timer = setTimeout(beat, 1000 - (spent(run, now) % 1000) + 5);
  }

  /** Shows a state. `moved` is whether you pressed something, so the keyboard can go to the next button. */
  function show(next, moved = true) {
    state = next;
    const now = Date.now();
    $('focus').dataset.state = state;
    $('focus-pick').hidden = state !== 'ready';
    for (const [name, states] of Object.entries(buttons)) $(`focus-${name}`).hidden = !states.split(' ').includes(state) || (name === 'fast' && act.mode() !== 'sample');
    $('focus-kicker').textContent = { ready: 'Focus on one thing', on: 'Working on', paused: 'Paused', over: "Time's up" }[state];
    $('focus-title').textContent = { ready: 'When the sun sets, your time is up.', over: 'The sun is down. Did you finish?' }[state] ?? run.title;
    const end = act.now() + (run ? (run.total - spent(run, now)) / 60000 : 0);
    $('focus-note').textContent = state === 'on' && run.speed === 1 ? `Until ${clock(Math.round(end) % 1440)}.` : state === 'on' ? 'Fast forward.' : state === 'paused' ? 'The sun waits for you.' : state === 'over' ? run.title : '';
    $('focus-done').textContent = state === 'over' ? 'Yes, tick it off' : 'Finished';
    $('focus-leave').textContent = state === 'over' ? 'Not yet' : state === 'ready' ? 'Back' : 'Stop';
    remember(state === 'on' || state === 'paused' ? { mode: act.mode(), run } : null);
    beat();
    if (moved) [...$('focus').querySelectorAll('select, button')].find((el) => el.offsetParent)?.focus({ preventScroll: true });
    else $('focus-title').focus({ preventScroll: true });
  }

  function over() {
    run = pause(run, Date.now());
    dusk = Date.now();
    show('over', false);
  }

  function ready(id) {
    const tasks = act.tasks();
    const pick = $('focus-task');
    pick.replaceChildren(...tasks.map((t) => h('option', { value: t.id }, t.title)));
    pick.value = tasks.some((t) => t.id === id) ? id : tasks[0].id;
    chosen();
  }
  function chosen() {
    const task = act.tasks().find((t) => t.id === $('focus-task').value);
    if (!task) return;
    $('focus-minutes').replaceChildren(...lengths(task.minutes).map((m) => h('option', { value: String(m) }, shortDuration(m))));
    $('focus-minutes').value = String(task.minutes);
    if (state === 'ready') paint();
  }

  const press = (name, does) => $(`focus-${name}`).addEventListener('click', does);
  $('focus-task').addEventListener('change', chosen);
  $('focus-minutes').addEventListener('change', () => paint());
  press('start', () => {
    const task = act.tasks().find((t) => t.id === $('focus-task').value);
    if (!task) return api.close(); // ticked off or deleted in another tab
    run = begin(task, Number($('focus-minutes').value), Date.now());
    show('on');
  });
  press('pause', () => { run = pause(run, Date.now()); show('paused'); });
  press('on', () => { run = resume(run, Date.now()); show('on'); });
  press('fast', () => { if (act.still()) { run = { ...run, spent: run.total }; over(); } else { run = hurry(run, Date.now()); show('on'); $('focus-fast').hidden = true; } });
  press('more', () => { run = begin(run, 10, Date.now()); show('on'); });
  press('done', () => { const { id } = run; api.close(); act.done(id); });
  press('leave', () => api.close());
  addEventListener('keydown', (e) => {
    if (!state || e.key !== 'Escape' || e.defaultPrevented) return;
    // Escape never throws away time you have spent: it pauses first.
    if (state === 'on') $('focus-pause').click(); else api.close();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(); });

  function enter() {
    document.body.classList.add('focusing');
    act.enter();
  }
  const api = {
    get on() { return state !== null; },
    get title() { return state === 'over' ? "Time's up | Araw" : state === 'ready' || !run ? 'Focus | Araw' : `${countdown(run.total - spent(run, Date.now()))} ${run.title}`; },
    paint,
    open(id) {
      if (state || !act.tasks().length || document.querySelector('dialog[open]')) return;
      run = null;
      state = 'ready';
      enter();
      ready(id);
      show('ready');
    },
    /** Goes on where a reload left it. */
    back() {
      const kept = remembered();
      if (!kept?.run || kept.mode !== act.mode() || spent(kept.run, Date.now()) >= kept.run.total || !act.tasks().some((t) => t.id === kept.run.id)) return remember(null);
      run = kept.run.speed > 1 ? resume(pause(kept.run, Date.now()), Date.now()) : kept.run;
      state = 'on';
      enter();
      show(run.since == null ? 'paused' : 'on', false);
    },
    close() {
      if (!state) return;
      state = null;
      run = null;
      clearTimeout(timer);
      remember(null);
      document.body.classList.remove('focusing');
      act.leave();
    },
  };
  return api;
}
