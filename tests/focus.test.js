// The focus timer counts from the clock on the wall, so a sleeping tab can't make it wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, countdown, hurry, lengths, pause, resume, spent } from '../public/js/focus.js';

const task = { id: 'lab', title: 'Finish the lab report', minutes: 90 };
const MIN = 60000;

test('time passes only while it is running', () => {
  let run = begin(task, 30, 1000);
  assert.equal(run.total, 30 * MIN);
  assert.equal(spent(run, 1000 + 10 * MIN), 10 * MIN);
  run = pause(run, 1000 + 10 * MIN);
  assert.equal(spent(run, 1000 + 500 * MIN), 10 * MIN);
  run = resume(run, 1000 + 500 * MIN);
  assert.equal(spent(run, 1000 + 505 * MIN), 15 * MIN);
});

test('it never goes past the end, or backwards when the clock is changed', () => {
  const run = begin(task, 10, 5 * MIN);
  assert.equal(spent(run, 900 * MIN), 10 * MIN);
  assert.equal(spent(run, 0), 0);
});

test('fast forward finishes the rest in a few seconds, however long it is', () => {
  for (const minutes of [5, 120]) {
    const run = hurry(begin(task, minutes, 0), 2 * MIN);
    assert.equal(spent(run, 2 * MIN), 2 * MIN);
    assert.ok(spent(run, 2 * MIN + 8000) < run.total);
    assert.ok(run.total - spent(run, 2 * MIN + 9000) < 1);
  }
  const paused = pause(hurry(begin(task, 60, 0), 0), 4500);
  assert.equal(paused.spent, 30 * MIN);
  assert.equal(resume(paused, 0).speed, 1, 'it goes on at the normal speed');
});

test('the time left reads like a clock, and says 0:00 only at the end', () => {
  assert.equal(countdown(90 * MIN), '1:30:00');
  assert.equal(countdown(90 * MIN - 1000), '1:29:59');
  assert.equal(countdown(24 * MIN + 10000), '24:10');
  assert.equal(countdown(7000), '0:07');
  assert.equal(countdown(1), '0:01');
  assert.equal(countdown(0), '0:00');
});

test("the task's own length is one of the choices", () => {
  assert.ok(lengths(35).includes(35));
  assert.deepEqual(lengths(35), [...lengths(35)].sort((a, b) => a - b));
  assert.equal(lengths(30).filter((m) => m === 30).length, 1);
});
