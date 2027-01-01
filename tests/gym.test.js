// The gym on several devices, saving to the real server code. Above all: no set may ever get lost.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { asFile, readFile } from '../public/js/backup.js';
import { byDay, gymThings, idOf, isSound, KEY, lineOf, openGym, setsLine, together, twoLists } from '../public/js/gym.js';
import { gymPages } from '../public/js/gymsample.js';
import { openShelf } from '../public/js/shelf.js';
import worker from '../server/worker.js';
import { HOME, setUp } from './stand-in.js';
import { pretendIndexedDB } from './stand-in-shelf.js';

const START = new Date(2026, 11, 28, 18).getTime();
const MINUTE = 60000;
const sets = (...list) => list.map(([kg, reps]) => ({ kg, reps }));
const push = (id = 'workout-1', more) => ({ id, name: 'Push', start: START - 90 * MINUTE, end: START - 28 * MINUTE, exercises: [{ name: 'Bench press', sets: sets([60, 8], [60, 8]) }, { name: 'Dips', sets: sets([0, 12]) }], ...more });
const shelfOn = (db) => openShelf({ indexedDB: db, Channel: null, name: 'araw-gym', tables: ['kept', 'gym', 'sample'] });

async function world(t) {
  const all = setUp(t);
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const net = { down: false, lost: false };
  async function device({ signIn = true } = {}) {
    const web = all.browser();
    if (signIn) await web.signIn();
    const db = pretendIndexedDB();
    const open = async () => openGym({ shelf: await shelfOn(db) });
    const self = {
      web, db, gym: await open(),
      async ask(body) {
        if (net.down) throw new TypeError('Failed to fetch');
        const [status, answer] = await web.post('/api/gym', body);
        if (net.lost) throw new TypeError('The connection was lost');
        if (status !== 200) throw Object.assign(new Error(answer.error), { status });
        return answer;
      },
      sync: () => self.gym.book.exchange(self.ask),
      reload: async () => { self.gym = await open(); },
      workout: (id = 'workout-1') => self.gym.data.workouts.find((w) => w.id === id),
      reps: (name = 'Bench press', id) => self.workout(id)?.exercises.filter((e) => e.name === name).flatMap((e) => e.sets.map((s) => `${s.kg}x${s.reps}`)).sort(),
      edit: (change, id) => { const was = self.workout(id); const next = structuredClone(was); change(next); return self.gym.saveEdited(was, next); },
    };
    return self;
  }
  return { ...all, net, device, later: (ms) => t.mock.timers.setTime(Date.now() + ms) };
}
async function pair(t) {
  const w = await world(t);
  return { ...w, laptop: await w.device(), phone: await w.device() };
}

test('everything in the gym reaches the other device, and is still there after a reload', async (t) => {
  const { laptop, phone } = await pair(t);
  assert.deepEqual(laptop.gym.data, { profile: null, bodyLogs: [], measurements: [], workouts: [], routines: [], exercises: [] });
  assert.equal(await laptop.gym.saveWorkout(push()), true);
  await laptop.gym.saveBody('2026-12-28', { weightKg: 71.8 });
  await laptop.gym.saveBody('2026-12-28', { waistCm: 81 });
  await laptop.gym.saveRoutine({ id: 'routine-1', name: 'Quick', exercises: [{ name: 'Dips', sets: 3, reps: 10 }] });
  await laptop.gym.saveExercise({ name: 'Hip thrust', primary: ['glutes'], secondary: [] });
  await laptop.gym.saveProfile({ heightCm: 172, restSeconds: 60, bodyType: 'female', skinTone: 'dark' });
  await laptop.sync();
  await phone.sync();
  const data = {
    profile: { heightCm: 172, restSeconds: 60, bodyType: 'female', skinTone: 'dark' },
    bodyLogs: [{ date: '2026-12-28', weightKg: 71.8 }], measurements: [{ date: '2026-12-28', waistCm: 81 }],
    workouts: [push()], routines: [{ id: 'routine-1', name: 'Quick', exercises: [{ name: 'Dips', sets: 3, reps: 10 }] }],
    exercises: [{ name: 'Hip thrust', primary: ['glutes'], secondary: [] }],
  };
  assert.deepEqual(phone.gym.data, data);
  await phone.reload();
  assert.deepEqual(phone.gym.data, data);
  assert.equal(phone.gym.data, phone.gym.data, 'the same object until something changes');
  await phone.gym.deleteWorkout('workout-1');
  await phone.gym.deleteRoutine('routine-1');
  await phone.sync();
  await laptop.sync();
  assert.deepEqual([laptop.gym.data.workouts, laptop.gym.data.routines, laptop.gym.book.waiting], [[], [], 0]);
});

test('workouts logged without a connection on two devices are both kept', async (t) => {
  const { laptop, phone, net } = await pair(t);
  net.down = true;
  await laptop.gym.saveWorkout(push('workout-1'));
  await phone.gym.saveWorkout(push('workout-2', { name: 'Pull' }));
  await assert.rejects(phone.sync());
  await phone.reload();
  assert.equal(phone.gym.book.waiting, 1, 'still to be sent after a reload');
  net.down = false;
  for (const device of [phone, laptop, phone]) await device.sync();
  for (const device of [phone, laptop]) assert.deepEqual(device.gym.data.workouts.map((w) => w.name).sort(), ['Pull', 'Push']);
});

test('the sets that two devices add to the same workout all stay', async (t) => {
  const { laptop, phone, later } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.sync();
  await phone.sync();
  await phone.edit((w) => { w.exercises[0].sets.push({ kg: 62.5, reps: 6 }); w.exercises.push({ name: 'Squat', sets: sets([80, 5]) }); });
  later(1000);
  await laptop.edit((w) => { w.name = 'Chest day'; w.exercises[0].sets[1].reps = 9; w.exercises[0].sets.push({ kg: 65, reps: 4 }); });
  for (const device of [phone, laptop, phone]) await device.sync();
  for (const device of [phone, laptop]) {
    assert.deepEqual(device.reps(), ['60x8', '60x9', '62.5x6', '65x4']);
    assert.deepEqual([device.reps('Squat'), device.reps('Dips'), device.workout().name], [['80x5'], ['0x12'], 'Chest day']);
  }
});

test('a set or exercise that you delete stays deleted, unless the other device changed it', async (t) => {
  const { laptop, phone } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.sync();
  await phone.sync();
  await phone.edit((w) => { w.exercises.pop(); });
  await laptop.edit((w) => { w.exercises[0].sets.pop(); });
  for (const device of [phone, laptop, phone]) await device.sync();
  for (const device of [phone, laptop]) assert.deepEqual([device.reps(), device.reps('Dips')], [['60x8'], []]);
  // Now one deletes the whole workout while the other adds to it.
  await phone.gym.deleteWorkout('workout-1');
  await laptop.edit((w) => { w.exercises[0].sets.push({ kg: 60, reps: 10 }); });
  for (const device of [phone, laptop, phone]) await device.sync();
  for (const device of [phone, laptop]) assert.deepEqual(device.reps(), ['60x10', '60x8']);
});

test('no order of adding, changing and sending ever loses a set that nobody deleted', async (t) => {
  const { laptop, phone, later } = await pair(t);
  let dice = 20261231;
  const roll = (n) => { dice = (Math.imul(dice, 1103515245) + 12345) >>> 0; return (dice >>> 8) % n; };
  await laptop.gym.saveWorkout(push('workout-1', { exercises: [] }));
  await laptop.sync();
  await phone.sync();
  const added = [];
  for (let i = 0; i < 160; i++) {
    const device = roll(2) ? laptop : phone;
    later(roll(3) * 1000);
    if (roll(3) === 0) { await device.sync(); continue; }
    const name = ['Squat', 'Deadlift'][roll(2)];
    const set = { kg: i, reps: 1 + roll(12) }; // its weight tells it apart
    added.push(i);
    await device.edit((w) => { const e = w.exercises.find((x) => x.name === name); if (e) e.sets.splice(roll(e.sets.length + 1), 0, set); else w.exercises.push({ name, sets: [set] }); });
    if (roll(12) === 0) await device.reload();
  }
  for (const device of [phone, laptop, phone, laptop]) await device.sync();
  for (const device of [phone, laptop]) assert.deepEqual([...new Set(device.workout().exercises.flatMap((e) => e.sets.map((s) => s.kg)))].sort((a, b) => a - b), added);
  assert.deepEqual(phone.gym.data, laptop.gym.data);
});

test('an answer that never arrives does not double a set', async (t) => {
  const { laptop, phone, net } = await pair(t);
  net.lost = true;
  await laptop.gym.saveWorkout(push());
  await assert.rejects(laptop.sync());
  await laptop.edit((w) => { w.exercises[0].sets.push({ kg: 60, reps: 7 }); });
  net.lost = false;
  await laptop.sync();
  await phone.sync();
  for (const device of [phone, laptop]) assert.deepEqual([device.reps(), device.gym.data.workouts.length], [['60x7', '60x8', '60x8'], 1]);
});

test('weight on one device and waist on the other end up on the same day', async (t) => {
  const { laptop, phone } = await pair(t);
  await laptop.gym.saveBody('2026-12-28', { weightKg: 71.8 });
  await phone.gym.saveBody('2026-12-28', { waistCm: 81, bodyFatPct: 18 });
  await phone.gym.saveProfile({ heightCm: 172, restSeconds: 90, bodyType: 'male', skinTone: 'medium' });
  for (const device of [phone, laptop, phone]) await device.sync();
  await laptop.gym.saveProfile({ ...laptop.gym.data.profile, restSeconds: 60 });
  await phone.gym.saveProfile({ ...phone.gym.data.profile, skinTone: 'dark' });
  for (const device of [phone, laptop, phone]) await device.sync();
  for (const { gym } of [phone, laptop]) {
    assert.deepEqual([gym.data.bodyLogs, gym.data.measurements], [[{ date: '2026-12-28', weightKg: 71.8 }], [{ date: '2026-12-28', waistCm: 81, bodyFatPct: 18 }]]);
    assert.deepEqual(gym.data.profile, { heightCm: 172, restSeconds: 60, bodyType: 'male', skinTone: 'dark' });
  }
});

test('nothing in the database can be read, or moved to another workout or into the journal', async (t) => {
  const { laptop, rows, env } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.gym.saveBody('2026-12-28', { weightKg: 71.8 });
  await laptop.gym.saveExercise({ name: 'My secret curl', primary: ['biceps'], secondary: [] });
  await laptop.sync();
  const kept = rows('SELECT * FROM gym');
  assert.deepEqual(kept.map((r) => r.key).sort(), ['body/2026-12-28', `exercise/${idOf('My secret curl')}`, 'workout/workout-1']);
  assert.doesNotMatch(JSON.stringify(kept), /Push|Bench|71\.8|secret|biceps/);
  assert.deepEqual(rows('SELECT * FROM pages'), []);
  // A row under another name, or in another table, can't be opened.
  const workout = kept.find((r) => r.key.startsWith('workout/'));
  env.DB.raw.prepare('UPDATE gym SET value = ? WHERE key = ?').run(workout.value, 'body/2026-12-28');
  const [status] = await laptop.web.post('/api/gym', { after: [0, ''], items: [], now: Date.now() });
  assert.equal(status, 500);
  env.DB.raw.prepare("INSERT INTO pages SELECT owner, 'day/2026-12-28', value, at, seq FROM gym WHERE key = 'workout/workout-1'").run();
  assert.equal((await laptop.web.post('/api/journal', { after: [0, ''], items: [], now: Date.now() }))[0], 500);
});

test('the server keeps gym pages and journal pages apart, and refuses what is neither', async (t) => {
  const { laptop, rows } = await pair(t);
  const send = (path, item, more) => laptop.web.post(path, { after: [0, ''], now: Date.now(), items: [{ at: Date.now(), base: 0, value: '{}', ...item }], ...more });
  for (const key of ['entry/2026-12-28', 'day/2026-12-28', 'lock', 'workout/', 'workout/a b', `workout/${'a'.repeat(81)}`, 'body/today', 'profile/2', 'workout/a/b']) assert.equal((await send('/api/gym', { key }))[0], 400, key);
  for (const key of ['workout/a', 'body/2026-12-28', 'profile']) assert.equal((await send('/api/journal', { key }))[0], 400, key);
  for (const key of ['workout/a', 'body/2026-12-28', 'routine/b', 'exercise/c', 'profile']) assert.equal((await send('/api/gym', { key }))[0], 200, key);
  assert.equal(rows('SELECT * FROM gym').length, 5);
  assert.equal((await send('/api/gym', { key: 'workout/a', value: `"${'x'.repeat(300000)}"` }))[0], 400);
});

test('only your own account can read your gym, and signing out or deleting everything covers it too', async (t) => {
  const { laptop, phone, browser, rows, env } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.sync();
  assert.equal((await browser().post('/api/gym', { after: [0, ''], items: [], now: Date.now() }))[0], 401);
  const outside = await worker.fetch(new Request(`${HOME}/api/gym`, { method: 'POST', headers: { origin: 'https://elsewhere.example', 'content-type': 'application/json' }, body: '{}' }), env, { waitUntil() {} });
  assert.notEqual(outside.status, 200);
  await phone.sync();
  assert.equal((await phone.web.post('/api/erase', {}))[0], 200);
  assert.deepEqual(rows('SELECT * FROM gym'), []);
  await phone.gym.leave();
  assert.equal(phone.gym.data.workouts.length, 1, 'what this device has is still here');
  await phone.web.signIn();
  await phone.sync();
  assert.equal(rows('SELECT * FROM gym').length, 1);
});

test('the daily clean-up never touches the gym', async (t) => {
  const { laptop, rows, env, later } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.gym.saveWorkout(push('workout-2'));
  await laptop.gym.deleteWorkout('workout-2');
  await laptop.sync();
  const before = rows('SELECT * FROM gym');
  later(900 * 86400000);
  await worker.scheduled({ scheduledTime: Date.now() }, env, { waitUntil: (p) => p });
  assert.deepEqual(rows('SELECT * FROM gym'), before);
});

test('the workout that is going on stays on its device, also after a reload, until it is saved', async (t) => {
  const { laptop, phone } = await pair(t);
  const draft = { name: 'Push', start: START, exercises: [{ name: 'Dips', sets: [{ kg: '', reps: '', done: false }] }] };
  assert.deepEqual([laptop.gym.draft, await laptop.gym.busy()], [null, false]);
  await laptop.gym.saveDraft(draft);
  assert.equal(await laptop.gym.busy(), false, 'nothing is filled in yet');
  draft.exercises[0].sets[0].reps = '12';
  await laptop.gym.saveDraft(structuredClone(draft));
  assert.equal(await laptop.gym.busy(), true, 'typed but not ticked yet');
  draft.exercises[0].sets[0].done = true;
  await laptop.gym.saveDraft(structuredClone(draft));
  await laptop.reload();
  assert.deepEqual([laptop.gym.draft, await laptop.gym.busy()], [draft, true]);
  await laptop.sync();
  await phone.sync();
  assert.equal(phone.gym.draft, null);
  await laptop.gym.saveDraft(null);
  await laptop.reload();
  assert.equal(laptop.gym.draft, null);
});

test('without room or without storage, nothing claims to be saved', async () => {
  const db = pretendIndexedDB();
  const gym = await openGym({ shelf: await shelfOn(db) });
  db.full = true;
  assert.deepEqual([await gym.saveWorkout(push()), await gym.saveDraft({ exercises: [] })], [false, false]);
  assert.equal(gym.data.workouts.length, 1, 'it is on the screen until the page closes');
  db.full = false;
  assert.equal(await gym.saveBody('2026-12-28', { weightKg: 70 }), true);
  const again = await openGym({ shelf: await shelfOn(db) });
  assert.equal(again.data.workouts.length, 1, 'what had no room before went along');
  const loose = await openGym({ shelf: null });
  assert.equal(loose.lasts, false);
  await loose.saveWorkout(push());
  await loose.saveDraft({ exercises: [] });
  assert.deepEqual([loose.data.workouts.length, loose.draft], [1, { exercises: [] }]);
});

test("changes to the sample stay for its week, and never mix with your own gym", async () => {
  const db = pretendIndexedDB();
  const sample = async (day) => openGym({ shelf: await shelfOn(db), given: gymPages(day), day });
  const mika = await sample('2026-12-29');
  assert.equal(mika.data.workouts.length, 20);
  await mika.saveWorkout(push('workout-mine'));
  await mika.deleteWorkout('sample-1');
  await mika.saveDraft({ name: 'x', start: 1, exercises: [] });
  const again = await sample('2026-12-29');
  assert.deepEqual([again.data.workouts.length, Boolean(again.draft), again.data.workouts.some((w) => w.id === 'sample-1')], [20, true, false]);
  const own = await openGym({ shelf: await shelfOn(db) });
  assert.deepEqual([own.data.workouts, own.draft, own.book.waiting], [[], null, 0]);
  const nextWeek = await sample('2027-01-05');
  assert.deepEqual([nextWeek.data.workouts.length, nextWeek.draft, nextWeek.data.workouts.some((w) => w.id === 'workout-mine')], [20, null, false]);
});

test("Mika's gym is sound, ends the day before, and starts before class", () => {
  const pages = Object.entries(gymPages('2026-12-29'));
  for (const page of pages) assert.ok(isSound(page), page[0]);
  const days = byDay({ workouts: pages.filter(([k]) => k.startsWith('workout/')).map(([, w]) => w), bodyLogs: pages.filter(([k]) => k.startsWith('body/')).map(([k, v]) => ({ date: k.slice(5), ...v })) });
  const dates = [...days.keys()].sort();
  assert.deepEqual([dates[0], dates.at(-1), days.get('2026-12-29').workouts.length], ['2026-11-29', '2026-12-29', 0]);
  for (const { workouts } of days.values()) for (const w of workouts) assert.ok(new Date(w.start).getHours() < 7 && new Date(w.end).getHours() < 8);
});

test('two versions of a list of sets keep what either added and drop what one took away', () => {
  const [a, b, c, d] = sets([60, 8], [60, 8], [70, 5], [80, 3]);
  assert.deepEqual(twoLists([a, b], [a, b, c], [a, b, d]), [a, b, c, d]);
  assert.deepEqual(twoLists([a, b], [a, b, c], [a, b, c]), [a, b, c]);
  assert.deepEqual(twoLists([a, b, c], [a, b], [a, b, c]), [a, b]);
  assert.deepEqual(twoLists([a, b, c], [a, c], [a, b, c, d]), [a, c, b, d], 'unclear, so all of them stay');
  assert.deepEqual(twoLists([a], [c], [d]), [c, d], 'both changed the same set');
  assert.deepEqual(twoLists(undefined, [a], [a, c]), [a, c]);
});

test('a page made on two devices apart is put together the same way on both', () => {
  const mine = { value: { name: 'Push', start: 1, end: 5, exercises: [{ name: 'Dips', sets: sets([0, 10]) }] }, at: 2 };
  const theirs = { value: { name: 'Chest', start: 1, end: 9, exercises: [{ name: 'Squat', sets: sets([80, 5]) }] }, at: 1 };
  const sorted = (w) => ({ ...w, exercises: [...w.exercises].sort((a, b) => (a.name < b.name ? -1 : 1)) });
  assert.deepEqual(sorted(together('workout/a', undefined, mine, theirs)), sorted(together('workout/a', undefined, theirs, mine)));
  assert.equal(together('workout/a', undefined, mine, theirs).name, 'Push');
});

test('a file adds to the gym without deleting, and only what is sound comes in', async () => {
  const gym = await openGym({ shelf: await shelfOn(pretendIndexedDB()) });
  await gym.saveWorkout(push());
  await gym.saveBody('2026-12-28', { weightKg: 71.8 });
  const file = [
    ['workout/workout-1', { ...push(), id: undefined, exercises: [{ name: 'Bench press', sets: sets([60, 8], [60, 8], [60, 5]) }] }],
    ['workout/workout-9', { name: 'Legs', start: 1, end: 2, exercises: [] }], ['body/2026-12-28', { weightKg: 70, waistCm: 80 }],
    ['workout/bad', { name: 'x' }], ['entry/2026-12-28', { text: 'no' }], ['profile', { heightCm: '172' }], 'nonsense', null, ['body/2026-12-29', {}],
  ].map((page) => (page?.[1]?.id === undefined && page?.[1] && typeof page[1] === 'object' ? [page[0], JSON.parse(JSON.stringify(page[1]))] : page));
  assert.deepEqual(await gym.add(file, { dry: true }), { workouts: 2, days: 1, other: 0, saved: true });
  assert.equal(gym.data.workouts.length, 1, 'a dry run changes nothing');
  await gym.add(file);
  assert.deepEqual([gym.data.workouts.length, gym.data.bodyLogs[0].weightKg, gym.data.measurements[0].waistCm], [2, 71.8, 80], 'what is here counts');
  assert.deepEqual(gym.data.workouts.find((w) => w.id === 'workout-1').exercises.map((e) => e.sets.length), [3, 1]);
  await gym.add(file, { wins: true });
  assert.equal(gym.data.bodyLogs[0].weightKg, 70, "and in the gym's own backup, the file does");
  // Sets logged after the backup was made stay, also with a backup that counts.
  await gym.saveWorkout(push('workout-1', { exercises: [{ name: 'Bench press', sets: sets([60, 8], [60, 8], [60, 5], [65, 3]) }, { name: 'Squat', sets: sets([80, 5]) }] }));
  await gym.add(file, { wins: true });
  assert.deepEqual(gym.data.workouts.find((w) => w.id === 'workout-1').exercises.map((e) => [e.name, e.sets.length]).sort(), [['Bench press', 4], ['Dips', 1], ['Squat', 1]]);
  assert.deepEqual(await gym.add(gym.pages()), { workouts: 0, days: 0, other: 0, saved: true });
});

test('a device that knows no height yet never sends one that it assumed', async (t) => {
  const { laptop, phone, later } = await pair(t);
  await phone.gym.saveProfile({ heightCm: 172 });
  await phone.gym.saveProfile({ restSeconds: 120, bodyType: 'female', skinTone: 'dark' });
  await phone.sync();
  later(5000);
  await laptop.gym.saveProfile({ restSeconds: 60 }); // before it has read what is online
  await laptop.sync();
  await phone.sync();
  for (const { gym } of [laptop, phone]) assert.deepEqual(gym.data.profile, { heightCm: 172, restSeconds: 60, bodyType: 'female', skinTone: 'dark' });
});

test('a damaged page is passed over, and stays where it is', async (t) => {
  const { laptop, phone } = await pair(t);
  await laptop.gym.saveWorkout(push());
  await laptop.gym.book.putAll([['workout/x', {}], ['workout/y', { ...push(), start: 1e300 }], ['routine/z', { name: 'No exercises' }], ['exercise/a', { name: 5 }], ['body/2026-12-28', { weightKg: 'heavy' }], ['profile', { heightCm: 'tall' }]]);
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(phone.gym.data, { profile: null, bodyLogs: [], measurements: [], workouts: [push()], routines: [], exercises: [] });
  assert.doesNotThrow(() => [byDay(phone.gym.data), gymThings(phone.gym.data, '2026-12-28')]);
  assert.equal(phone.gym.pages().length, 7, 'and the download has all of it');
});

test('a page that slept can finish a workout again without losing what was finished', async () => {
  const gym = await openGym({ shelf: await shelfOn(pretendIndexedDB()) });
  const whole = push('workout-1', { exercises: [{ name: 'Bench press', sets: sets([60, 8], [62.5, 6], [65, 4]) }] });
  await gym.saveWorkout(whole);
  await gym.saveWorkout(push('workout-1', { exercises: [{ name: 'Bench press', sets: sets([60, 8]) }] }));
  assert.equal(gym.data.workouts[0].exercises[0].sets.length, 3);
  await gym.saveWorkout(whole);
  assert.equal(gym.data.workouts[0].exercises[0].sets.length, 3, 'and pressing it twice adds nothing');
});

test('a tab that is still open starts over once another tab has signed out', async (t) => {
  const { laptop } = await pair(t);
  const db = pretendIndexedDB();
  const tabs = new Set();
  class Channel { // as between two tabs of one browser
    constructor(name) { this.name = name; tabs.add(this); }
    addEventListener(_, hear) { this.hear = hear; }
    postMessage(data) { for (const tab of tabs) if (tab !== this && tab.name === this.name) tab.hear({ data: structuredClone(data) }); }
    close() { tabs.delete(this); }
  }
  const open = async () => openGym({ shelf: await openShelf({ indexedDB: db, Channel, name: 'araw-gym', tables: ['kept', 'gym', 'sample'] }) });
  await laptop.gym.saveWorkout(push());
  await laptop.sync();
  const [front, gymTab] = [await open(), await open()];
  for (const tab of [front, gymTab]) await tab.book.exchange(laptop.ask);
  assert.deepEqual([front, gymTab].map((tab) => tab.data.workouts.length), [1, 1]);
  await front.clear();
  assert.equal(gymTab.data.workouts.length, 0);
  await gymTab.book.exchange(laptop.ask); // signed in again, and this tab is the first to ask
  assert.equal((await open()).data.workouts.length, 1, 'all of it is read again');
});

test('a day at the gym fits in one line', () => {
  const days = byDay({ workouts: [push()], bodyLogs: [{ date: '2026-12-28', weightKg: 71.84 }, { date: '2026-12-27', weightKg: 72 }] });
  assert.equal(lineOf(days.get('2026-12-28')), 'Push, 62 minutes. 71.8 kg.');
  assert.equal(lineOf(days.get('2026-12-27')), '72 kg.');
  assert.equal(lineOf(undefined), '');
  assert.ok([idOf('Hip thrust'), idOf('日本'), idOf('')].every((id) => KEY.test(`exercise/${id}`)));
  assert.equal(new Set(Array.from({ length: 5000 }, (_, i) => idOf(`Exercise ${i}`))).size, 5000);
});

test('years of workouts reach a new device in small parts', async (t) => {
  const { laptop, phone } = await pair(t);
  const many = Array.from({ length: 90 }, (_, i) => push(`workout-${i}`, { exercises: Array.from({ length: 6 }, (_, j) => ({ name: `${randomBytes(6).toString('hex')} ${j}`, sets: sets(...Array(4).fill([60 + i, 8])) })) }));
  for (const w of many) await laptop.gym.saveWorkout(w);
  await laptop.sync();
  await phone.sync();
  assert.deepEqual([phone.gym.data.workouts.length, phone.gym.book.waiting, laptop.gym.book.waiting], [90, 0, 0]);
  assert.deepEqual(phone.gym.data, laptop.gym.data);
});

test('the search finds each workout and exercise once, at the last time you did it', async () => {
  const data = { bodyLogs: [{ date: '2026-12-20', weightKg: 72 }, { date: '2026-12-27', weightKg: 71.84 }], workouts: [
    push('one', { start: START - 7 * 1440 * MINUTE, end: START - 7 * 1440 * MINUTE + 50 * MINUTE }),
    { id: 'two', name: 'Legs', start: START - 2 * 1440 * MINUTE, end: START - 2 * 1440 * MINUTE + 61 * MINUTE, exercises: [{ name: 'Squat', sets: sets([80, 5], [90, 3], [90, 4]) }] },
    push('three'),
  ] };
  const found = gymThings(data, '2026-12-28');
  assert.deepEqual(found.map((x) => [x.title, x.to, x.detail]), [
    ['Push', 'gym#history/three', 'Last today, 62 minutes. 2 times so far'],
    ['Bench press', 'gym#history/three', 'Last today, 60 kg × 8. 2 times so far'],
    ['Dips', 'gym#history/three', 'Last today, 12 reps. 2 times so far'],
    ['Legs', 'gym#history/two', 'Last Dec 26, 61 minutes'],
    ['Squat', 'gym#history/two', 'Last Dec 26, 90 kg × 4'],
    ['Your weight', 'gym', '71.8 kg yesterday'],
  ]);
  assert.deepEqual(gymThings({ workouts: [], bodyLogs: [] }, '2026-12-28'), []);
  const example = gymThings((await openGym({ shelf: null, given: gymPages('2026-12-29') })).data, '2026-12-29');
  assert.equal(new Set(example.map((x) => x.title)).size, example.length, 'nothing twice');
});

test('a download has every workout, to read and to put back', async () => {
  const [before, after] = [await openGym({ shelf: null }), await openGym({ shelf: null })];
  await before.saveWorkout(push('one', { name: 'Push </script><b>' }));
  await before.saveBody('2026-12-28', { weightKg: 71.8, waistCm: 80 });
  await before.saveBody('2026-12-26', { weightKg: 72 });
  await before.saveProfile({ heightCm: 172, restSeconds: 60, bodyType: 'female', skinTone: 'dark' });
  await before.saveExercise({ name: 'Hip thrust', primary: ['glutes'], secondary: [] });
  const empty = { date: '2026-12-29', done: {}, answered: {}, plan: {}, tasks: [], events: [], changed: {}, projects: {} };
  const file = asFile({ pages: [['entry/2026-12-28', { text: 'Tired.' }]], state: empty, gym: { pages: before.pages(), data: before.data }, photos: new Map(), today: '2026-12-29', made: START }).join('');
  assert.ok(file.includes('Gym: Push &lt;/script&gt;&lt;b&gt;, 62 minutes. 71.8 kg.') && file.includes(setsLine(push())), 'on the page of its day');
  assert.ok(file.includes('Gym: 72 kg.'), 'a day with nothing else has a page too');
  assert.ok(!file.includes('<b>'), 'nothing in it is taken for part of the page');
  const found = await readFile((async function* () { yield file; })());
  assert.deepEqual(await after.add(found.gym, { dry: true }), { workouts: 1, days: 2, other: 2, saved: true });
  assert.deepEqual(after.data.workouts, []);
  await after.add(found.gym);
  assert.deepEqual(after.data, before.data);
  assert.deepEqual(await after.add(found.gym), { workouts: 0, days: 0, other: 0, saved: true }, 'a second time changes nothing');
  const old = asFile({ pages: [], state: empty, photos: new Map(), today: '2026-12-29', made: START }).join('');
  assert.deepEqual((await readFile((async function* () { yield old; })())).gym, [], 'a file from before the gym still opens');
});
