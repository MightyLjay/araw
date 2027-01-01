// What quick add shows while you type.
import assert from 'node:assert/strict';
import test from 'node:test';
import { events as sample } from '../public/js/data.js';
import { asTask, parse } from '../public/js/parse.js';
import { reading } from '../public/js/reading.js';
import { at } from '../public/js/time.js';

const today = '2026-12-29'; // a Tuesday
const events = sample.map((e) => ({ ...e, date: today }));
const read = (text, now = at(7, 40)) => reading(text, { now, today, events });

test('an empty box shows nothing', () => {
  assert.equal(read(''), null);
  assert.equal(read('   '), null);
});

test('a time makes it an event, and shows its place', () => {
  const found = read('Call Lola Friday 7pm');
  assert.equal(found.kind, 'event');
  assert.equal(found.title, 'Call Lola');
  assert.equal(found.when, 'on your calendar Friday, 7:00 pm to 7:30 pm');
  assert.deepEqual([found.slot.date, found.slot.start, found.slot.end], ['2027-01-01', at(19), at(19, 30)]);
  assert.equal(read('Defense Jan 7 3pm 1h30').when, 'on your calendar Thu, Jan 7, 3:00 pm to 4:30 pm');
  assert.equal(read('Reading week all day').when, 'on your calendar today, all day');
});

test('no time makes it a to-do, with its deadline, and its length only if you said one', () => {
  assert.deepEqual(read('Buy load 10 min'), { kind: 'task', title: 'Buy load', when: '10 min' });
  assert.equal(read('Essay due Monday 5pm').when, 'due Monday, 5:00 pm');
  assert.equal(read('Groceries tomorrow').when, 'due tomorrow');
  assert.equal(read('Report due Jan 9').when, 'due Sat, Jan 9');
  assert.equal(read('Report due Jan 9 1h30').when, '1 h 30 min, due Sat, Jan 9');
  assert.equal(read('Buy load').when, 'on your to-do list');
});

test('it says what is in the way, and only then', () => {
  assert.equal(read('Dentist 5pm').clash, 'overlaps your shift');
  assert.equal(read('Dentist 2pm').clash, null);
  assert.equal(read('Dentist tomorrow 5pm').clash, null);
  assert.equal(read('Holiday all day').clash, null);
});

test("words that can't be read yet get a hint", () => {
  assert.match(read('7pm').problem, /name/);
  assert.match(read('Sleep 30 hours').problem, /longer than/);
});

test('while you type, letter by letter, it never breaks and always agrees with what Add will do', () => {
  for (const text of ['Call Lola Friday 7pm', 'Shift 10-6am', 'Essay due Monday 5pm for 1h30', 'Gym tomorrow morning at 6', 'Trip Jan 3 all day', 'Quiz 13:00-14:30', 'Dentist in 2 hours']) {
    for (let n = 1; n <= text.length; n++) {
      const typed = text.slice(0, n);
      const found = read(typed);
      const { error, ...added } = parse(typed, at(7, 40), today);
      if (error) { assert.equal(found.problem, error); continue; }
      assert.equal(found.title, asTask(added).title);
      assert.equal(found.kind, added.type);
      assert.doesNotMatch(found.when, /undefined|NaN|null/, typed);
    }
  }
});
