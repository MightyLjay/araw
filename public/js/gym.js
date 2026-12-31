// Your gym: workouts, weigh-ins, routines, your own exercises and how the 3D body looks. It is kept the
// way the journal is (journal.js): in this browser, and online if you're signed in. Two devices can change
// the same workout. Both changes are then put together, and when it isn't clear what was meant, a set stays.
//
// The pages are "workout/ID", "body/2026-12-28" (weight, waist and body fat of one day), "routine/ID",
// "exercise/ID" and "profile". The workout that is going on stays on this device until you finish it.
import { keyOf, nearName } from './dates.js';
import { fold } from './find.js';
import { eachOf, either, openJournal, same } from './journal.js';
import { openShelf } from './shelf.js';

const READ = 'araw.gym.v1'; // how far this browser has read what is online
const SAMPLE_DAY = 'sample-day'; // the Tuesday that changes to the sample were made for
export const KEY = /^(?:body\/\d{4}-\d\d-\d\d|(?:workout|routine|exercise)\/[\w-]{1,80}|profile)$/;

/* ---------- putting two versions together ---------- */

/** Everything in `a`, and what `b` has more of. */
function union(a, b) {
  const left = a.map((x) => JSON.stringify(x));
  return [...a, ...b.filter((x) => { const i = left.indexOf(JSON.stringify(x)); if (i < 0) return true; left[i] = null; return false; })];
}

/** The sets of one exercise that two devices changed. A set that only one of them took away comes back. */
export function twoLists(was = [], mine, theirs) {
  if (same(mine, theirs) || same(theirs, was)) return mine;
  if (same(mine, was)) return theirs;
  if (mine.length < was.length || theirs.length < was.length) return union(mine, theirs);
  return [
    ...was.flatMap((set, i) => { const [a, b] = [mine[i], theirs[i]]; return same(a, b) || same(b, set) ? [a] : same(a, set) ? [b] : [a, b]; }),
    ...union(mine.slice(was.length), theirs.slice(was.length)),
  ];
}

/** An exercise can be in a workout twice, so each is known by its name and which one it is. */
function byName(exercises = []) {
  const seen = {};
  return new Map(exercises.map((e) => [`${e.name}/${(seen[e.name] = (seen[e.name] ?? 0) + 1)}`, e]));
}
function twoWorkouts(was, mine, theirs, pick) {
  const [w, a, b] = [was, mine, theirs].map((x) => byName(x?.exercises));
  const exercises = [...new Set([...a.keys(), ...b.keys()])].flatMap((key) => {
    const [before, x, y] = [w.get(key), a.get(key), b.get(key)];
    if (!x || !y) { const kept = x ?? y; return same(kept, before) ? [] : [kept]; } // taken out on one device, unless the other changed it
    return [{ ...y, ...x, sets: twoLists(before?.sets, x.sets, y.sets) }];
  });
  const [start, end] = either(was && [was.start, was.end], [mine.start, mine.end], [theirs.start, theirs.end], pick);
  return { ...theirs, ...mine, name: either(was?.name, mine.name, theirs.name, pick), start, end, exercises };
}

/** `mine` and `theirs` both started from `was`, see merged() in journal.js. */
export function together(key, was, mine, theirs) {
  const [a, b] = [mine, theirs].map((x) => (x.gone ? undefined : x.value));
  const pick = (x, y) => (mine.at >= theirs.at ? x : y);
  if (a === undefined || b === undefined) return either(was, a, b, (x, y) => x ?? y); // what one device deleted and the other changed stays
  const kind = key.split('/')[0];
  if (kind === 'workout') return either(was, a, b, (x, y) => twoWorkouts(was, x, y, pick));
  if (kind === 'body' || kind === 'profile') return either(was, a, b, (x, y) => eachOf(was, x, y, pick));
  return either(was, a, b, pick);
}

/* ---------- what may be in it ---------- */

/** A short id for anything, the same on every device. It says nothing about the text it was made from. */
export function idOf(text) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const c of String(text)) { a = Math.imul(a ^ c.codePointAt(0), 2654435761); b = Math.imul(b ^ c.codePointAt(0), 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}
/** Where a workout or routine is kept. One from a file can have any id. An exercise is known by its name, which stays out of the key. */
const keyFor = (kind, id) => `${kind}/${kind !== 'exercise' && /^[\w-]{1,80}$/.test(id) ? id : idOf(id)}`;

const isMap = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const isText = (x) => typeof x === 'string' && x !== '' && x.length <= 200;
const isNumber = (x) => Number.isFinite(x) && x >= 0;
const isTime = (x) => isNumber(x) && x <= 8.64e15; // the last moment a date can be
const maybe = (is) => (x) => x === undefined || is(x);
const has = (parts) => (x) => isMap(x) && Object.entries(parts).every(([part, is]) => is(x[part]));
const listOf = (is) => (x) => Array.isArray(x) && x.every(is);
const RIGHT = {
  workout: has({ name: isText, start: isTime, end: isTime, exercises: listOf(has({ name: isText, sets: listOf(has({ kg: isNumber, reps: isNumber })) })) }),
  routine: has({ name: isText, exercises: listOf(has({ name: isText, sets: isNumber, reps: isNumber })) }),
  exercise: has({ name: isText, primary: listOf(isText), secondary: listOf(isText) }),
  body: (x) => has({ weightKg: maybe(isNumber), waistCm: maybe(isNumber), bodyFatPct: maybe(isNumber) })(x) && Object.keys(x).length > 0,
  profile: (x) => has({ heightCm: maybe(isNumber), restSeconds: maybe(isNumber), bodyType: maybe((y) => ['male', 'female'].includes(y)), skinTone: maybe((y) => ['light', 'medium', 'dark'].includes(y)) })(x) && Object.keys(x).length > 0, // only what you chose
};
/** Whether a page from a file is what it should be, so a damaged one can't stop the gym from opening. */
export const isSound = (page) => Array.isArray(page) && KEY.test(page[0]) && RIGHT[page[0].split('/')[0]](page[1]);

/* ---------- the gym itself ---------- */

const filledIn = (draft) => Boolean(draft?.exercises.some((e) => e.sets.some((set) => set.done || set.kg || set.reps)));

export const openGymShelf = () => openShelf({ name: 'araw-gym', tables: ['kept', 'gym', 'sample'] });

/**
 * `shelf` is where it is kept, or null to forget it when the page closes. `given` are the made-up pages of the
 * sample, and `day` its Tuesday. hear(): something changed, here or on another device. wrote(): something changed here.
 */
export async function openGym({ shelf, given, day, hear = () => {}, wrote = () => {}, now = Date.now }) {
  const own = !given;
  const DRAFT = own ? 'draft' : 'sample-draft';
  const kept = shelf ? await shelf.use('kept') : new Map();
  if (!own && kept.get(SAMPLE_DAY) !== day && shelf) { // the made-up workouts moved along to this week, so changes to them start over
    await shelf.clear('sample').catch(() => {});
    await shelf.put('kept', [[SAMPLE_DAY, day], [DRAFT, undefined]]).catch(() => {});
  }
  let read = null; // everything at once, until something changes
  const book = await openJournal({ shelf, ...(own ? { table: 'gym', read: READ } : { table: 'sample', given }), join: together, now, hear(keys) { read = null; hear(keys); } });
  shelf?.listen((table, keys) => { if (table === 'kept' && keys.includes(DRAFT)) hear([]); });

  /** The pages of one kind. A damaged one is passed over, so it can't stop the rest from opening. */
  const all = (kind) => book.all(kind).filter(([, value]) => RIGHT[kind](value));
  const things = (kind) => all(kind).map(([id, value]) => ({ id, ...value }));
  /** Resolves to whether it was saved in this browser. Without storage it stays until the page closes, and that is no failure. */
  async function put(pages) {
    const saving = book.putAll(pages);
    wrote();
    return await saving || !shelf;
  }

  const gym = {
    book, keyFor,
    /** Whether what you change is still here tomorrow. */
    lasts: Boolean(shelf),
    /** { profile, bodyLogs, measurements, workouts, routines, exercises }: the same object until something changes. */
    get data() {
      if (read) return read;
      const days = all('body');
      return (read = {
        profile: RIGHT.profile(book.get('profile')) ? book.get('profile') : null,
        bodyLogs: days.filter(([, x]) => x.weightKg !== undefined).map(([date, { weightKg }]) => ({ date, weightKg })),
        measurements: days.filter(([, x]) => x.waistCm !== undefined || x.bodyFatPct !== undefined).map(([date, { weightKg, ...rest }]) => ({ date, ...rest })),
        workouts: things('workout').sort((a, b) => a.start - b.start),
        routines: things('routine'),
        exercises: all('exercise').map(([, value]) => value).sort((a, b) => a.name.localeCompare(b.name)),
      });
    },
    /** Only what you chose is saved, so a new device never sends what it assumed. */
    saveProfile: (chosen) => put([['profile', { ...gym.data.profile, ...chosen }]]),
    /** Adds to what was measured on the same day, so weight, waist and body fat can be saved apart. */
    saveBody: (date, numbers) => put([[`body/${date}`, { ...book.get(`body/${date}`), ...numbers }]]),
    /** Saves a finished workout. If it was saved before, from another tab, the sets of both stay. */
    saveWorkout({ id, ...workout }) {
      const key = keyFor('workout', id);
      const here = book.get(key);
      return put([[key, here ? together(key, undefined, { value: workout, at: 1 }, { value: here, at: 0 }) : workout]]);
    },
    /** Saves a workout that you changed. `began` is how it was when you started, and what another device did to it since stays. */
    saveEdited({ id: _, ...began }, { id, ...workout }) {
      const key = keyFor('workout', id);
      const here = book.get(key);
      return put([[key, same(here, began) ? workout : together(key, began, { value: workout, at: 1 }, here ? { value: here, at: 0 } : { gone: true, at: 0 })]]);
    },
    deleteWorkout: (id) => put([[keyFor('workout', id), undefined]]),
    saveRoutine: ({ id, ...routine }) => put([[keyFor('routine', id), routine]]),
    deleteRoutine: (id) => put([[keyFor('routine', id), undefined]]),
    saveExercise: (exercise) => put([[keyFor('exercise', exercise.name), exercise]]),

    /** The workout that is going on, or null. Every change to it is saved at once. */
    get draft() { return kept.get(DRAFT) ?? null; },
    async saveDraft(draft) {
      const saving = shelf ? shelf.put('kept', [[DRAFT, draft ?? undefined]]) : void kept.set(DRAFT, draft ?? undefined);
      hear([]);
      try { await saving; return true; } catch { return false; }
    },
    /** Whether a workout is going on with something filled in, which is only on this device. */
    get going() { return filledIn(gym.draft); },
    /** The same, also when it was started in another tab and this one didn't hear of it. */
    busy: async () => gym.going || filledIn(await shelf?.one('kept', DRAFT)),

    /** Everything as [key, value], to put in a file. */
    pages: () => [...['workout', 'body', 'routine', 'exercise'].flatMap((kind) => book.all(kind).map(([id, value]) => [`${kind}/${id}`, value])), ...(book.get('profile') ? [['profile', book.get('profile')]] : [])],
    /**
     * Adds pages from a file, as they are in pages(). Nothing here is deleted, and a workout that is in both keeps the sets
     * of both. With `wins` the file counts where both have anything else, as in the backup of the gym app. Nothing changes with `dry`.
     * Resolves to { saved, workouts, days, other }, how many of each are new or different.
     */
    async add(pages, { wins = false, dry = false } = {}) {
      const changes = [];
      const count = { workouts: 0, days: 0, other: 0 };
      for (const [key, value] of pages.filter(isSound)) {
        const here = book.get(key);
        const next = here === undefined ? value : wins && !key.startsWith('workout/') ? (/^(body\/|profile)/.test(key) ? { ...here, ...value } : value) : together(key, undefined, { value: here, at: 1 }, { value, at: 0 });
        if (same(here, next)) continue;
        changes.push([key, next]);
        count[key.startsWith('workout/') ? 'workouts' : key.startsWith('body/') ? 'days' : 'other']++;
      }
      return { ...count, saved: dry || !changes.length || await put(changes) };
    },
    /** Forgets all of it in this browser, also the workout that is going on. */
    async clear() { await book.clear(); await gym.saveDraft(null); },
    leave: () => book.leave(),
  };
  return gym;
}

/** Your own gym, or the made-up one of the sample with its Tuesday, as both pages open it. */
export async function gymOf(of, { tuesday, ...how }) {
  const shelf = await openGymShelf().catch((error) => { console.warn(`The gym can't be kept in this browser: ${error?.message}`); return null; });
  return openGym({ shelf, ...(of !== 'mine' && { given: (await import('./gymsample.js')).gymPages(tuesday), day: tuesday }), ...how });
}
/** What a gym looks like after a month, up to yesterday, for one that is still empty. */
export const exampleGym = async (today) => (await openGym({ shelf: null, given: (await import('./gymsample.js')).gymPages(today) })).data;

/* ---------- the gym in the rest of Araw ---------- */

export const minutesOf = (workout) => Math.max(1, Math.round((workout.end - workout.start) / 60000));
export const setsOf = (workout) => workout.exercises.reduce((sum, e) => sum + e.sets.length, 0);
const many = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const round = (n) => Math.round(n * 10) / 10;

const loadOf = ({ kg, reps }) => (kg ? `${kg} kg × ${reps}` : many(reps, 'rep'));

/** What the gym knows by day: a Map of a date to { workouts, weightKg }. */
export function byDay({ workouts, bodyLogs }) {
  const days = new Map();
  const on = (date) => { if (!days.has(date)) days.set(date, { workouts: [] }); return days.get(date); };
  for (const workout of workouts) on(keyOf(new Date(workout.start))).workouts.push(workout);
  for (const { date, weightKg } of bodyLogs) on(date).weightKg = weightKg;
  return days;
}
/** A day at the gym in one short line, such as "Push, 62 minutes. 71.8 kg." Empty when there was nothing. */
export function lineOf({ workouts = [], weightKg } = {}) {
  return [...workouts.map((w) => `${w.name}, ${many(minutesOf(w), 'minute')}.`), weightKg !== undefined && `${round(weightKg)} kg.`].filter(Boolean).join(' ');
}
/** The sets of a workout to read, such as "Dips: 12 reps, 10 reps." */
export const setsLine = ({ exercises }) => exercises.map((e) => `${e.name}: ${e.sets.map(loadOf).join(', ')}.`).join(' ');

/**
 * What a search can find: each workout and exercise once, at the last time you did it, and your weight.
 * `to` is its place on the Gym page.
 */
export function gymThings({ workouts, bodyLogs }, today) {
  const found = new Map();
  const see = (kind, title, words, w, detail) => {
    const key = `${kind}/${fold(title)}`;
    const before = found.get(key);
    if (before) before.times++; else found.set(key, { title, words, times: 1, to: `gym#history/${w.id}`, on: nearName(keyOf(new Date(w.start)), today), detail });
  };
  for (const w of workouts.toReversed()) {
    see('workout', w.name, 'gym workout training', w, many(minutesOf(w), 'minute'));
    for (const e of w.exercises) see('exercise', e.name, 'gym exercise training', w, loadOf(e.sets.reduce((best, set) => (set.kg > best.kg || (set.kg === best.kg && set.reps > best.reps) ? set : best), e.sets[0] ?? { kg: 0, reps: 0 })));
  }
  const weight = bodyLogs.at(-1);
  return [
    ...[...found.values()].map(({ times, on, detail, ...thing }) => ({ ...thing, detail: `Last ${on}, ${detail}${times > 1 ? `. ${times} times so far` : ''}` })),
    ...(weight ? [{ title: 'Your weight', words: 'gym body kg weigh', to: 'gym', detail: `${round(weight.weightKg)} kg ${nearName(weight.date, today)}` }] : []),
  ];
}
