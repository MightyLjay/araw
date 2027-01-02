import * as sample from './data.js';
import { briefing, inboxBriefing, isOver, plain, waiting } from './briefing.js';
import { createCalendar, FIRST } from './calendar.js';
import { daysBetween, keyOf, nearName, say, shift, weekStart } from './dates.js';
import { $, closeBeside, fill, h, plainNote } from './dom.js';
import { createEditor } from './editor.js';
import { createEvening } from './evening.js';
import { createFocus } from './focus.js';
import { allDayOn, applied, onDay } from './events.js';
import { byUrgency, findSlot, lasting, overlapping, planDay, planned } from './planner.js';
import { asTask, parse } from './parse.js';
import { reading } from './reading.js';
import { isTraining, timeIn } from './find.js';
import { createFinder } from './finder.js';
import { thingsFrom } from './things.js';
import { createAccount, googlePass, signInPage } from './account.js';
import * as google from './google.js';
import { createMine } from './mine.js';
import { createRuler } from './hold.js';
import { hideToast, listen, toast } from './toast.js';
import { keepForLater } from './offline.js';
import { short as shorter } from './progress.js';
import { createProjects } from './projects.js';
import { createScene } from './scene.js';
import { sky } from './sky.js';
import * as store from './store.js';
import { DAY_END, DAY_START, clamp, clock, percent, shortDuration, SPAN } from './time.js';
import { createTour, typeOut } from './tour.js';
import { cloudAt } from './weather.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Can be before 6 am or after 11 pm. The moon then waits at the end of the timeline.
const clockNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

// Coming back from Google's sign-in, the address says how it went.
const cameBack = new URLSearchParams(location.search).get('signin');
if (cameBack) {
  history.replaceState(null, '', location.pathname + location.hash);
  store.setSetting('mode', 'mine');
}

// The page opens on the sample day. "mine" is your own day, once you've chosen it.
let mode = store.setting('mode') === 'mine' ? 'mine' : 'sample';
let date = keyOf();
const tuesday = shift(weekStart(date), 1); // the sample is always this week's Tuesday
const sampleDay = { ...sample, calendar: sample.calendar(tuesday), days: sample.forecast(tuesday) };
const todayKey = () => (mode === 'mine' ? date : tuesday);

const fetched = new Set();
/** A to-do that another device put on your Google Calendar. Its time is known there, so read that now and not in ten minutes. */
function fetchTimes() {
  const late = today().tasks.filter((t) => t.wish && !t.at && !t.missed && t.dueDate >= todayKey() && !saved.done[t.id] && !fetched.has(t.id));
  if (!late.length || !mine.usesGoogle || mine.status !== 'on') return; // or else it is being read already
  for (const t of late) fetched.add(t.id); // once: it can also have been taken off the calendar
  mine.refresh(true);
}

let reached = false;
let was = ''; // the account's state before the last change
const account = createAccount({
  // Another device changed your day. An Undo from before that would take its change away again.
  onDay(day) { if (mode !== 'mine') return; hideToast(); saved = day; stale(); render(); holdHeight(); fetchTimes(); },
  onCity: () => mine.followCity(),
  onChange() {
    if (was === 'in' && account.state === 'out') projects.leave(); // also when this happened on another device
    was = account.state;
    if (mode !== 'mine') return;
    const back = account.state === 'in' && !account.trouble;
    if (back && !reached && ['failed', 'off'].includes(mine.status)) mine.refresh(true); // the connection is back
    reached = back;
    if (account.state === 'out' && mine.served && mine.status === 'on') mine.lapse(); // signed out from another device
    drawSettings();
    drawNotice();
    dayPage?.told();
  },
  async journal() { const { book, safe } = await openDiary('mine'); dayPage?.save(); await safe.kept(); return book; },
  photos: async () => (await openDiary('mine')).photos,
  gym: async () => (await openGym('mine')).store,
});
google.useServer({
  on: () => account.state !== 'none',
  async pass() {
    if (account.state === 'unknown' && !store.setting('google')) return null;
    if (account.state === 'unknown') throw new Error("You're offline, or Araw's server can't be reached.");
    if (account.state !== 'in') return null;
    return googlePass().catch((error) => { if ([401, 409].includes(error.status)) return null; throw error; });
  },
  go: (again) => location.assign(signInPage(view, again)),
});
const mine = createMine(refreshed, account);
if (mode === 'mine') await store.open(); // the sample doesn't have to wait for it
let source = mode === 'mine' ? mine.source() : sampleDay;
let saved = store.load(mode, todayKey());
let now = mode === 'mine' ? clockNow() : sample.opensAt;
let follow = mode === 'mine'; // the sun keeps up with the real clock until you move it
let glance = 0; // on your own day the sun goes back by itself once you let go of it
/** The time it really is, which moving your sun doesn't change. The sample has no other time than its sun. */
const realNow = () => (mode === 'mine' ? clockNow() : now);
let inboxTab = 'answer';
const VIEWS = { today: 'Today', calendar: 'Calendar', inbox: 'Inbox', projects: 'Projects' };
/** Besides the four sections, any day has a page of its own, such as "#day-2026-12-28", and so do "#week-2026-12-28" and "#month-2026-12". */
function placeIn(hash) {
  const [, span, found] = hash.match(/^#(?:(day|week)-(?=\d{4}-\d\d-\d\d$)|month-(?=\d{4}-\d\d$))([\d-]+)$/) ?? [];
  if (!found) return Object.hasOwn(VIEWS, hash.slice(1)) ? { view: hash.slice(1) } : null;
  const day = span ? found : `${found}-01`;
  return shift(day, 0) !== day || day > '9900' ? null : { view: span === 'day' ? 'day' : 'back', day, span: span ?? 'month' };
}
const addressOf = (span, day) => `#${span}-${span === 'month' ? day.slice(0, 7) : day}`;
let { view, day: shownDay = todayKey(), span: shownSpan = 'day' } = placeIn(location.hash) ?? { view: 'today' }; // one section at a time, so the page stays calm
const openEmails = new Set();
let atHand = null; // the email beside the list, on a wide screen
let renaming = null; // the to-do being edited, and what has been typed so far: { id, text }

/* ---------- small helpers ---------- */

let version = 0; // goes up whenever the calendar has to be drawn again
let everything = null;
const all = () => (everything ??= applied(source.calendar, saved));
const stale = () => { everything = null; version++; diary?.remember(); linkSoon(); };

let diary = null; // the journal of the open mode, once it is here
const gyms = {}; // what the Gym page saved, of each mode
let gym = null; // and of the open one, once it is here
let refused = ''; // why signing out had to wait, until you close the settings
let dayPage = null; // and its page of one day
let backPage = null; // and the one that looks back
const diaries = {};
let lastDay = mode === 'mine' ? store.last() : null; // the last day that was saved, before today takes its place

/** A task with its deadline and its place on the calendar, as they stand today. */
function asOfToday(task, booked) {
  const today = todayKey();
  const { dueDate, dueTime } = task;
  const when = !dueDate ? {} : dueDate <= today ? { due: (dueDate === today && dueTime) || 1439 } : { dueDay: nearName(dueDate, today), rank: daysBetween(today, dueDate) };
  const at = booked.get(task.id);
  const missed = at && !at.allDay && at.date === today && at.end <= now;
  return { ...task, ...when, at: missed ? undefined : at, missed: missed ? at : undefined };
}

const timeOf = (e) => `${e.date === todayKey() ? '' : `${say(e.date, daysBetween(todayKey(), e.date) < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' })} `}${e.allDay ? 'all day' : clock(e.start)}`;
/** When each project step is on the calendar next. One that is over can be scheduled again. */
function bookedSteps() {
  const day = todayKey();
  const ahead = all().filter((e) => e.task?.includes('/') && (e.allDay ? (e.last ?? e.date) >= day : e.date > day || (e.date === day && e.end > now)));
  return Object.fromEntries(ahead.sort((a, b) => b.date.localeCompare(a.date) || (b.start ?? 0) - (a.start ?? 0)).map((e) => [e.task, timeOf(e)]));
}

function today() {
  const day = todayKey();
  // A task can be on the calendar more than once. The next time counts, or else the one that was missed today.
  const over = (e) => !e.allDay && e.date === day && e.end <= now;
  const booked = new Map(all().filter((e) => e.task && (e.last ?? e.date) >= day)
    .sort((a, b) => over(b) - over(a) || b.date.localeCompare(a.date) || (b.start ?? 0) - (a.start ?? 0)).map((e) => [e.task, e]));
  const next = onDay(all(), shift(day, 1)).find((e) => e.whole.date > day);
  return {
    now,
    events: onDay(all(), day),
    allDay: allDayOn(all(), day),
    tasks: [...source.tasks, ...saved.tasks].map((t) => asOfToday(t, booked)),
    emails: source.emails,
    done: saved.done,
    answered: saved.answered,
    plan: saved.plan,
    rains: source.rains,
    dry: source.dry,
    blind: blind(),
    tomorrow: next && { time: next.start, text: next.title },
    sunset: light(day).sunset ?? 18 * 60,
  };
}
const SIGN_IN = [{ ref: 'google', id: 'sign-in', text: 'Sign in to Google' }, ' to see today.'];
/** What to say in place of "nothing on the calendar" when your calendar isn't here to look at. */
const blind = () => (usesGoogle() && !mine.hasEvents ? {
  loading: ['Reading your calendar…'], asking: SIGN_IN, expired: SIGN_IN, failed: ["Your calendar isn't loaded."],
}[mine.status] : undefined);
const light = (day) => source.days[day] ?? { sunrise: source.sunrise, sunset: source.sunset, rains: day === todayKey() ? source.rains : [] };

let changes = 0; // how many so far, to tell whether something was changed since
let safe = Promise.resolve(true); // whether the last change was really saved
/** Keeps your day in this browser, and online if you're signed in. */
function keep() {
  changes++;
  safe = store.save(mode, saved);
  if (mode === 'mine') account.changed();
}

/** Resolves to whether it was saved. A browser that never saves anything is no reason to refuse a change. */
function change(update) {
  if (mode === 'mine' && date !== keyOf()) newDate(); // just after midnight this belongs to the new day
  hideToast(); // its Undo would also throw away this newer change
  update(saved);
  keep();
  stale();
  render();
  holdHeight();
  return safe.then((ok) => ok || store.problem() === 'refused');
}
/** Says what was done, once it is saved. If it couldn't be, the notice at the bottom says so instead. */
async function done(message, undo) {
  const turn = changes;
  if ((await safe || store.problem() === 'refused') && turn === changes) toast(message, undo);
}

/** Something isn't saved. This stays on screen until it is. */
function drawUnsaved() {
  const why = store.problem();
  $('unsaved').hidden = !why;
  $('unsaved').firstElementChild.textContent = {
    full: "Your last change isn't saved. This browser has no room left for Araw. Make some room on this device, then try again.",
    refused: "This browser doesn't let Araw save anything, so what you change lasts until you close this page.",
    stuck: "Araw can't open what this browser saved. It is still there. Close your other Araw tabs, then reload this page.",
  }[why] ?? '';
  $('try-saving').textContent = { full: 'Try again', refused: 'OK', stuck: 'Reload' }[why] ?? '';
  if (why) $('toast').style.setProperty('--unsaved', `${$('unsaved').offsetHeight}px`); // messages come above it
}
store.onProblem(drawUnsaved);
$('try-saving').addEventListener('click', async () => {
  const why = store.problem();
  if (why === 'stuck') return location.reload();
  if (why === 'refused') { $('unsaved').hidden = true; return; }
  if (await store.retry(mode, saved)) toast('Everything is saved');
});

listen();
/** Remembers the current state so a change can be undone. */
function undoable() {
  const before = structuredClone(saved);
  return () => { saved = before; keep(); stale(); render(); holdHeight(); };
}

/* ---------- the journal ---------- */

/** What goes into the record of today, see record.js. */
function dayToRemember() {
  const { tasks, done, plan } = today();
  const day = todayKey();
  const steps = Object.entries(saved.projects).filter(([key, step]) => key.includes('/') && step.done && step.on === day).map(([key, step]) => ({ id: `step/${key}`, title: step.text }));
  return { tasks, done, plan, steps, now: mode !== 'mine' ? now : date === keyOf() ? clockNow() : 1439, events: blind() ? undefined : diary.eventsOn(all(), day), own: diary.eventsOn(saved.events, day), weather: diary.weatherOf(light(day)) };
}
/** What is still known about the days before. */
function pastToFillIn() {
  if (account.state === 'in' && !diary.book.online) return null; // another device may have written them down already
  const { items = {} } = store.syncState() ?? {};
  const reach = Array.from({ length: 31 }, (_, i) => shift(date, -i)).filter((day) => !usesGoogle() || mine.covers(day));
  return {
    known: JSON.stringify([date, reach.length, reach.at(-1), mine.weatherState, Object.keys(items).filter((key) => /^(done|plan)/.test(key)).length]),
    items, last: lastDay,
    events: (day) => (reach.includes(day) ? diary.eventsOn(all(), day) : undefined),
    light: (day) => source.days[day],
  };
}
/** Whether the calendar as it is now covers a day, so an empty one really was empty. */
const calendarHas = (day) => !usesGoogle() || (mine.hasEvents && mine.covers(day));
/** Gets the journal. Your own day needs it from the start, and the sample only once you look for it. */
function openDiary(of = mode) {
  diaries[of] ??= import('./diary.js').then(({ createDiary }) => createDiary({
    of, mode: () => mode, today: () => (of === 'mine' ? date : tuesday), shelf: store.open,
    day: dayToRemember, past: pastToFillIn, signedIn: () => account.state === 'in',
    about: (day) => ({ events: calendarHas(day) ? diary.eventsOn(all(), day) : undefined, light: source.days[day] }),
    changed(keys) { if (mode !== of) return; if (keys.some((key) => !key.startsWith('day/')) || !keys.length) version++; if (diary) { render(); lockSettings?.draw(); } },
    wrote() { if (of === 'mine') account.wrote(); },
    forPage: {
      today: todayKey, now: () => now, record: (day) => diary.record(day), entry: (day) => diary.entry(day), write: (...page) => diary.write(...page),
      light: (day, weather) => ({ ...CLEAR, ...light(day), rains: [], ...source.days[day], ...weather }),
      go: (by) => openDay(by ? shift(shownDay, by) : todayKey(), true), gym: gymLine,
      where: () => (mode !== 'mine' || account.state !== 'in' ? 'Saved in this browser.' : account.waiting ? 'Saved.' : 'Saved online.'),
      before: (day) => diary.before(day), open: (day) => openDay(day),
      habits: () => diary.habits(), putHabit: (id, habit) => diary.putHabit(id, habit), ticked: tickSame, habitUsed: (id) => diary.habitUsed(id),
      said: toast, diary: () => diary, photos: () => diary.photos, safe: () => diary.safe, forgot: forgotten,
    },
    forBack: {
      today: todayKey, now: () => now, first: () => FIRST, record: (day) => diary.record(day), entry: (day) => diary.entry(day), habits: () => diary.habits(), photos: () => diary.photos, safe: () => diary.safe, forgot: forgotten,
      open: (day) => openDay(day), go: (span, day) => openBack(span, day, true), trained: (day) => gymDay(day)?.workouts.length ?? 0,
    },
  })).catch((error) => { delete diaries[of]; throw error; });
  openGym(of).catch(noGym);
  return diaries[of].then((opened) => {
    if (mode !== of || diary === opened) return opened;
    diary = opened;
    opened.book.onFlush(() => dayPage?.save());
    opened.remember();
    if (of === 'mine') opened.page().then((page) => { dayPage ??= page; render(); }).catch(() => {}); // for today's habits, and so it is there without a connection too
    version++;
    render();
    linkSoon(); // a workout may be waiting for its habit
    return opened;
  });
}

/* ---------- what the Gym page saved ---------- */

/** Gets it for the pages of the days, for the search and for one line on Today. The Gym page itself is gympage.js. */
function openGym(of = mode) {
  gyms[of] ??= Promise.all([import('./gym.js'), import('./links.js')]).then(async ([tools, links]) => {
    const opened = { ...tools, ...links, days: null };
    opened.store = await tools.gymOf(of, { tuesday, hear() { opened.days = opened.names = null; if (gym === opened) { render(); linkSoon(); } }, wrote() { if (of === 'mine') account.wrote(); } });
    return opened;
  }).catch((error) => { delete gyms[of]; throw error; });
  return gyms[of].then((opened) => { if (mode === of && gym !== opened) { gym = opened; render(); linkSoon(); } return opened; });
}
const noGym = (error) => console.warn(`The gym didn't open: ${error.message}`);
/** Your own day needs both from the start. The sample's journal waits until you look for it, and its gym until the rest is there. */
function openBooks() {
  if (mode === 'mine' || view === 'calendar') openDiary().catch(noDiary);
  else setTimeout(() => { if (mode === 'sample') openGym().catch(noGym); }, 1200);
}
/** What your workouts and routines are called, so a to-do with such a name is known to be a workout. */
const gymNames = () => (gym ? (gym.names ??= [...new Set([...gym.store.data.routines, ...gym.store.data.workouts].map((x) => x.name))]) : []);
const trains = (title) => isTraining(title, gymNames());
/** How long something usually takes, when you don't say so. */
const usual = (title) => (trains(title) ? gym?.usualWorkout(gym.store.data.workouts) ?? 60 : 30);
const gymDay = (day) => (gym ? (gym.days ??= gym.byDay(gym.store.data)).get(day) : undefined);
/** A day at the gym as { line, to }, or null if there was nothing. */
function gymLine(day) {
  const found = gymDay(day);
  return found ? { line: gym.lineOf(found), to: found.workouts.length ? `gym#history/${found.workouts.at(-1).id}` : 'gym' } : null;
}
/** The one line about it on Today: what you did today, or else your last workout. */
function drawGymLine() {
  const last = gym?.store.data.workouts.at(-1);
  const today = gymDay(todayKey());
  const line = !last || today?.workouts.length ? gymLine(todayKey())
    : { line: `Last workout: ${last.name}, ${nearName(keyOf(new Date(last.start)), todayKey())}. ${gym.lineOf({ weightKg: today?.weightKg })}`.trim(), to: 'gym#log' };
  $('today-gym').hidden = !line;
  if (line) { $('today-gym').lastElementChild.textContent = line.line; $('today-gym').href = line.to; }
}

let linking = 0;
/** After anything changed: a workout may finish a to-do, and the Gym page may have another one to look forward to. */
function linkSoon() { clearTimeout(linking); linking = setTimeout(link, 300); }
function link() {
  if (!gym || before || focus?.on) return; // not in the middle of the tour
  const { tasks, done: ticked } = today();
  const day = todayKey();
  const names = gymNames();
  const next = gym.nextTraining({ tasks, done: ticked, today: day, now: realNow(), names });
  const kept = next && { mode, ...next };
  if (JSON.stringify(kept) !== JSON.stringify(store.setting('nextWorkout'))) store.setSetting('nextWorkout', kept);
  const last = gymDay(day)?.workouts.at(-1);
  // Once for each workout, so a habit that you untick stays that way.
  if (last && diary && store.setting('counted') !== last.id && tickHabits(last.name, true)) store.setSetting('counted', last.id);
  const found = gym.finishedBy({ workouts: gym.store.data.workouts, tasks, done: ticked, today: day, names });
  if (!found) return;
  const { task, workout, day: on } = found;
  const mark = (s, over) => {
    const [was] = tasks.filter((t) => t.id === task.id).map(({ at, missed, due, dueDay, rank, ...t }) => t);
    s.tasks = s.tasks.some((t) => t.id === task.id) ? s.tasks.map((t) => (t.id === task.id ? { ...t, workout: workout.id } : t)) : [...s.tasks, { ...was, workout: workout.id }];
    delete s.done[task.id];
    if (over && on === day) s.done[task.id] = true;
    else if (over) s.tasks = s.tasks.filter((t) => t.id !== task.id); // it belongs to an earlier day, where the workout already is
  };
  change((s) => mark(s, true));
  done(`“${task.title}” is done: you logged ${workout.name}${on === day ? '' : ` ${nearName(on, day)}`}`, () => change((s) => mark(s, false)));
}
/** Your own journal and gym, which can still be on their way when you tick something. */
const both = () => (mode === 'mine' ? Promise.all([openDiary(), openGym()]).then(() => mode === 'mine') : Promise.resolve(false));
/** Ticks the habits that stand for the same thing, today. Returns a way to take that back, or nothing if there are none. */
function tickHabits(title, on) {
  if (!gym || !diary) {
    const later = both().then((ready) => (ready ? tickHabits(title, on) : undefined)).catch(() => {}); // told by whoever opened them
    return () => later.then((back) => back?.());
  }
  if (diary.safe.shutOn(todayKey())) return undefined;
  const ids = diary.habits().filter(([, habit]) => !habit.ended && gym.sameThing(habit.name, title, gymNames())).map(([id]) => id);
  if (!ids.length) return undefined;
  const put = (list, ticked) => {
    dayPage?.save();
    const was = diary.entry(todayKey());
    const habits = { ...was?.habits };
    for (const id of list) if (ticked) habits[id] = true; else delete habits[id];
    diary.write(todayKey(), { ...was, habits }, was);
  };
  const other = ids.filter((id) => Boolean(diary.entry(todayKey())?.habits?.[id]) !== on);
  if (other.length) put(other, on);
  return () => other.length && put(other, !on);
}
/** And the other way around: ticking a habit ticks the to-do of today with the same name. */
function tickSame(name, on) {
  if (!gym) { both().then((ready) => ready && tickSame(name, on)).catch(() => {}); return; }
  const day = todayKey();
  const { tasks, done: ticked } = today();
  const same = tasks.filter((t) => Boolean(ticked[t.id]) !== on && ((t.at ?? t.missed)?.date ?? t.dueDate ?? day) <= day && gym.sameThing(t.title, name, gymNames()));
  if (same.length) change((s) => { for (const t of same) if (on) s.done[t.id] = true; else delete s.done[t.id]; });
}

/** The lock on your journal, in the settings. */
let lockSettings = null;
async function drawLock() {
  if (mode !== 'mine') return;
  const [{ safe }, { createLockSettings }] = await Promise.all([openDiary('mine'), import('./lock.js')]);
  lockSettings ??= createLockSettings($('lock'), { safe: () => safe, flush: () => dayPage?.save() });
  lockSettings.draw();
}
async function forgotten() {
  $('open-about').click();
  await drawLock();
  lockSettings.forgot();
}
/** The rest of the page works without it. */
const noDiary = (error) => console.warn(`The journal didn't open: ${error.message}`);

/** Opens the page of a day. Turning to the next one doesn't fill up the Back button. */
function openDay(day, turning = false) { turnTo('day', 'day', day, turning); }
/** Looks back at the week or month that a day is in. */
function openBack(span, day, turning = false) { turnTo('back', span, day, turning); }
function turnTo(next, span, day, turning) {
  const address = addressOf(span, day);
  if (location.hash !== address) history[turning ? 'replaceState' : 'pushState'](null, '', address);
  arrive(next, day, span);
}
async function drawPage() {
  const kind = view;
  const show = () => (kind === 'day' ? dayPage.show(shownDay) : backPage.show(shownSpan, shownDay));
  if (diary && (kind === 'day' ? dayPage : backPage)) return show();
  try {
    const opened = await openDiary();
    if (kind === 'day') dayPage = await opened.page(); else backPage = await opened.back();
    if (view === kind) show();
  } catch (error) {
    console.warn(error);
    if (view === kind) { open('calendar'); toast("That page couldn't load. Check your connection and try again."); }
  }
}

/* ---------- sky and sun ---------- */

let size = null; // measured once, then again when the window changes
function measure() {
  const band = $('band');
  const track = $('track').getBoundingClientRect();
  const px = (name) => parseFloat(getComputedStyle(band).getPropertyValue(name));
  size = {
    width: band.clientWidth, height: $('scene').clientHeight || band.clientHeight,
    left: track.left - band.getBoundingClientRect().left, track: track.width,
    sea: $('boats').clientHeight, arc: band.clientHeight - $('boats').clientHeight, radius: px('--size') / 2,
  };
}

const scene = createScene($('scene'), { still: () => calm.matches, onLost: () => $('sky').classList.add('flat') });
$('sky').classList.toggle('flat', !scene);

const across = (t) => size.left + (percent(t) / 100) * size.track;

let focus = null; // made further down, and in charge of the sky while it is on
const CLEAR = { sunrise: sample.sunrise, sunset: sample.sunset, rains: [] };

/** Paints the sky at a minute of the day. With `crossing`, 0 to 1, the sun goes from edge to edge instead of along the hours. */
function paintSky(t, crossing = null) {
  if (focus?.on && crossing == null) return void focus.paint();
  if (!size) measure();
  const s = sky(t, crossing == null ? source : CLEAR);
  const x = crossing == null ? percent(t) : 4 + crossing * 92;
  // Height of the sun's centre above the horizon. It sinks fully out of sight at sunset.
  const high = s.altitude * (size.arc - size.radius - 14);
  const up = high - s.sunk * (size.radius + 8);

  const root = document.documentElement.style;
  root.setProperty('--sky-top', s.top);
  root.setProperty('--sky-middle', s.middle);
  root.setProperty('--sky-haze', s.haze);
  root.setProperty('--sky-horizon', s.horizon);
  root.setProperty('--water', s.deep);
  root.setProperty('--sun-x', x);
  root.setProperty('--sun-up', `${high.toFixed(2)}px`);
  root.setProperty('--stars', s.stars.toFixed(3));
  document.body.toggleAttribute('data-night', s.night);
  $('sun').classList.toggle('moon', s.moon);
  $('sun').classList.toggle('flip', x > (innerWidth < 700 ? 45 : 74));
  $('sun-time').textContent = clock(t);
  document.querySelector('meta[name="theme-color"]').content = s.top;

  const cloud = crossing == null ? cloudAt(source.rains, t) : null;
  const rain = cloud?.rain;
  $('rain').style.cssText = rain ? `left:${percent(rain.start)}%;width:${percent(rain.end) - percent(rain.start)}%;opacity:${cloud.opacity}` : 'display:none';
  const half = rain ? clamp((across(rain.end) - across(rain.start)) * 0.51, 26, size.arc * 0.62) : 60;

  const low = s.moon ? 0 : 1 - clamp(s.altitude / 0.5, 0, 1);
  if (size.width) scene?.set({
    boats: view === 'projects' ? projects.boats : [],
    ...size, ...s.paint, day: s.day, wet: s.wet,
    light: s.moon ? [0.80, 0.86, 1] : [1, 0.86 - 0.26 * low, 0.58 - 0.26 * low],
    sun: { x: size.left + (x / 100) * size.track, up, radius: size.radius, moon: s.moon, low, glint: (s.moon ? 0.5 : 1) * (1 - 0.75 * s.sunk) * (1 - 0.65 * s.wet) },
    cloud: {
      // Over a long spell of rain the cloud drifts along with the sun.
      x: !rain ? 0 : half * 2 >= across(rain.end) - across(rain.start) ? (across(rain.start) + across(rain.end)) / 2 : clamp(across(t), across(rain.start) + half, across(rain.end) - half),
      // On Today the cloud marks when it will rain. Out at sea it's only there while it does.
      up: size.arc * 0.66, half, opacity: view === 'projects' ? s.wet : cloud?.opacity ?? 0,
    },
  });
}

function setNow(t, { byHand = true } = {}) {
  clearTimeout(glance);
  now = clamp(Math.round(t / 5) * 5, DAY_START, DAY_END);
  if (byHand) { follow = false; stopPlaying(); $('hint').hidden = true; labelPlay(); }
  paintSky(now);
  render();
}

const minuteAt = (clientX) => {
  const box = $('track').getBoundingClientRect();
  return DAY_START + ((clientX - box.left) / box.width) * SPAN;
};

const GLANCE = 2000; // how long an hour stays once you let go
let glancing = false;
/** Moves the sun with a finger or the mouse. On your own day that is only a look at another hour. */
function look(t) {
  glancing = mode === 'mine';
  setNow(t);
  $('hint').hidden = !glancing;
  if (glancing) $('hint').textContent = now < clockNow() ? 'Looking back' : 'Looking ahead';
}
/** The sun returns to the real time. */
function glideBack() {
  const from = now;
  backToNow();
  if (calm.matches || focus?.on) return;
  const began = performance.now();
  const step = (time) => {
    if (!follow || playing || focus?.on) return;
    const k = clamp((time - began) / 500, 0, 1);
    paintSky(from + (now - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  step(began);
}

function setUpSun() {
  const band = $('band');
  const sun = $('sun');
  let drag = null; // { id, x, live }

  band.addEventListener('pointerdown', (e) => {
    if (e.button || view !== 'today' || e.target.closest('.event')) return;
    // On a touch screen this may be the start of a scroll, so wait and see.
    const live = e.pointerType === 'mouse' || Boolean(e.target.closest('.sun'));
    drag = { id: e.pointerId, x: e.clientX, live };
    if (live) {
      band.setPointerCapture(e.pointerId);
      band.classList.add('dragging');
      clearTimeout(glance);
      if (!e.target.closest('.sun')) look(minuteAt(e.clientX));
    }
  });
  band.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.live && Math.abs(e.clientX - drag.x) > 6) {
      drag.live = true;
      band.setPointerCapture(e.pointerId);
      band.classList.add('dragging');
    }
    if (drag.live) look(minuteAt(e.clientX));
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.live && e.type === 'pointerup') look(minuteAt(e.clientX));
    drag = null;
    if (glancing) glance = setTimeout(glideBack, GLANCE);
    band.classList.remove('dragging');
  };
  band.addEventListener('pointerup', end);
  band.addEventListener('pointercancel', end);

  sun.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 60, PageDown: -60 }[e.key];
    const target = step ? now + step : { Home: DAY_START, End: DAY_END }[e.key];
    if (target == null) return;
    e.preventDefault();
    setNow(target);
  });
}

function backToNow() {
  clearTimeout(glance);
  glancing = false;
  if (mode === 'mine') $('hint').hidden = true;
  follow = true;
  now = clockNow();
  labelPlay();
  paintSky(now);
  render();
}

let playing = null;
/** In your own day the button only shows while there is something to pause or to go back from. Search can still play the day. */
function labelPlay() {
  const idle = mode === 'mine' && (follow || glancing) && !playing;
  if (idle && document.activeElement === $('play')) $('sun').focus({ preventScroll: true }); // the keyboard doesn't lose its place
  $('play').hidden = idle;
  $('play').textContent = playing ? 'Pause' : mode === 'mine' ? 'Back to now' : 'Play the day';
}
labelPlay();
function stopPlaying() {
  if (!playing) return;
  cancelAnimationFrame(playing.frame);
  clearInterval(playing.timer);
  playing = null;
  labelPlay();
}

function play() {
  glancing = false;
  follow = false;
  const until = 22 * 60 + 30;
  const from = now >= until - 30 ? DAY_START : Math.max(now, DAY_START);
  $('hint').hidden = true;
  playing = {};
  labelPlay();
  if (calm.matches) {
    setNow(from, { byHand: false });
    playing.timer = setInterval(() => {
      if (now + 30 > until) return finale();
      setNow(now + 30, { byHand: false });
    }, 1500);
    return;
  }
  const began = performance.now();
  const step = (time) => {
    const t = from + Math.max(0, time - began) * (SPAN / 30000);
    if (t >= until) { setNow(until, { byHand: false }); return finale(); }
    if (Math.round(t / 5) * 5 !== now) setNow(t, { byHand: false });
    paintSky(t);
    playing.frame = requestAnimationFrame(step);
  };
  playing.frame = requestAnimationFrame(step);
}

/** The sample day ends with a look back at it. On your own day the evening hasn't happened yet, so the sun goes back. */
function finale() {
  stopPlaying();
  if (mode === 'sample') evening.open(); else glideBack();
}

/** The one entrance: the sun comes up to the time the page opens at. */
function sunrise() {
  $('hint').hidden = mode === 'mine';
  if (calm.matches || document.hidden || now < DAY_START) return paintSky(now);
  const opening = now;
  const from = Math.max(5 * 60 + 20, now - 150);
  const began = performance.now();
  $('hint').hidden = true;
  const step = (time) => {
    const k = clamp((time - began) / 2000, 0, 1);
    if (now !== opening || playing) return;
    paintSky(from + (now - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
    else $('hint').hidden = mode === 'mine';
  };
  requestAnimationFrame(step);
}

/* ---------- pointing at things ---------- */

let popWasOpen = false; // the click that closes the pop-up shouldn't also start an event
addEventListener('pointerdown', () => { popWasOpen = $('pop').matches(':popover-open'); }, true);

/** Opens an event beside its block, or beside the words that name it if it has none on the shore. */
function showEvent(id, from) {
  const event = all().find((e) => e.id === id);
  const block = document.querySelector(`.event[data-key="event-${CSS.escape(id)}"]`) ?? from;
  if (event && block) openEvent(event, block);
}

/** `away`: it was opened from somewhere else than the calendar. */
function openEvent(e, anchor, away = false) {
  const day = (key) => (key === todayKey() ? 'Today' : say(key, { weekday: 'short', month: 'short', day: 'numeric' }));
  const when = e.allDay ? `${day(e.date)}${e.last > e.date ? ` to ${day(e.last)}` : ''}, all day` : `${day(e.date)}, ${clock(e.start)} to ${e.end > 2880 ? `${day(shift(e.date, Math.floor(e.end / 1440)))}, ` : ''}${clock(e.end)}`;
  const task = e.task && today().tasks.find((t) => t.id === e.task);
  const step = saved.projects[e.task]; // one of your own steps of a project
  const gone = task ? saved.done[task.id] : step?.done;
  const trained = trains(e.title) && !e.allDay && e.date <= todayKey() ? gymLine(e.date)?.line : undefined;
  openPop(anchor, e.title, when, [e.place, plainNote(e.note), e.locked, gone && 'Done', trained], [
    (task || step?.text) && !gone && { label: 'Mark as done', run: () => (task ? finish(task) : finishStep(e.task)) },
    !trained && trains(e.title) && e.date === todayKey() && { label: 'Log workout', run: () => visitGym('gym#log') },
    away && e.date !== todayKey() && { label: 'Show in calendar', run: () => visit(e) },
  ].concat(e.locked ? [{ label: 'Open in Google Calendar', href: e.link }] : [
    { label: 'Edit', run: () => edit(e) },
    { label: e.series ? 'Delete this one' : 'Delete', run: () => remove(e) },
    e.series && { label: 'Delete them all', run: () => remove(e, true) },
  ]));
}

const openSlot = (s, anchor) => openPop(anchor, s.title, `${clock(s.start)} to ${clock(s.end)}`, [saved.done[s.id] ? 'Done' : 'Planned, not on your calendar yet.'], [
  !saved.done[s.id] && { label: 'Focus', run: () => focus.open(s.id) },
  !saved.done[s.id] && { label: 'Put on calendar', run: () => schedule(s, { date: todayKey(), start: s.start, end: s.end }) },
  { label: 'Take off the plan', run: () => unplan(s.id) },
]);

let popAt = 0;
function openPop(anchor, title, when, lines, actions = []) {
  const pop = $('pop');
  pop.replaceChildren(
    h('h3', {}, title),
    h('p', { class: 'when' }, when),
    ...lines.filter(Boolean).map((line) => h('p', { class: 'pop-line' }, line)),
    // The first one takes the keyboard, as the pop-up is far from what was clicked. Closing it gives it back.
    h('div', { class: 'pop-actions' }, actions.filter(Boolean).map((a, i) => (a.href
      ? h('a', { class: 'text', autofocus: !i, href: a.href, target: '_blank', rel: 'noopener' }, a.label)
      : h('button', { type: 'button', class: 'text', autofocus: !i, onclick: () => { pop.hidePopover(); a.run(); } }, a.label)))),
  );
  pop.showPopover();
  popAt = scrollY;
  // Clicking can redraw the list, so find the thing that was clicked again.
  const there = anchor.isConnected ? anchor : document.querySelector(`[data-key="${CSS.escape(anchor.dataset.key ?? '')}"]`) ?? anchor;
  const box = there.getBoundingClientRect();
  const left = clamp(box.left + box.width / 2 - pop.offsetWidth / 2, 12, innerWidth - pop.offsetWidth - 12);
  const above = box.top - pop.offsetHeight - 10;
  pop.style.left = `${left}px`;
  pop.style.top = `${clamp(above > 8 ? above : box.bottom + 10, 8, Math.max(8, innerHeight - pop.offsetHeight - 8))}px`;
}

function goTo(ref, id, from, tab = 'answer') {
  if (ref === 'google') return mine.connect();
  if (ref === 'evening') return evening.open();
  if (ref === 'event') return showEvent(id, from);
  if (ref === 'email') { inboxTab = tab; openEmails.add(id); atHand = id; open('inbox'); }
  const row = document.querySelector(`[data-row="${ref}-${CSS.escape(id)}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
  row.querySelector('button, input')?.focus({ preventScroll: true });
  flash(row);
}

function flash(row) {
  row.classList.remove('flash');
  void row.offsetWidth; // restart the highlight if it is already running
  row.classList.add('flash');
}

/** Shows where a new task went, and leaves you in the box to type the next one. */
function point(id) {
  const row = document.querySelector(`[data-row="task-${CSS.escape(id)}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  flash(row);
}

const words = (parts, where) => parts.map((p, i) => (typeof p === 'string' ? p
  : h('a', { href: `#${p.ref}-${p.id}`, class: 'ref', 'data-key': `${where}-${i}-${p.id}`, onclick: (e) => { e.preventDefault(); goTo(p.ref, p.id, e.currentTarget); } }, p.text)));

/* ---------- drawing ---------- */

function render() {
  const day = today();
  drawSections(day);
  drawBriefing(day);
  drawEvents(day);
  drawPlan(day);
  drawTasks(day);
  drawInbox(day);
  drawNotice();
  calendar.draw({ blind: day.blind, mode, today: todayKey(), now, version, events: all(), slots: planned(day.tasks, saved.plan), done: saved.done, light, written: (d) => Boolean(diary?.written(d)) });
  if ($('add-text').value) drawReading();
  if (view === 'day' || view === 'back') drawPage(); else { drawWriteToday(); drawGymLine(); }
}

const firstWords = (text) => (text?.length > 90 ? `${text.slice(0, 90).replace(/\s+\S*$/, '')}…` : text)?.replace(/\s+/g, ' ');
const sayDay = (day) => say(day, { weekday: 'long', month: 'long', day: 'numeric', ...(day.slice(0, 4) !== todayKey().slice(0, 4) && { year: 'numeric' }) });
/** The way to today's page, with the first words that are on it. */
function drawWriteToday() {
  const text = diary?.entry(todayKey())?.text ?? '';
  $('write-today').textContent = diary?.safe.shutOn(todayKey()) ? 'Open your journal' : text ? 'Go on writing' : 'Write about today';
  $('written-today').textContent = text;
  $('written-today').hidden = !text;
  $('today-habits').hidden = !(diary && dayPage?.habitsIn($('today-habits')));
  const [then] = (diary?.before(todayKey()) ?? []).filter((x) => x.when !== 'A month before');
  fill($('long-ago'), then ?? '', () => (then ? [h('button', { type: 'button', class: 'text', 'data-key': 'long-ago', onclick: () => openDay(then.date) }, then.when === 'A year before' ? 'A year ago today' : `${then.when.split(' ')[0]} years ago today`), h('p', { class: 'meta' }, then.text)] : []));
}

const hello = (b) => `${b.greeting}${source.person ? `, ${source.person}` : ''}. It's ${say(todayKey(), { weekday: 'long' })}.`;

function drawBriefing(day) {
  const b = briefing(day);
  $('greeting').textContent = hello(b);
  fill($('headline'), b.headline, () => words(b.headline, 'headline'));
  fill($('summary'), b.sentences, () => b.sentences.flatMap((s, i) => [...words(s, `s${i}`), ' ']));
  const sun = $('sun');
  sun.setAttribute('aria-valuenow', clamp(now, DAY_START, DAY_END));
  sun.setAttribute('aria-valuetext', `${clock(now)}. ${plain(b.headline)}`);
}

const LINES = ['greeting', 'headline', 'summary'];
const inPlace = (pieces) => {
  const probes = pieces.map(([kind, text]) => h('div', { class: 'briefing probe' }, (kind === 'rest' ? LINES : [kind]).map((line) => h('p', { class: line }, text || 'x'))));
  const holder = h('div', { class: 'probes', 'aria-hidden': 'true' }, probes);
  $('sky').append(holder);
  const tall = (el) => el.getBoundingClientRect().height;
  const lines = probes.map((probe) => [...probe.children].reduce((sum, line) => sum + tall(line), 0));
  const heights = pieces.map(([kind], i) => (kind === 'rest' ? tall(probes[i]) - lines[i] : lines[i])); // the rest is the space around the lines
  holder.remove();
  return heights;
};
const [ruler, underRuler] = [createRuler(inPlace), createRuler(inPlace)];
const forgetHeights = () => { ruler.forget(); underRuler.forget(); };

/** On a phone the details go under the timeline, so the sun is on the first screen. */
const narrow = matchMedia('(max-width: 760px)');
const placeSummary = () => (narrow.matches ? document.querySelector('.under-horizon') : $('briefing')).append($('summary'));
narrow.addEventListener('change', () => { placeSummary(); holdHeight(); });
placeSummary();

/**
 * Makes the briefing as tall as its longest version of the day, so what is
 * underneath stays still while the sun is being dragged.
 */
function holdHeight() {
  if (view !== 'today' || focus?.on) return; // opening Today comes back here
  const day = today();
  const times = [now];
  for (let t = DAY_START; t <= DAY_END; t += 5) times.push(t);
  const versions = times.map((t) => {
    const b = briefing({ ...day, now: t });
    return [['rest', ''], ['greeting', hello(b)], ['headline', plain(b.headline)], ['summary', b.sentences.map(plain).join(' ')]];
  });
  const above = narrow.matches ? versions.map((v) => v.slice(0, -1)) : versions;
  $('briefing').style.minHeight = `${ruler.tallest(above, size?.width)}px`;
  $('summary').style.minHeight = narrow.matches ? `${underRuler.tallest(versions.map((v) => v.slice(-1)), size?.width)}px` : '';
}

const place = (item) => `left:${percent(item.start)}%;width:${percent(item.end) - percent(item.start)}%`;
const phase = (item) => (item.end <= now ? 'past' : item.start <= now ? 'current' : 'ahead');

function drawEvents({ events }) {
  const list = events.filter((e) => e.end > DAY_START && e.start < DAY_END).sort((a, b) => a.start - b.start);
  const signature = [mode, ...list.map((e) => [e.id, e.title, e.start, e.end, phase(e)])];
  fill($('events'), signature, () => list.map((e) => h('button', {
    type: 'button', class: `event ${e.kind} ${phase(e)}`, style: place(e), 'data-key': `event-${e.id}`,
    'aria-label': `${e.title}, ${clock(e.start)} to ${clock(e.ends)}`, onclick: () => showEvent(e.id),
  }, h('span', {}, e.title))));
}

function drawPlan({ tasks, done, plan }) {
  const slots = planned(tasks, plan);
  fill($('plan'), slots.map((s) => [s.id, s.start, phase(s), !!done[s.id]]), () => (slots.length
    ? slots.map((s) => h('button', {
      type: 'button', class: `slot ${phase(s)}${done[s.id] ? ' done' : ''}`, style: place(s), 'data-key': `slot-${s.id}`,
      'aria-label': `${s.title}, planned for ${clock(s.start)}`,
      onclick: (e) => openSlot(s, e.currentTarget),
    }, h('span', {}, s.title)))
    : []));
}

const unplan = (id) => change((s) => { delete s.plan[id]; });

const dueText = (item) => (item.dueDate < todayKey() ? `was due ${nearName(item.dueDate, todayKey())}` : item.due != null
  ? item.due >= 23 * 60 ? 'due tonight' : `${item.due <= now ? 'was due' : 'due'} ${clock(item.due)}`
  : item.dueDay ? `due ${item.dueDay}${byWhen(item)}` : null);
const byWhen = ({ dueTime }) => (dueTime == null || dueTime >= 23 * 60 ? '' : `, ${clock(dueTime)}`);
/** A task with a time of its own shows that instead of a deadline. */
const deadline = (task) => (task.wish && (task.at || task.missed) ? null : dueText(task));

function drawTasks(day) {
  const { tasks, done, plan, events } = day;
  const time = (t) => plan[t.id] ?? (t.at ? daysBetween(todayKey(), t.at.date) * 1440 + (t.at.start ?? 0) : Infinity);
  // Your newest task comes first, next to the box you typed it in.
  const newest = (a, b) => !!b.t.custom - !!a.t.custom || (a.t.custom ? b.i - a.i : a.i - b.i);
  const list = tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => !!done[a.t.id] - !!done[b.t.id] || (time(a.t) === time(b.t) ? newest(a, b) : time(a.t) - time(b.t)))
    .map(({ t }) => t);
  const slipped = (t) => plan[t.id] != null && !done[t.id] && plan[t.id] + t.minutes <= now;
  const spot = (t) => { // when it is happening, or was meant to
    if (slipped(t)) return { late: true, text: `Missed ${clock(plan[t.id])}` };
    if (plan[t.id] != null) return { text: clock(plan[t.id]) };
    if (t.at) return { text: timeOf(t.at) };
    return t.missed && !done[t.id] ? { late: true, text: `Missed ${clock(t.missed.start)}` } : null;
  };

  const open = tasks.some((t) => !done[t.id]);
  /** A workout that is for today, or for no day at all, can be logged from here. */
  const toLog = (t) => !done[t.id] && trains(t.title) && ((t.at ?? t.missed)?.date ?? (t.wish && t.dueDate) ?? todayKey()) <= todayKey();
  fill($('tasks'), [renaming?.id, list.map((t) => [t.id, t.title, !!done[t.id], spot(t), deadline(t), toLog(t)])], () => (list.length ? list.map((t) => {
    const isDone = !!done[t.id];
    const at = spot(t);
    const facts = [lasting(t) && shortDuration(t.minutes), deadline(t)].filter(Boolean).join(', ');
    const event = t.at ?? t.missed;
    if (renaming?.id === t.id) return renameRow(t);
    return h('li', { class: isDone ? 'task done' : 'task', 'data-row': `task-${t.id}`, onpointerdown: (e) => { if (!isDone && !e.target.closest('button, input, a')) calendar.carry(asEvent(t), e); } },
      h('label', {},
        h('input', { type: 'checkbox', checked: isDone, 'data-key': `check-${t.id}`, onchange: (e) => tick(t, e.target.checked) }),
        h('span', {}, h('span', { class: 'task-title' }, t.title),
          facts && h('span', { class: 'meta' }, facts))),
      h('span', { class: 'task-side' },
        at && (event && plan[t.id] == null
          ? h('button', { type: 'button', class: at.late ? 'at slipped' : 'at', 'data-key': `when-${t.id}`, 'aria-haspopup': 'dialog', 'aria-label': `${at.text}, ${t.title}`, onclick: (e) => openEvent(event, e.currentTarget, true) }, at.text)
          : h('span', { class: at.late ? 'at slipped' : 'at' }, at.text)),
        h('span', { class: 'task-actions' },
          toLog(t) && h('a', { class: 'text', href: 'gym#log', 'data-key': `log-${t.id}` }, 'Log workout'),
          !isDone && (!at || at.late) && h('button', { type: 'button', class: 'text', 'data-key': `find-${t.id}`, 'aria-label': `Schedule ${t.title}`, onclick: () => suggest(t) }, 'Schedule'),
          t.custom && !isDone && h('button', { type: 'button', class: 'text quiet', 'data-key': `rename-${t.id}`, 'aria-label': `Edit ${t.title}`, onclick: () => { renaming = { id: t.id, text: t.title }; render(); $('rename').select(); } }, 'Edit'),
          t.custom && h('button', { type: 'button', class: 'text quiet', 'data-key': `delete-${t.id}`, 'aria-label': `Delete ${t.title}`, onclick: () => removeTask(t) }, 'Delete'))));
  }) : [h('li', { class: 'empty' }, 'Nothing to do yet.')]));

  const drafts = tasks.some((t) => plan[t.id] != null && !done[t.id] && !slipped(t));
  const anyLoose = tasks.some((t) => !done[t.id] && !t.at && (plan[t.id] == null || slipped(t)) && findSlot(t, events, planned(tasks, plan).filter((s) => s.id !== t.id), now) != null);
  const button = $('plan-day');
  button.hidden = !open && !drafts;
  button.dataset.mode = drafts && !anyLoose ? 'clear' : 'plan';
  button.className = button.dataset.mode === 'clear' ? 'outline' : 'solid';
  button.textContent = button.dataset.mode === 'clear' ? 'Clear the plan' : 'Plan my tasks';
  $('save-plan').hidden = !drafts;
  $('open-focus').hidden = !open;
}

/** A to-do turned into a box, to change what it says. Its time and deadline stay as they are. */
function renameRow(task) {
  const stop = () => { renaming = null; render(); document.querySelector(`[data-key="rename-${CSS.escape(task.id)}"]`)?.focus(); };
  return h('li', { class: 'task', 'data-row': `task-${task.id}` },
    h('form', { class: 'field rename', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); const title = $('rename').value.trim(); stop(); if (title && title !== task.title) rename(task, title); } },
      h('label', { for: 'rename', class: 'sr' }, 'Change this to-do'),
      h('input', { id: 'rename', type: 'text', maxlength: 80, value: renaming.text, 'data-key': 'rename', oninput: (e) => { renaming.text = e.target.value; }, onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(); } } }),
      h('button', { type: 'submit', class: 'outline', 'data-key': 'rename-save' }, 'Save'),
      h('button', { type: 'button', class: 'text quiet', 'data-key': 'rename-stop', onclick: stop }, 'Cancel')));
}
async function rename(task, title) {
  const event = today().tasks.find((t) => t.id === task.id)?.at;
  const undo = undoable();
  const say = (text) => change((s) => { s.tasks = s.tasks.map((t) => (t.id === task.id ? { ...t, title: text, phrase: undefined } : t)); });
  if (!await say(title)) { // back to the box, with the new words still in it
    undo();
    renaming = { id: task.id, text: title };
    render();
    $('rename')?.focus();
    return toast(NO_ROOM);
  }
  // Its place on the calendar carries the same name, unless you gave that one a name of its own.
  if (event?.google && !event.locked && event.title === task.title) {
    const { problem } = await saveEvent(event, { title });
    return toast(problem || `Changed to “${title}”`, () => { say(task.title); if (!problem) tell(mine.change({ ...event, title }, { title: task.title })); });
  }
  if (event && !event.google && event.title === task.title) await saveEvent(event, { title });
  done(`Changed to “${title}”`, undo);
}

function tick(task, isDone) {
  change((s) => {
    if (isDone) s.done[task.id] = true; else delete s.done[task.id];
    // A task made from an email answers that email too.
    if (task.email) { if (isDone) s.answered[task.email] = true; else delete s.answered[task.email]; }
  });
  return tickHabits(task.title, isDone);
}
/** Ticks a to-do off away from its box, and says so. */
function finish(task) {
  const undo = undoable();
  const back = tick(task, true);
  done(`Ticked off “${task.title}”`, () => { undo(); back?.(); });
}
const noteStep = (id, fields) => change((s) => { s.projects[id] = { ...s.projects[id], ...fields, ...('done' in fields && { on: fields.done ? todayKey() : undefined }) }; });
/** The same for a step of a project. */
function finishStep(id) {
  const undo = undoable();
  noteStep(id, { done: true });
  done(`Ticked off “${saved.projects[id].text}”`, undo);
}

/* ---------- the calendar ---------- */

const calendar = createCalendar({
  open: openEvent, openSlot, move,
  create: (fields) => edit(fields.start == null ? { ...fields, ...freeSpot({ minutes: 60 }, fields.date) } : fields, true),
  drop: (item, to) => schedule(item, to.start == null ? freeSpot(item, to.date) : to),
  look: (days) => { if (mode === 'mine') mine.look(days); },
  day: (d) => openDay(d), back: (span, d) => openBack(span, d),
  busy: () => popWasOpen,
  // Holding something over Calendar opens it, so it can be dropped on a day.
  pass: (x, y) => { if (view !== 'calendar' && document.elementFromPoint(x, y)?.closest('#sections a[href="#calendar"]')) open('calendar'); },
});
const editor = createEditor({ save: async (event, fields) => {
  if (event?.google && !mine.canWrite) $('editor-where').textContent = "Finish signing in in Google's window. It may be behind this one.";
  const isNew = !event;
  const undo = isNew ? null : await undoFor(event, fields);
  const { problem, event: made } = await saveEvent(event, fields);
  if (problem) return problem;
  done(isNew ? `Added “${fields.title}”` : `Saved “${fields.title ?? event.title}”`, undo ?? (() => remove(made, Boolean(fields.repeat), true)));
  if (fields.date && !calendar.days.includes(fields.date)) calendar.go(fields.date);
  return '';
} });

const NO_ROOM = "This browser has no room left, so that isn't saved.";
const usesGoogle = () => mode === 'mine' && mine.usesGoogle;
/** Saves an event where it belongs: in Google Calendar, or in this browser. */
async function saveEvent(event, fields) {
  if (event?.google) {
    try {
      return { event: await mine.change(event, fields) };
    } catch (error) {
      return { problem: error.message };
    }
  }
  const id = crypto.randomUUID();
  // A new event never waits for Google. If it can't go there now, it is kept here and sent later.
  const pending = !event && usesGoogle();
  if (pending && mine.canWrite) {
    try { return { event: await mine.add(fields, googleId(id)) }; } catch (error) { sendProblem = error.message; }
  }
  const made = event ?? { id: `own-${id}`, own: true, kind: 'personal', ...(pending && { pending }) };
  const undo = undoable();
  const ok = await change((s) => {
    if (!event) s.events.push({ ...made, ...fields });
    else if (event.own) s.events = s.events.map((e) => (e.id === event.id ? { ...e, ...fields, ...(fields.allDay === false && { last: undefined }) } : e));
    // A new name also replaces how the briefing talks about it.
    else s.changed[event.id] = { ...s.changed[event.id], ...fields, ...(fields.title && { noun: null, during: null }) };
  });
  if (!ok) { undo(); return { problem: NO_ROOM }; }
  return { event: { ...made, ...fields } };
}

const googleId = (id) => id.replace('own-', '').replaceAll('-', '');
let sending = false;
let sendProblem = '';
/** Sends the events that are still waiting to go to Google Calendar. */
async function sendWaiting() {
  if (sending || mode !== 'mine' || mine.status !== 'on' || !mine.canWrite) return;
  const list = saved.events.filter((e) => e.pending);
  if (!list.length) return;
  sending = true;
  sendProblem = '';
  const sent = [];
  for (const { id, own, pending, ...fields } of list) {
    try { await mine.add(fields, googleId(id)); } catch (error) {
      sendProblem = error.status === 400 ? `Google didn't accept “${fields.title}”.` : error.message;
      if (error.status === 400) continue; // something is wrong with this one, not with the rest
      break;
    }
    if (mode !== 'mine') break;
    change((s) => { s.events = s.events.filter((e) => e.id !== id); });
    sent.push(fields.title);
  }
  sending = false;
  drawNotice();
  if (sent.length) toast(sent.length === 1 ? `“${sent[0]}” is now on Google Calendar` : `${sent.length} events are now on Google Calendar`);
}

/** Says why your Google events may be missing or not saved there yet, next to the way to fix it. */
function drawNotice() {
  const own = mode === 'mine';
  const waiting = own ? saved.events.filter((e) => e.pending) : [];
  const kept = waiting.length === 1 ? `“${waiting[0].title}” is saved here. It goes` : `${waiting.length} events are saved here. They go`;
  const [text, label] = (own && {
    off: ['Connect Google to see your own calendar here.', 'Connect Google'],
    asking: ["Finish signing in in Google's window. If you can't see it, it may be behind this one.", 'Open it again'],
    expired: [waiting.length ? `${kept} to Google Calendar once you sign in.` : mine.hasEvents ? (mine.served ? "You're signed out of Google, so what you see may be out of date." : 'Google signs you out every hour, so what you see may be out of date.') : "You're signed out of Google, so your events aren't shown.", 'Sign in to Google'],
    failed: [mine.problem, 'Try again'],
    on: !mine.canWrite ? [waiting.length ? `${kept} to Google Calendar once you allow changes.` : "Araw isn't allowed to change your Google Calendar yet.", 'Allow changes']
      : waiting.length && !sending ? [`${kept} to Google Calendar when it answers. ${sendProblem}`.trim(), 'Try again'] : null,
  }[mine.status]) || [];
  const notice = $('calendar-notice');
  notice.hidden = !text;
  if (!text) return;
  if (notice.firstChild.textContent !== text) notice.firstChild.textContent = text;
  notice.lastChild.textContent = label;
}

/** Puts back the fields a change is about to touch. */
function undoFor(event, fields) {
  if (!event.google) return undoable();
  const before = Object.fromEntries(Object.keys(fields).map((key) => [key, event[key]]));
  if (fields.date) Object.assign(before, { date: event.date, allDay: Boolean(event.allDay), ...(event.allDay ? { last: event.last } : { start: event.start, end: event.end }) });
  return () => tell(mine.change({ ...event, ...fields }, before));
}
const tell = (promise, done) => promise.then(() => done && toast(done), (error) => toast(error.message));

async function move(event, to) {
  const undo = undoFor(event, to);
  const { problem } = await saveEvent(event, to);
  if (problem) return toast(problem);
  done(`Moved to ${nearName(to.date, todayKey())}${to.start == null ? '' : `, ${clock(to.start)}`}`, undo);
}

async function remove(event, whole = false, quiet = false) {
  if (event.google) {
    try { await mine.remove(event, whole); } catch (error) { return toast(error.message); }
    return quiet || toast(whole ? `Deleted every “${event.title}”` : `Deleted “${event.title}”`, () => tell(mine.restore(event, whole)));
  }
  const undo = undoable();
  change((s) => {
    if (event.own) s.events = s.events.filter((e) => e.id !== event.id);
    else s.changed[event.id] = null;
  });
  if (!quiet) done(`Deleted “${event.title}”`, undo);
}

function edit(event, isNew = false) {
  const where = isNew || event.google
    ? (event.google ? `${event.series ? 'This event repeats. Changes here affect this day only. ' : ''}Saves to your Google Calendar.${mine.canWrite ? '' : mine.served ? ' Sign in to Google first.' : ' Google will ask you to sign in first.'}`
      : usesGoogle() ? (mine.canWrite ? 'Saves to your Google Calendar.' : 'Saves here now, and to Google Calendar once you sign in.')
      : mode === 'mine' ? 'Saves in this browser only. Connect Google to put it on your real calendar.' : 'Saves in this browser only.')
    : 'Saved in this browser only.';
  editor.open(event, { isNew, where, repeats: isNew && usesGoogle() });
}

const asEvent = (task) => ({ title: task.title, minutes: task.minutes, kind: 'focus', task: task.id });
/** The first gap on a day that fits a task, or nine o'clock if there is none. */
function freeSpot(item, date) {
  const isToday = date === todayKey();
  const day = today();
  const from = isToday ? Math.max(480, Math.ceil(realNow() / 30) * 30) : 480;
  const start = findSlot({ minutes: item.minutes }, isToday ? day.events : onDay(all(), date), isToday ? planned(day.tasks, saved.plan).filter((s) => s.id !== item.task) : [], from);
  return { date, start: start ?? 540, end: (start ?? 540) + item.minutes, none: start == null };
}
/** Opens the editor on the next time that fits, so it can be checked or changed. */
function suggest(task) {
  const { dueDate: date, wish } = task;
  const ahead = wish && (date > todayKey() || (date === todayKey() && wish.start > realNow()));
  if (ahead) return edit({ ...asEvent(task), date, ...(wish.allDay ? { allDay: true, last: date } : wish) }, true);
  let spot = freeSpot(asEvent(task), todayKey());
  if (spot.none) spot = freeSpot(asEvent(task), shift(todayKey(), 1));
  edit({ ...asEvent(task), ...spot }, true);
}

/** Puts a task or an email on the calendar. */
async function schedule(item, to) {
  const title = item.email ? short(item.email.task) : item.title;
  const task = item.email ? `mail-${item.email.id}` : item.task ?? item.id;
  // A task that has a time moves there, so it isn't on the calendar twice.
  const { at, missed } = today().tasks.find((t) => t.id === task) ?? {};
  const has = at ?? missed;
  if (has && !has.locked) return move(has, { allDay: false, ...to });
  const { event, problem } = await saveEvent(null, { title, kind: 'focus', task, date: to.date, start: to.start, end: to.end });
  if (problem) return toast(problem);
  const before = structuredClone(saved);
  change((s) => {
    delete s.plan[task];
    if (item.email && !s.tasks.some((t) => t.id === task)) s.tasks.push(taskFrom(item.email));
  });
  done(`On your calendar ${nearName(to.date, todayKey())}, ${clock(to.start)}`, async () => {
    await remove(event, false, true);
    change((s) => { s.plan = before.plan; s.tasks = before.tasks; });
  });
}

/** Turns the plan into real events. */
async function savePlan() {
  const day = today();
  const slots = planned(day.tasks, saved.plan).filter((s) => !saved.done[s.id] && s.end > realNow());
  const { plan } = structuredClone(saved);
  const made = [];
  $('save-plan').disabled = true;
  for (const s of slots) {
    const { event } = await saveEvent(null, { title: s.title, kind: 'focus', task: s.id, date: todayKey(), start: s.start, end: s.end });
    if (event) made.push(event);
  }
  $('save-plan').disabled = false;
  change((s) => { for (const e of made) delete s.plan[e.task]; });
  done(`Put ${made.length} ${made.length === 1 ? 'task' : 'tasks'} on your calendar`, async () => {
    for (const e of made) await remove(e, false, true);
    change((s) => { s.plan = plan; });
  });
}

/** Takes a task off the list, and off the calendar if it has a time there. */
async function removeTask(task) {
  const undo = undoable();
  const { at, missed } = today().tasks.find((t) => t.id === task.id) ?? {};
  const event = at ?? missed;
  if (event?.google && !event.locked) {
    try { await mine.remove(event); } catch (error) { return toast(error.message); }
  } else if (event && !event.google) remove(event, false, true);
  change((s) => {
    s.tasks = s.tasks.filter((t) => t.id !== task.id);
    delete s.plan[task.id];
    delete s.done[task.id];
  });
  done(`Deleted “${task.title}”`, () => { undo(); if (event?.google && !event.locked) tell(mine.restore(event)); });
}

function planOrClear() {
  const undo = undoable();
  if ($('plan-day').dataset.mode === 'clear') {
    change((s) => { s.plan = {}; });
    return done('Cleared the plan', undo);
  }
  const before = saved.plan;
  const day = today();
  const result = planDay({ ...day, now: realNow(), tasks: day.tasks.filter((t) => !t.at) });
  const added = Object.keys(result.plan).filter((id) => result.plan[id] !== before[id]).length;
  const left = result.noRoom.length;
  if (!added) return toast(left ? "The tasks that are left don't fit in today's free time." : 'Nothing left to plan.');
  change((s) => { s.plan = result.plan; });
  done(`Planned ${added} ${added === 1 ? 'task' : 'tasks'}${left ? `. No room today for ${left === 1 ? result.noRoom[0].title : `${left} more`}` : ''}`, undo);
}

const TABS = { answer: 'To answer', primary: 'Primary', updates: 'Updates', promotions: 'Promos', social: 'Social' };

function drawInbox(day) {
  const told = inboxBriefing(day);
  $('inbox-briefing').textContent = told;
  $('inbox-briefing').hidden = !told;
  fill($('inbox-tabs'), [inboxTab], () => Object.entries(TABS).map(([name, label]) => h('button', {
    type: 'button', 'aria-pressed': String(name === inboxTab), 'data-key': `tab-${name}`, onclick: () => { inboxTab = name; render(); },
  }, label)));
  if (inboxTab === 'answer') drawEmails(day); else drawTab(day);
}

/** One of Gmail's own tabs, with nothing filtered out. */
function drawTab({ emails, answered, now: t }) {
  const own = mode === 'mine';
  const name = inboxTab;
  if (own && ['new', 'stale'].includes(mine.tab(name).state) && ['on', 'failed'].includes(mine.status)) mine.openTab(name);
  const { items, next, state, problem } = own ? mine.tab(name) : {
    state: 'ready',
    items: [...(name === 'primary' ? emails.map((m) => ({ ...m, sent: m.arrived, seen: Boolean(answered[m.id]) })) : []), ...sample.mail[name]].filter((m) => m.sent <= t).sort((a, b) => b.sent - a.sent),
  };
  const when = (m) => {
    if (!own) return m.sent >= 0 ? clock(m.sent) : 'Yesterday';
    const sent = new Date(m.sent);
    return keyOf(sent) === date ? clock(sent.getHours() * 60 + sent.getMinutes()) : say(keyOf(sent), { month: 'short', day: 'numeric' });
  };
  const onList = (m) => saved.tasks.some((task) => task.email === m.id);
  const closed = own && (!['on', 'failed'].includes(mine.status) || !mine.canReadMail);
  const lines = closed ? [] : items.map((m) => {
    const item = { ...m, task: m.task ?? m.subject, minutes: m.minutes ?? 10 };
    return { m: item, unread: !m.seen, when: () => h('span', { class: 'by' }, when(m)), mark: [when(m), onList(m)], actions: () => [
      m.link && h('a', { class: 'text', href: m.link, target: '_blank', rel: 'noopener', 'data-key': `open-${m.id}` }, 'Read in Gmail'),
      listButton(item, onList(m)),
    ] };
  });
  drawLines([mode, name, state, problem, next, own && [mine.status, mine.problem, mine.canReadMail]], lines, (rows) => {
    if (own && !['on', 'failed'].includes(mine.status)) return [connectRow()];
    if (own && !mine.canReadMail) return [allowRow()];
    if (!items.length) return [h('li', { class: 'empty' }, h('p', {}, { new: 'Reading…', loading: 'Reading…', failed: problem }[state] ?? 'Nothing here.'), state === 'failed' && h('button', { type: 'button', class: 'outline', 'data-key': 'again', onclick: () => mine.openTab(name) }, 'Try again'))];
    return [...rows, next && h('li', { class: 'empty' }, h('button', { type: 'button', class: 'outline', 'data-key': 'older', disabled: state === 'loading', onclick: () => mine.openTab(name, true) }, state === 'loading' ? 'Reading…' : 'Show older'))];
  });
}

const listButton = (m, added) => (added ? h('span', { class: 'meta' }, 'On your to-do list') : h('button', { type: 'button', class: 'text', 'data-key': `make-${m.id}`, onclick: () => makeTask(m) }, 'Make it a task'));
const bodyOf = (m) => (m.body ?? []).map((p) => h('p', {}, p));

const roomy = matchMedia('(min-width: 1100px)');
roomy.addEventListener('change', () => render());

/**
 * Draws a tab's emails. On a wide screen the chosen one is beside the list, or else it opens in place.
 * Each line is { m, unread, when(), actions(), mark }, where mark is whatever else a redraw depends on.
 */
function drawLines(signature, lines, around) {
  const chosen = roomy.matches ? lines.find((l) => l.m.id === atHand) ?? lines[0] : null;
  const reader = $('reader');
  const held = reader.contains(document.activeElement);
  fill($('emails'), [...signature, roomy.matches, chosen?.m.id, lines.map((l) => [l.m.id, l.unread, l.mark, openEmails.has(l.m.id)])], () => around(lines.map((l) => emailRow(l, chosen))));
  fill(reader, [mode, chosen && [chosen.m.id, chosen.mark]], () => (chosen ? [
    h('h3', { id: 'reader-title' }, chosen.m.subject),
    h('p', { class: 'meta' }, h('span', {}, `From ${chosen.m.from}`), chosen.when()),
    h('div', { class: 'letter' }, chosen.m.body?.length ? bodyOf(chosen.m) : h('p', {}, 'Read the rest in Gmail.')),
    h('div', { class: 'email-actions' }, chosen.actions()),
  ] : []));
  reader.hidden = !chosen;
  if (held && !chosen) $('inbox-tabs').querySelector('button').focus({ preventScroll: true }); // the last one was answered
}

/** One email: a line that opens, and can be dragged onto the calendar. */
function emailRow({ m, unread, when, actions }, chosen) {
  const open = !chosen && openEmails.has(m.id);
  return h('li', { class: unread ? 'email unread' : 'email', 'data-row': `email-${m.id}` },
    h('button', {
      type: 'button', class: 'email-head', 'data-key': `email-${m.id}`,
      ...(chosen ? { 'aria-current': m.id === chosen.m.id ? 'true' : 'false', 'aria-controls': 'reader' } : { 'aria-expanded': String(open), 'aria-controls': `email-${m.id}` }),
      onpointerdown: (e) => calendar.carry({ title: m.task, minutes: m.minutes, kind: 'focus', email: m }, e),
      onclick: () => { atHand = m.id; if (open) openEmails.delete(m.id); else openEmails.add(m.id); render(); },
    }, h('strong', {}, m.from, unread && h('span', { class: 'sr' }, ', unread')), when(), h('span', { class: 'subject' }, m.subject)),
    !chosen && h('div', { id: `email-${m.id}`, class: 'email-body', hidden: !open }, bodyOf(m), h('div', { class: 'email-actions' }, actions())));
}

function drawEmails({ emails, answered, now: t }) {
  const list = waiting(emails, answered, t).sort((a, b) => (a.due ?? 9999) - (b.due ?? 9999));
  const onList = (m) => saved.tasks.some((task) => task.email === m.id);
  const closed = mode === 'mine' && ((mine.status !== 'on' && !list.length) || !mine.canReadMail);
  const lines = closed ? [] : list.map((m) => ({
    m,
    mark: [onList(m), dueText(m), m.due <= t],
    when: () => h('span', { class: m.due != null && m.due <= t ? 'by late' : 'by' }, m.due != null ? `${m.due <= t ? 'was due' : 'by'} ${clock(m.due)}` : m.dueDay ? `by ${m.dueDay}` : m.since ? `since ${m.since}` : `since ${clock(m.arrived)}`),
    actions: () => [
      h('button', { type: 'button', class: 'outline', 'data-key': `answer-${m.id}`, onclick: () => answer(m) }, 'Mark as answered'),
      m.link && h('a', { class: 'text', href: m.link, target: '_blank', rel: 'noopener', 'data-key': `open-${m.id}` }, 'Open in Gmail'),
      listButton(m, onList(m)),
    ],
  }));
  drawLines([mode, 'answer', mode === 'mine' && [mine.status, mine.problem, mine.canReadMail]], lines, (rows) => {
    if (mode === 'mine' && mine.status !== 'on' && !list.length) return [connectRow()];
    if (mode === 'mine' && !mine.canReadMail) return [allowRow()];
    if (!list.length) return [h('li', { class: 'empty' }, 'Nobody is waiting for you right now.')];
    // One of the two can load while the other fails.
    return mode === 'mine' && mine.status === 'failed' ? [connectRow(), ...rows] : rows;
  });
}

const allowRow = () => h('li', { class: 'empty' }, h('p', {}, "Araw isn't allowed to see your inbox yet. Tick Gmail's box when Google asks."),
  h('button', { type: 'button', class: 'outline', 'data-key': 'allow-mail', onclick: () => mine.connect() }, 'Allow Gmail'));

/** What the inbox says until Google is connected. */
function connectRow() {
  const { status, problem } = mine;
  const text = {
    missing: "Google sign-in isn't switched on for this copy of Araw yet. The weather and your own tasks work without it.",
    off: "Connect Google to bring in today's calendar and the emails waiting for you.",
    loading: 'Reading your calendar and inbox…',
    asking: "Waiting for Google's window.",
    expired: mine.served ? 'Sign in again to see your mail and calendar.' : 'Google asks you to sign in again after an hour.',
    failed: problem,
  }[status];
  const label = { off: 'Connect Google', expired: 'Sign in again', failed: 'Try again' }[status];
  return h('li', { class: 'empty' }, h('p', {}, text), label && h('button', { type: 'button', class: 'outline', 'data-key': 'connect', onclick: () => mine.connect() }, label));
}

function answer(email) {
  const undo = undoable();
  change((s) => {
    s.answered[email.id] = true;
    const task = s.tasks.find((t) => t.email === email.id);
    if (task) s.done[task.id] = true;
  });
  done('Marked as answered', undo);
  $('inbox-title').scrollIntoView({ block: 'nearest' });
}

/** A subject can be thousands of letters long. */
const short = (text) => (text.length > 200 ? `${text.slice(0, 199)}…` : text);
const taskFrom = ({ id, task: subject, minutes, due, dueDay }, task = short(subject)) => ({ id: `mail-${id}`, made: Date.now(), email: id, custom: true, title: task, phrase: task[0].toLowerCase() + task.slice(1), minutes, guessed: mode === 'mine', due, dueDay, rank: dueDay ? 1 : undefined });
function makeTask(email) {
  const undo = undoable();
  change((s) => { s.tasks.push(taskFrom(email)); });
  done(`Added “${email.task}” to your list`, undo);
}

function drawHours() {
  $('hours').replaceChildren(...Array.from({ length: 18 }, (_, i) => {
    const hour = 6 + i;
    const label = hour % 12 || 12;
    return h('span', { class: i % 3 ? '' : 'major', style: `left:${percent(hour * 60)}%` }, i % 3 ? `${label}` : `${label} ${hour < 12 ? 'am' : 'pm'}`);
  }));
  // Scattered the same way each time, and mostly to the right of the words.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  $('stars').replaceChildren(...Array.from({ length: 80 }, () => {
    const size = 1 + random() * 1.6;
    return h('i', { style: `left:${Math.sqrt(random()) * 100}%;top:${random() * 100}%;width:${size}px;height:${size}px;opacity:${0.4 + random() * 0.6}` });
  }));
}

/* ---------- adding things ---------- */

let heard = 0;
/** Shows what the box understands so far, under it and as a dashed block where it would land. */
function drawReading() {
  const input = $('add-text');
  const found = input.getAttribute('aria-invalid') === 'true' ? null : reading(input.value, { now: realNow(), today: todayKey(), events: all(), usual });
  const { kind, title, when, slot, clash, problem } = found ?? {};
  const line = $('add-reading');
  const tall = line.offsetHeight;
  line.hidden = !found;
  line.className = `reading${kind === 'event' ? ' event-to-be' : problem ? ' unread' : ''}`;
  fill(line, [title, when, clash, problem], () => (problem ? [problem] : [h('strong', {}, title), when && when[0].toUpperCase() + when.slice(1), clash && [', ', h('em', {}, clash)]].flat()));
  if (line.offsetHeight > tall && document.activeElement === input) line.scrollIntoView({ block: 'nearest' }); // often just below the edge
  const here = slot && !slot.allDay && slot.date === todayKey() && slot.start < DAY_END && slot.end > DAY_START;
  $('soon').hidden = !here;
  if (here) { $('soon').style.cssText = place(slot); $('soon').firstChild.textContent = title; }
  calendar.expect(slot ?? null);
  // Read out once you pause, not at every letter.
  clearTimeout(heard);
  const told = found ? problem ?? `${title}, ${when}${clash ? `, ${clash}` : ''}` : '';
  if (!told) $('add-heard').textContent = '';
  else heard = setTimeout(() => { if ($('add-heard').textContent !== told) $('add-heard').textContent = told; }, 900);
}

async function add(e) {
  e.preventDefault();
  const input = $('add-text');
  const say = (text) => { $('add-error').textContent = text; input.setAttribute('aria-invalid', String(!!text)); };
  if (!input.value.trim()) { say(''); return input.focus(); } // a second click on Add isn't a mistake
  const { error, ...found } = parse(input.value, realNow(), todayKey(), { usual });
  say(error ?? '');
  if (error) { drawReading(); return input.focus(); }

  const { type, guessed = false, ...fields } = found; // whether its length was said, so a guess is never shown as yours
  const id = `own-${crypto.randomUUID()}`; // two devices can add something at the same moment
  const undo = undoable();
  const clash = type === 'event' && !fields.allDay && overlapping(fields, onDay(all(), fields.date));
  const typed = input.value;
  const saving = change((s) => { s.tasks.push({ id, made: Date.now(), custom: true, ...asTask(found), guessed }); });
  input.value = '';
  drawReading();
  point(id);
  /** It couldn't be saved. The words go back in the box, unless you're typing something else already. */
  const giveBack = () => {
    if (input.value) return;
    change((s) => { s.tasks = s.tasks.filter((t) => t.id !== id); });
    input.value = typed;
    say(`${NO_ROOM} Your words are still here.`);
    drawReading();
  };
  if (!await saving) return giveBack();
  if (type === 'task') return done(`Added “${fields.title}”${fields.dueDate ? `, due ${nearName(fields.dueDate, todayKey())}${byWhen(fields)}` : guessed ? '' : `, ${shortDuration(fields.minutes)}`}`, undo);

  const { event, problem } = await saveEvent(null, { ...fields, kind: 'focus', task: id });
  if (problem) return giveBack();
  if (!calendar.days.includes(fields.date)) calendar.go(fields.date);
  point(id);
  done(`Added “${fields.title}”. It's on your calendar ${nearName(fields.date, todayKey())}${fields.allDay ? '' : `, ${clock(fields.start)}`}${clash ? `, and overlaps ${clash.noun ?? clash.title}` : ''}`, async () => {
    if (event.google) await remove(event, false, true);
    change((s) => { s.tasks = s.tasks.filter((t) => t.id !== id); s.events = s.events.filter((x) => x.id !== event.id); });
  });
}

/* ---------- finding things ---------- */

const EMAILS_IN = ['primary', 'updates', 'promotions', 'social'];
/** Every email Araw has at hand, besides the ones waiting for an answer. */
const restOfMail = () => (mode === 'mine' ? EMAILS_IN.flatMap((tab) => mine.tab(tab).items.map((m) => ({ ...m, tab })))
  : [...source.emails.map((m) => ({ ...m, sent: m.arrived, tab: 'primary' })), ...EMAILS_IN.flatMap((tab) => sample.mail[tab].map((m) => ({ ...m, tab })))].filter((m) => m.sent <= now));

/** Shows an event where it is: on today's shore, or else on its day in the calendar. */
function visit(event) {
  if (event.date === todayKey() && !event.allDay) { open('today'); return showEvent(event.id); }
  open('calendar');
  calendar.go(event.date);
  const id = CSS.escape(event.id);
  const block = document.querySelector(['block', 'whole', 'line', 'row'].map((kind) => `#calendar-body [data-key^="${kind}-${id}"]`).join());
  block?.scrollIntoView({ block: 'center' });
  if (block) openEvent(event, block);
}
/** Moves the sun, on the section where you can see it. */
function travel(t) { if (view !== 'today') open('today'); scrollTo(0, 0); glancing = false; setNow(t); }
const toList = () => { if (!$('todo').offsetParent) open('today'); };

const SECTION_ICONS = { today: 'today', calendar: 'calendar', inbox: 'inbox', projects: 'projects' };
const visitGym = (to) => { location.href = to; };
/** What the search window can do, besides finding things. */
function deeds() {
  const own = mode === 'mine';
  const { sunrise, sunset } = light(todayKey());
  const planning = $('plan-day').dataset.mode === 'clear' ? 'Clear the plan' : 'Plan my tasks';
  return [
    !$('plan-day').hidden && { title: planning, detail: planning === 'Plan my tasks' ? 'Fits your to-dos into the free time you have left today' : undefined, icon: 'task', words: 'schedule fit', run: () => { toList(); planOrClear(); } },
    own && !follow && { title: 'Back to now', icon: 'today', words: 'time clock', run: () => { travel(now); backToNow(); } },
    { title: 'Play the day', detail: 'From morning to night in 30 seconds', icon: 'today', words: 'watch animation demo', run: () => { travel(own ? DAY_START : now); play(); } },
    !own && { title: 'Show me around', detail: 'A short tour. The page shows itself', icon: 'today', words: 'tour help start guide', run: () => tour.start() },
    { title: 'Write about today', icon: 'calendar', words: 'journal diary entry note day', run: writeToday },
    { title: 'New event', icon: 'calendar', words: 'add create calendar', run: () => $('new-event').click() },
    ...Object.keys(VIEWS).filter((name) => name !== view).map((name) => ({ title: VIEWS[name], icon: SECTION_ICONS[name], words: 'go open section', run: () => open(name) })),
    { title: 'Gym', icon: 'gym', words: 'go open section workout body weight', run: () => visitGym('gym') },
    { title: 'Log a workout', icon: 'gym', words: 'exercise sets train start lift', run: () => visitGym('gym#log') },
    { title: isOver(today()) ? 'Look back at today' : 'Today so far', detail: 'What you did, and what is left over', icon: 'today', words: 'evening review done end day stars', run: () => evening.open() },
    { title: 'Look back at this week', icon: 'calendar', words: 'review mood habits journal', run: () => openBack('week', todayKey()) },
    { title: 'Look back at this month', icon: 'calendar', words: 'review mood habits journal', run: () => openBack('month', todayKey()) },
    today().tasks.some((t) => !saved.done[t.id]) && { title: 'Focus on one task', detail: 'The sun crosses the sky while you work', icon: 'today', words: 'timer pomodoro start work', run: () => { toList(); focus.open(); } },
    sunset && { title: 'Sunset', detail: `Move the sun to ${clock(sunset)}`, icon: 'today', words: 'evening time', run: () => travel(sunset) },
    sunrise && { title: 'Sunrise', detail: `Move the sun to ${clock(sunrise)}`, icon: 'today', words: 'morning time', run: () => travel(sunrise) },
    { title: own ? 'Back to the sample' : 'Open my day', detail: own ? undefined : "Today's date, live weather and your own tasks", icon: 'today', words: 'own mine switch', run: () => $('switch').click() },
    !own && { title: 'Start the sample over', icon: 'today', words: 'reset clear', run: () => $('reset').click() },
    own && { title: 'Settings', detail: 'City, Google and what is saved online', icon: 'today', words: 'weather sign in out account', run: () => $('open-about').click() },
    own && { title: 'Download everything', detail: 'Your days, workouts, to-dos and events as one file', icon: 'today', words: 'backup export save copy restore import', run: () => { $('open-about').click(); $('copy-save').click(); $('copy-save').focus(); } },
    { title: 'How Araw works', icon: 'today', words: 'about code github help', run: () => { location.href = 'about'; } },
  ].filter(Boolean);
}

createFinder({
  opening: () => tour.stop(),
  things() {
    const day = today();
    return [...thingsFrom({
      today: todayKey(), now, events: all(), tasks: day.tasks, done: saved.done, emails: waiting(day.emails, day.answered, now), mail: restOfMail(), projects: projects.all,
    }, {
      event: visit,
      task: (id) => { toList(); goTo('task', id); },
      email: (id, tab) => goTo('email', id, null, tab),
      project: (id) => { open('projects'); projects.pick(id); $('project').scrollIntoView({ block: 'nearest' }); $('project').focus({ preventScroll: true }); },
    }), ...(gym?.gymThings(gym.store.data, todayKey()) ?? []).map(({ to, ...thing }) => ({ ...thing, icon: 'gym', run: () => visitGym(to) })), ...deeds()];
  },
  first: () => deeds().slice(0, 8),
  typed(query) {
    const t = timeIn(query);
    const dates = diary?.daysIn(query) ?? [];
    const found = t == null && !dates.length ? reading(query, { now: realNow(), today: todayKey(), events: all(), usual }) : null;
    return {
      sure: Boolean(found?.slot || found?.when?.includes('due')),
      days: (diary?.search(query).found ?? []).filter(({ date: on, title }) => !all().some((e) => e.date === on && e.title === title)) // those are found already
        .map(({ date: on, kind, title, detail }) => ({ title, detail, icon: kind === 'page' ? 'day' : kind === 'did' ? 'did' : `event ${kind}`, run: () => openDay(on) })),
      before: t == null ? dates.map((on) => ({ title: `Open ${sayDay(on)}`, detail: firstWords(diary.entry(on)?.text) ?? (on > todayKey() ? "What's on the calendar" : 'What happened, and room to write'), icon: 'day', run: () => openDay(on) })) : [{ title: `Move the sun to ${clock(t)}`, detail: plain(briefing({ ...today(), now: t }).headline), icon: 'today', run: () => travel(t) }],
      after: !found || found.problem ? [] : [{ title: `Add “${found.title}”`, detail: found.when[0].toUpperCase() + found.when.slice(1) + (found.clash ? `, ${found.clash}` : ''), icon: 'add', run: () => { toList(); $('add-text').value = query; $('add').requestSubmit(); } }],
    };
  },
  /** The sample's journal is only fetched once someone looks for something. */
  more: () => (diary && gym ? null : Promise.all([openDiary().catch(noDiary), openGym().catch(noGym)])),
  note: (query) => (query && (diary?.safe.shut || diary?.safe.closed) ? 'What you wrote is locked, so it is not searched. Open your journal first.' : query && (diary?.search(query).all ?? 0) > 30 ? `Only the newest 30 of ${diary.search(query).all} days are shown. Add another word to find the right one.` : !usesGoogle() || mine.status === 'on' ? null : mine.status === 'loading' ? 'Still reading your calendar and inbox.' : 'Your calendar and inbox are not here to search until you connect Google.'),
});

/* ---------- the end of the day ---------- */

/** Goes to today's page, with the keyboard in it. */
async function writeToday() {
  openDay(todayKey());
  await openDiary().then((opened) => opened.page()).catch(() => {}); // told by drawDay()
  if (view === 'day') dayPage?.write();
}
const evening = createEvening({
  write: writeToday,
  day() {
    const day = today();
    // A workout that was also a to-do or an event is already there.
    const known = new Set(day.tasks.filter((t) => day.done[t.id]).map((t) => t.workout));
    const booked = day.events.some((e) => e.end <= day.now && trains(e.title));
    const workouts = booked ? [] : (gymDay(todayKey())?.workouts ?? []).filter((w) => !known.has(w.id))
      .map((w) => { const d = new Date(w.start); return { id: w.id, name: w.name, at: d.getHours() * 60 + d.getMinutes(), minutes: gym.minutesOf(w) }; });
    return { ...day, today: todayKey(), over: isOver(day), next: day.tomorrow, workouts };
  },
  tomorrow: () => onDay(all(), shift(todayKey(), 1)),
  async book(slots) {
    const { plan } = structuredClone(saved);
    const made = [];
    for (const { task, ...slot } of slots) {
      const { event } = await saveEvent(null, { title: task.title, kind: 'focus', task: task.id, ...slot });
      if (event) made.push(event);
    }
    change((s) => { for (const e of made) delete s.plan[e.task]; });
    done(`Put ${made.length} ${made.length === 1 ? 'to-do' : 'to-dos'} on tomorrow's calendar`, async () => {
      for (const e of made) await remove(e, false, true);
      change((s) => { s.plan = plan; });
    });
  },
});

/* ---------- one task at a time ---------- */

let left = 0; // how far down the page you were
focus = createFocus({
  mode: () => mode,
  now: realNow,
  tasks() {
    const { tasks, done } = today();
    const current = (t) => saved.plan[t.id] <= now && now < saved.plan[t.id] + t.minutes;
    return tasks.filter((t) => !done[t.id]).sort((a, b) => current(b) - current(a) || byUrgency(a, b));
  },
  enter() {
    stopPlaying();
    hideToast();
    $('pop').hidePopover();
    left = scrollY;
    document.body.dataset.view = 'today'; // the section with the sea in it
    scrollTo(0, 0);
    measure();
  },
  leave() {
    document.body.dataset.view = view;
    measure();
    paintSky(now);
    render();
    holdHeight();
    scrollTo(0, left);
    ($('open-focus').hidden ? $('todo') : $('open-focus')).focus({ preventScroll: true });
  },
  // It starts with the sun just out of the sea, and ends with it under. Then the stars come out.
  paint: (crossed, night) => paintSky(CLEAR.sunrise + 30 + crossed * (CLEAR.sunset - CLEAR.sunrise - 30) + night * 80, crossed),
  still: () => calm.matches,
  done(id) {
    const task = today().tasks.find((t) => t.id === id);
    if (!task) return;
    finish(task);
  },
});
$('open-focus').addEventListener('click', () => focus.open());

/* ---------- the tour ---------- */

let before = null; // the day as it was when the tour began: { saved, now, view, hint, scroll }

/** Sets the page up for a stop, always from the same start, so Back works too. */
function stage({ show = 'today', t = sample.opensAt, plan = false, scroll } = {}) {
  saved = structuredClone(before.saved);
  saved.plan = {};
  now = t;
  stale();
  if (plan) saved.plan = planDay(today()).plan;
  $('add-text').value = '';
  drawReading();
  arrive(show);
  paintSky(now);
  scrollTo(0, 0);
  if (!small() || !scroll) return;
  // The card is at the bottom of a small screen, so the sea is scrolled to just above it.
  if (scroll === 'band') scrollTo(0, Math.max(0, $('band').getBoundingClientRect().bottom - $('tour').getBoundingClientRect().top + 10));
  else $(scroll).scrollIntoView({ block: scroll === 'briefing' ? 'start' : 'center' });
}
const small = () => innerWidth < 1100;

/** The sun crosses the sky to `to`, with the briefing following. */
function sweep(to, still) {
  if (calm.matches) return setNow(to, { byHand: false });
  const [from, began] = [now, performance.now()];
  const step = (time) => {
    if (!still()) return;
    const k = clamp((time - began) / 2400, 0, 1);
    const t = from + (to - from) * k * k * (3 - 2 * k);
    if (Math.round(t / 5) * 5 !== now) setNow(t, { byHand: false });
    paintSky(k < 1 ? t : to);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const EXAMPLE = 'Dentist Friday 2pm';
const LATER = 14 * 60 + 20;
const tour = createTour({
  begin() {
    stopPlaying();
    hideToast();
    $('pop').hidePopover();
    before = { saved, now, view, hint: $('hint').hidden, scroll: scrollY };
    $('hint').hidden = true;
  },
  stops: () => [
    { text: 'This line answers “what should I do now?” Araw reads the calendar, the inbox and the to-dos, and writes it out.', spot: 'headline', run: () => stage({ scroll: 'briefing' }) },
    { text: `The sun is the clock. Move it to ${clock(LATER)}, and the answer changes: “${plain(briefing({ ...today(), now: LATER }).headline)}”`, spot: 'sun', run: (still) => { stage({ scroll: 'briefing' }); sweep(LATER, still); } },
    { text: '“Plan my tasks” fits the to-dos into the free time between events, before each one is due.', spot: 'plan', run: () => { stage({ plan: true, scroll: 'plan' }); if (!small()) $('plan').scrollIntoView({ block: 'center' }); } },
    { text: "Type it the way you'd say it. Araw finds the day and the time, and shows where it would go before you add it.", spot: 'add', place: 'corner', run: (still) => {
      stage({ show: 'calendar', scroll: 'add' });
      const put = (words) => { $('add-text').value = words; drawReading(); };
      if (calm.matches) put(EXAMPLE); else typeOut(EXAMPLE, put, still, 70);
    } },
    { text: 'Every day keeps a page: its whole sky, a star for each thing done, and room to write. This is what Mika kept from the day before yesterday.', run: () => { stage({ show: 'calendar' }); arrive('day', shift(todayKey(), -2), 'day'); } },
    { text: "Every project is a boat. The closer it is, the more recently it was worked on. A red flag means it's waiting for an answer.", run: () => stage({ show: 'projects', scroll: 'band' }) },
    { text: "That's Araw. Everything you see works, so try anything.", last: true, run: () => stage({ scroll: 'briefing' }) },
  ],
  end() {
    ({ saved, now } = before);
    $('hint').hidden = before.hint;
    $('add-text').value = '';
    drawReading();
    stale();
    arrive('today');
    paintSky(now);
    scrollTo(0, 0);
    before = null;
  },
});
$('start-tour').addEventListener('click', () => tour.start());

/* ---------- the four sections ---------- */

const projects = createProjects({
  open: openPop, toast,
  close: () => { $('pop').hidePopover(); $('pop').replaceChildren(); },
  async where() { await account.check(); return { none: 'here', in: 'in', out: 'out' }[account.state] ?? 'unknown'; },
  signIn: () => $('google-button').click(),
  notes: () => saved.projects,
  note(id, fields) { const saving = noteStep(id, fields); paintSky(now); return saving; },
  forget(id) { change((s) => { delete s.projects[id]; }); paintSky(now); },
  replace(changes) { change((s) => { for (const [id, value] of Object.entries(changes)) { if (value) s.projects[id] = value; else delete s.projects[id]; } }); },
  booked: bookedSteps,
  plan({ name, next, task }) {
    const title = next ? `${name}: ${shorter(next, 70)}` : `Work on ${name}`;
    edit({ title, kind: 'focus', task, note: title.endsWith('…') ? next : undefined, ...freeSpot({ minutes: 60 }, todayKey()) }, true);
  },
  changed: () => { render(); if (view === 'projects') paintSky(now); },
});

/** Shows one section and puts its address in the bar, so Back works. */
function open(next) {
  if (next !== view) history.pushState(null, '', `#${next}`);
  arrive(next);
}
function arrive(next, day = shownDay, span = shownSpan) {
  focus?.close();
  const turned = !(next in VIEWS) && (day !== shownDay || span !== shownSpan);
  if (next !== 'day' && view === 'day') dayPage?.close();
  if (next !== 'back' && view === 'back') backPage?.close();
  [shownDay, shownSpan] = [day, span];
  if (next === view && !turned) return render();
  if (next === view) return void (render(), holdDay());
  view = next;
  if (view !== 'today') stopPlaying();
  document.body.dataset.view = view;
  $('pop').hidePopover();
  scrollTo(0, 0);
  measure();
  render();
  paintSky(now);
  holdHeight();
  if (view === 'projects') projects.refresh(20000);
  if (view === 'calendar') openDiary().catch(noDiary); // for the marks on the days you wrote about
  if (!(view in VIEWS)) holdDay();
}
/** Your Google calendar may not have been read that far yet. */
const holdDay = () => { if (mode === 'mine') mine.look(shownSpan === 'day' ? [shownDay] : [shownDay, shift(shownDay, 6)]); };

function drawSections(day) {
  document.body.dataset.view = focus?.on ? 'today' : view;
  document.title = focus?.on ? focus.title : view === 'today' ? 'Araw: your whole day on one page' : `${VIEWS[view] ?? (shownSpan === 'month' ? say(shownDay, { month: 'long', year: 'numeric' }) : `${shownSpan === 'week' ? 'Week of ' : ''}${say(shownDay, { ...(shownSpan === 'day' && { weekday: 'long' }), month: 'long', day: 'numeric' })}`)} | Araw`;
  if (!size) measure();
  if (view === 'projects') projects.draw({ width: size.width, sea: size.sea });
  const counts = { inbox: [waiting(day.emails, day.answered, day.now).length, 'to answer'], projects: [projects.waiting, 'waiting for you'] };
  for (const link of $('sections').children) {
    const name = link.hash.slice(1);
    if (!name) continue; // the gym is a page of its own
    if (name === view) link.setAttribute('aria-current', 'page'); else if (!(view in VIEWS) && name === 'calendar') link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    const [count, what] = counts[name] ?? [0];
    const badge = link.lastElementChild;
    badge.hidden = !count;
    if (count) badge.replaceChildren(String(count), h('span', { class: 'sr' }, ` ${what}`));
  }
}

/* ---------- the sample day and your own day ---------- */

/** Runs whenever the weather or Google brings something new. */
function refreshed() {
  if (mode !== 'mine') return;
  source = mine.source();
  stale();
  drawSettings();
  if (!playing) paintSky(now);
  render();
  holdHeight();
  sendWaiting();
}

function drawSettings() {
  const own = mode === 'mine';
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== mode;
  $('open-about').firstChild.textContent = own ? 'My day' : 'Your own day';
  $('about-title').textContent = own ? 'My day' : 'Your own day';
  $('switch').textContent = own ? 'Back to the sample' : 'Open my day';
  // The likely next step stands out: opening your day from the sample, and closing the window in your own.
  for (const [id, main] of [['switch', !own], ['close-about', own]]) { $(id).className = main ? 'solid' : 'outline'; $(id).autofocus = main; if (main) $(id).parentNode.append($(id)); }
  if (!own) return;
  $('credit-place').textContent = { loading: 'Getting the weather for ', failed: "The weather isn't loading for ", ready: '' }[mine.weatherState] + `${mine.city}.`;
  if (document.activeElement !== $('city')) $('city').value = mine.city;
  $('google-status').textContent = {
    missing: "Not switched on for this copy of Araw yet. The weather and your own tasks work without it.",
    off: 'Not connected.', asking: "Waiting for Google's window.", loading: 'Reading your calendar and inbox…', on: mine.served ? 'Signed in.' : 'Connected for this tab.',
    expired: mine.served ? (account.state === 'in' ? 'Google needs you to sign in again.' : 'Signed out.') : 'Signed out. Google asks you to sign in again after an hour.', failed: mine.problem,
  }[mine.status];
  const online = account.state === 'in';
  for (const el of document.querySelectorAll('[data-served]')) el.hidden = online || el.dataset.served !== String(mine.served);
  $('mine-kept').textContent = !store.works() ? "This browser won't let Araw save anything, so your tasks last until you close this page." : 'Saved in this browser only.';
  $('mine-kept').hidden = online && store.works();
  $('online').hidden = !online;
  if (!$('erase').dataset.sure) $('online-status').textContent = !online ? '' : account.trouble ? `${account.waiting ? 'Your last changes are only in this browser for now.' : 'Looking for changes from your other devices failed.'} ${account.trouble}` : refused || `Everything is saved online${gym?.store.going ? ', except the workout that is still going on' : ''}.`;
  const button = $('google-button');
  button.hidden = ['missing', 'loading'].includes(mine.status) || (mine.served && mine.status === 'on' && mine.canWrite && mine.canReadMail);
  button.textContent = { on: mine.served ? (mine.canWrite ? 'Allow Gmail' : 'Allow changes') : 'Disconnect Google', off: 'Connect Google', expired: 'Sign in again', asking: 'Open it again' }[mine.status] ?? 'Try again';
}

async function show(next) {
  if (next === 'mine') { await store.open(); lastDay ??= store.last(); }
  changes++;
  stopPlaying();
  hideToast();
  renaming = null;
  dayPage?.close();
  diary = null;
  gym = null;
  mode = next;
  clearTimeout(glance);
  glancing = false;
  if (!(view in VIEWS)) { shownDay = todayKey(); history.replaceState(null, '', addressOf(shownSpan, shownDay)); }
  store.setSetting('mode', mode);
  saved = store.load(mode, todayKey());
  source = mode === 'mine' ? mine.source() : sampleDay;
  stale();
  inboxTab = 'answer';
  follow = mode === 'mine';
  now = follow ? clockNow() : sample.opensAt;
  openEmails.clear();
  projects.show(mode, sample.projects);
  $('hint').hidden = true;
  labelPlay();
  drawSettings();
  render();
  paintSky(now);
  holdHeight();
  if (mode === 'mine') { mine.refresh(); projects.refresh(); }
  openBooks();
}

const LONG_AWAY = 10 * 60000; // then your journal locks itself
let away = 0;
function lockWhenAway() {
  if (!away && document.hidden) away = Date.now();
  if (away && Date.now() - away > LONG_AWAY) diaries.mine?.then(({ safe }) => { if (safe.on && !safe.shut) { dayPage?.save(); safe.close(); } }, () => {});
  if (!document.hidden) away = 0;
}

/** Your own day goes on to the next one. */
function newDate() {
  diary?.writeDown(); // the day that just ended
  date = keyOf();
  saved = store.load(mode, date);
  keep();
  source = mine.source();
  stale();
}

function everyMinute() {
  if (document.hidden) dayPage?.save(); // a phone may never come back to this page
  lockWhenAway();
  if (mode !== 'mine') return;
  if (document.hidden) return account.hurry();
  const changed = date !== keyOf();
  if (changed) newDate();
  account.tick();
  mine.refresh(changed);
  projects.refresh();
  if (follow && !playing && now !== clockNow()) backToNow();
}

/* ---------- start ---------- */

projects.show(mode, sample.projects);
document.body.dataset.view = view;
setUpSun();
drawHours();
drawSettings();
render();
focus.back();
if (!focus.on) sunrise();
document.querySelector('.first-details').remove();
document.body.dataset.ready = ''; // everything has its place now, so nothing jumps
keepForLater({ gym: Boolean(store.setting('gym')) });
if (mode === 'mine') { mine.refresh(); projects.refresh(); }
openBooks();
if (!(view in VIEWS)) holdDay();
if (cameBack) {
  account.check().then(() => toast(cameBack === 'done' && account.state === 'in' ? 'Signed in' : {
    cancelled: 'Google sign-in was cancelled.', expired: 'That took too long. Try signing in again.',
    other: "That Google account can't be used here. This copy of Araw only works for its owner.",
    unready: "Signing in isn't set up on this copy of Araw yet.",
  }[cameBack] ?? "Google sign-in didn't work. Try again in a minute."));
}
setInterval(everyMinute, 15000);
document.addEventListener('visibilitychange', everyMinute);

addEventListener('popstate', () => { const next = placeIn(location.hash) ?? (location.hash ? null : { view: 'today' }); if (next) arrive(next.view, next.day, next.span); });
$('write-today').addEventListener('click', () => writeToday());
addEventListener('pagehide', () => dayPage?.save());
// Encrypting takes a moment, and a page that is closing doesn't get one. So if your last words are still on their way, the browser asks.
addEventListener('beforeunload', (e) => { if (!diary?.safe.on) return; dayPage?.save(); if (diary.safe.busy) e.preventDefault(); });
$('sections').addEventListener('click', (e) => { const link = e.target.closest('a'); if (!link?.hash || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(link.hash.slice(1)); });
$('play').addEventListener('click', () => { if (playing) stopPlaying(); else if (mode === 'mine' && !follow) backToNow(); else play(); });
$('plan-day').addEventListener('click', planOrClear);
$('save-plan').addEventListener('click', savePlan);
$('new-event').addEventListener('click', () => {
  const day = calendar.days.includes(todayKey()) ? todayKey() : calendar.cursor;
  edit({ minutes: 60, ...freeSpot({ minutes: 60 }, calendar.cursor > day ? calendar.cursor : day) }, true);
});
$('add').addEventListener('submit', add);
$('add-text').addEventListener('input', () => { $('add-error').textContent = ''; $('add-text').removeAttribute('aria-invalid'); drawReading(); });
$('calendar-notice').lastChild.addEventListener('click', () => (mine.status === 'on' && mine.canWrite ? sendWaiting() : mine.connect()));
// Araw can be open in two tabs. Each takes in what the other saves, so neither undoes it.
function takeIn() {
  hideToast(); // its Undo would take away what the other tab did
  saved = store.load(mode, todayKey());
  stale();
  render();
  holdHeight();
}
addEventListener('storage', (e) => { if (e.key === store.keyFor(mode)) takeIn(); });
store.onNews(() => { if (mode === 'mine') takeIn(); });
drawUnsaved(); // your day may have been out of reach from the start
$('open-about').addEventListener('click', () => { stopPlaying(); $('about').showModal(); drawLock().catch(noDiary); });
$('about').addEventListener('close', () => lockSettings?.rest());
$('close-about').addEventListener('click', () => $('about').close());
closeBeside($('about'));
$('switch').addEventListener('click', () => { $('about').close(); show(mode === 'mine' ? 'sample' : 'mine'); });
/** Downloading everything, and putting it back. */
let copies = null;
let copying = 0;
const withCopies = async (run) => {
  const stay = (more) => { copying += more; for (const id of ['switch', 'sign-out']) $(id).disabled = copying > 0; }; // it is about your own journal until it is done
  stay(1);
  try {
    copies ??= (await import('./copies.js')).createCopies({
      gym: async () => (await openGym('mine')).store, book: async () => (await openDiary('mine')).safe, photos: async () => (await openDiary('mine')).photos, state: () => saved, adopted: (state) => store.adopted(state, date), today: () => date,
      city() { const { name, lat, lon } = store.setting('city') ?? {}; return name && { name, lat, lon }; },
      latest: async () => { if (account.state !== 'in') return ''; await account.sync(); return account.trouble; },
      take(add, city) {
        if (city && !store.setting('city')) mine.useCity(city);
        return change((s) => Object.assign(s, add(s)));
      },
    });
    await run(copies);
  } catch (error) { console.warn(error); $('copy-status').textContent = "That didn't work. Check your connection and try again."; }
  stay(-1);
};
$('copy-save').addEventListener('click', () => { diary?.writeDown(); withCopies((c) => c.download()); });
$('copy-open').addEventListener('click', () => $('copy-file').click());
$('copy-file').addEventListener('change', () => { const [file] = $('copy-file').files; $('copy-file').value = ''; withCopies((c) => c.choose(file)); });
$('copy-restore').addEventListener('click', () => withCopies((c) => c.restore()));
$('copy-cancel').addEventListener('click', () => withCopies((c) => c.cancel()));
$('google-button').addEventListener('click', () => (mine.status === 'on' && !mine.served ? mine.disconnect() : mine.connect()));
$('sign-out').addEventListener('click', async () => {
  let cleared;
  refused = '';
  try { cleared = await account.signOut(); } catch (error) { $('online-status').textContent = refused = error.message; return; }
  signedOut(cleared ? "Signed out. Your day is saved online, and isn't in this browser any more." : 'You were signed out already, so your day stays in this browser.');
});
$('erase').addEventListener('click', async () => {
  const button = $('erase');
  if (!button.dataset.sure) {
    button.dataset.sure = 'yes';
    button.textContent = 'Yes, delete it on the server';
    $('online-status').textContent = 'This deletes what is saved online, signs out every device and takes back the key to Google. This browser keeps its own copy.';
    return;
  }
  calmErase();
  let back;
  try { back = await account.erase(); } catch (error) { $('online-status').textContent = error.message; return; }
  signedOut(`Deleted everything that was saved online${back ? '' : '. Google may still list Araw. You can remove it at myaccount.google.com/connections'}`);
});
const calmErase = () => { refused = ''; delete $('erase').dataset.sure; $('erase').textContent = 'Delete what is saved online'; };
$('about').addEventListener('close', calmErase);
function signedOut(message) {
  mine.disconnect();
  saved = store.load(mode, todayKey());
  stale();
  $('about').close();
  render();
  holdHeight();
  projects.refresh(0);
  toast(message);
}
// Pressing Back can bring this page back just as it was left, without what happened since on the Gym page or at Google.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
$('place').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('city').value.trim();
  const say = (text) => { $('city-error').textContent = text; $('city').setAttribute('aria-invalid', String(!!text)); };
  if (!name) return say('Type a city.');
  try {
    say(await mine.setCity(name) ? '' : `No city called “${name}” was found.`);
  } catch {
    say("The weather service can't be reached right now.");
  }
  if (!$('city-error').textContent) $('city').value = mine.city;
});
$('reset').addEventListener('click', () => {
  store.clear(mode);
  saved = store.load(mode, todayKey());
  stale();
  openEmails.clear();
  $('about').close();
  setNow(sample.opensAt);
  holdHeight();
  openDiary('sample').then((opened) => opened.startOver()).catch(noDiary);
  openGym('sample').then((opened) => opened.store.clear()).catch(noGym);
  toast('Started the sample over');
});
const fit = () => { measure(); if (view === 'projects') render(); paintSky(now); holdHeight(); };
addEventListener('resize', () => { forgetHeights(); fit(); });
// The width can also change without the window changing, when a scrollbar appears.
new ResizeObserver(() => { if ($('band').clientWidth !== size?.width) fit(); }).observe($('band'));
calm.addEventListener('change', () => paintSky(now));
document.fonts.ready.then(() => { forgetHeights(); holdHeight(); });
// A pop-up stays beside what it describes, so it closes once the page has moved from under it.
addEventListener('scroll', () => { if (Math.abs(scrollY - popAt) > 8 && $('pop').matches(':popover-open')) $('pop').hidePopover(); }, { passive: true });
