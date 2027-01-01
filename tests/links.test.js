// What belongs together: workouts, to-dos and habits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { lookBack } from '../public/js/evening.js';
import { finishedBy, isTraining, nextTraining, sameThing, usualWorkout } from '../public/js/links.js';
import { asTask, parse } from '../public/js/parse.js';
import { lasting } from '../public/js/planner.js';
import { at } from '../public/js/time.js';

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const names = ['Push', 'Upper A'];
const time = (date, minute) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 0, minute).getTime(); };
const today = '2027-01-02';
const workout = (id, date, start, minutes = 60, name = 'Push') => ({ id, name, start: time(date, start), end: time(date, start + minutes), exercises: [] });
const task = (id, title, more) => ({ id, title, custom: true, made: time('2027-01-01', at(21)), minutes: 60, ...more });
const finished = (workouts, tasks, done = {}) => { const found = finishedBy({ workouts, tasks, done, today, names }); return found && [found.task.id, found.workout.id, found.day]; };

test('going to the gym is known by its name, and things about the gym are not', () => {
  for (const title of ['Gym', 'gym', 'Go to the gym', 'Morning workout', 'Leg day', 'Push day', 'Push workout', 'push', 'Upper A', 'Gym: upper a', 'Work out', 'Mag-gym', 'Strength training', 'Evening cardio']) assert.ok(isTraining(title, names), title);
  for (const title of ['Pay the gym', 'Buy gym shoes', 'Gym bag laundry', 'Back to work', 'Work', 'Training', 'Onboarding training', 'Math exercise', 'Call Lola', 'Full body of the essay', 'Pull request', 'Day', '', '💪']) assert.ok(!isTraining(title, names), title);
});

test('a to-do and a habit are the same thing by name, or when both are the gym', () => {
  assert.ok(sameThing('Read', ' read', names));
  assert.ok(sameThing('Exercise', 'Gym', names));
  assert.ok(!sameThing('Read', 'Read chapter 4', names));
  assert.ok(!sameThing('Gym', 'Buy gym shoes', names));
});

test('a workout finishes the to-do of its day, the nearest one first', () => {
  const planned = (id, date, start) => task(id, 'Gym', { dueDate: date, wish: { start, end: start + 60 }, at: { date, start, end: start + 60 } });
  assert.deepEqual(finished([workout('w', today, at(7, 20))], [planned('late', today, at(18)), planned('early', today, at(7))]), ['early', 'w', today]);
  assert.deepEqual(finished([workout('w', today, at(7))], [task('any', 'Gym')]), ['any', 'w', today], 'one without a day');
  assert.equal(finished([workout('w', today, at(7))], [planned('sunday', '2027-01-03', at(7))]), undefined, 'tomorrow is still to come');
  assert.equal(finished([workout('w', today, at(7))], [task('pay', 'Pay the gym')]), undefined);
  assert.equal(finished([workout('w', today, at(7))], [planned('done', today, at(7))], { done: true }), undefined);
});

test('a to-do with a deadline can be done before it, and not after', () => {
  assert.deepEqual(finished([workout('w', today, at(7))], [task('by', 'Gym', { dueDate: '2027-01-05' })]), ['by', 'w', today]);
  assert.equal(finished([workout('w', today, at(7))], [task('by', 'Gym', { dueDate: '2027-01-01' })]), undefined);
});

test('a workout from before the to-do was added finishes nothing', () => {
  assert.equal(finished([workout('w', today, at(7))], [task('again', 'Gym', { made: time(today, at(12)) })]), undefined);
});

test('a workout counts once, so a tick you take back stays away', () => {
  assert.equal(finished([workout('w', today, at(7))], [task('any', 'Gym', { workout: 'w' })]), undefined);
  assert.deepEqual(finished([workout('w', today, at(7)), workout('x', today, at(18))], [task('any', 'Gym', { workout: 'w' })]), ['any', 'x', today]);
});

test('a workout of yesterday that this device only hears of now still finishes its to-do', () => {
  const missed = task('fri', 'Gym', { dueDate: '2027-01-01', wish: { start: at(22), end: at(23) } });
  assert.deepEqual(finished([workout('w', '2027-01-01', at(22))], [missed]), ['fri', 'w', '2027-01-01']);
  assert.equal(finished([workout('w', '2027-01-01', at(22))], [task('any', 'Gym')]), undefined, 'but not one without a day');
});

test('the next workout is the first one still to come', () => {
  const place = (date, start) => ({ at: { date, start, end: start + 60 } });
  const tasks = [task('b', 'Gym', place('2027-01-04', at(7))), task('a', 'Leg day', place(today, at(18))), task('c', 'Dentist', place(today, at(12)))];
  const next = (now, done = {}) => nextTraining({ tasks, done, today, now, names });
  assert.deepEqual(next(at(9)), { id: 'a', date: today, start: at(18) });
  assert.equal(next(at(20)).id, 'b');
  assert.equal(next(at(9), { a: true }).id, 'b');
  assert.equal(nextTraining({ tasks: [], done: {}, today, now: 0, names }), undefined);
});

test('a workout on the calendar gets the length of your own workouts', () => {
  assert.equal(usualWorkout([]), 60);
  assert.equal(usualWorkout([45, 72, 88].map((m, i) => workout(`w${i}`, today, at(7), m))), 70);
  assert.equal(usualWorkout([workout('w', today, at(7), 1)]), 60, 'one that was only tried out says nothing');
  const usual = (title) => (isTraining(title) ? 75 : 30);
  const { start, end, guessed } = parse('Gym tomorrow 7am', at(12), today, { usual });
  assert.deepEqual([start, end, guessed], [at(7), at(8, 15), true]);
  assert.equal(parse('Gym tomorrow 7am 20 min', at(12), today, { usual }).end, at(7, 20));
  assert.equal(parse('Call Lola tomorrow 7am', at(12), today, { usual }).end, at(7, 30));
});

test('a length is only shown when you said it', () => {
  const typed = (text) => { const { guessed = false, ...found } = parse(text, at(12), today); return lasting({ custom: true, ...asTask(found), guessed }); };
  assert.equal(typed('Gym Sunday 7am'), undefined);
  assert.equal(typed('Buy load'), undefined);
  assert.equal(typed('Buy load 30 min'), 30);
  assert.equal(typed('Study Sunday 8-9:30pm'), 90);
  assert.equal(lasting({ custom: true, minutes: 30 }), undefined, 'a to-do from before this was known');
  assert.equal(lasting({ minutes: 30 }), 30, 'the sample says how long everything takes');
});

test('the evening counts a workout that was on no list', () => {
  const day = { today, now: at(22), over: true, events: [], tasks: [], done: {}, emails: [], answered: {} };
  const { told, stars } = lookBack({ ...day, workouts: [{ id: 'w', name: 'Push', at: at(7), minutes: 62 }] });
  assert.equal(told, 'You got through 1 workout.');
  assert.deepEqual(stars.map((s) => [s.title, s.when]), [['Push', '7:00 am, 1 h 2 min']]);
});

test('on your own day the sun only gives a look: whatever plans or adds something uses the real time', () => {
  for (const line of main.split('\n').filter((l) => /\b(parse|reading|planDay|freeSpot|savePlan)\(/.test(l) && /\bnow\b/.test(l))) assert.match(line, /now: realNow\(\)|realNow\(\)/, line.trim());
  assert.match(main, /if \(glancing\) glance = setTimeout\(glideBack, GLANCE\)/);
});
