import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from '../public/js/data.js';
import { briefing, plain } from '../public/js/briefing.js';
import { freeTime, planDay, planned } from '../public/js/planner.js';
import { asTask, parse } from '../public/js/parse.js';
import { colours } from '../public/js/sky.js';
import { DAY_END, DAY_START, at, clock, duration } from '../public/js/time.js';

const day = (over = {}) => ({ now: at(7, 40), events: sample.events, tasks: sample.tasks, emails: sample.emails, done: {}, answered: {}, plan: {}, rains: sample.rains, tomorrow: { time: at(8, 30), text: 'Software Engineering' }, ...over });
const everyMinute = Array.from({ length: DAY_END - DAY_START + 1 }, (_, i) => DAY_START + i);
const allDone = Object.fromEntries(sample.tasks.map((t) => [t.id, true]));
const allAnswered = Object.fromEntries(sample.emails.map((m) => [m.id, true]));

test('times read naturally', () => {
  assert.equal(clock(at(0, 5)), '12:05 am');
  assert.equal(clock(at(12)), '12:00 pm');
  assert.equal(duration(80), '1 hour 20 minutes');
  assert.equal(duration(1), '1 minute');
});

test('the morning briefing says what the page opens with', () => {
  const b = briefing(day());
  assert.equal(b.greeting, 'Good morning');
  assert.equal(plain(b.headline), 'Data Structures starts in 1 hour 20 minutes.');
  assert.deepEqual(b.sentences.map(plain), [
    'Prof. Villanueva needs your three thesis titles by 11:00 am. 2 more emails need a reply.',
    'You have 3 hours 10 minutes free from 1:10 pm, enough to finish the lab report.',
    'Rain starts around 4:00 pm, before your shift, so take an umbrella.',
  ]);
});

test('a deadline during an event is moved to before the event', () => {
  const b = briefing(day({ now: at(14, 30) }));
  assert.match(plain(b.sentences[0]), /Internship Fair needs a yes .* by 6:00 pm, so reply before your shift starts\./);
});

test('the briefing holds up at every minute, however much is done', () => {
  const plan = planDay({ ...day() }).plan;
  for (const over of [{}, { plan }, { plan, done: allDone }, { done: allDone, answered: allAnswered }, { tasks: [], emails: [], events: [] }]) {
    for (const now of everyMinute) {
      const b = briefing(day({ ...over, now }));
      const text = [b.headline, ...b.sentences].map(plain).join(' ');
      assert.doesNotMatch(text, /undefined|NaN|null|-\d| 0 (minutes|hours)/, `${clock(now)}: ${text}`);
      assert.ok(b.sentences.length <= 4);
    }
  }
});

test('planned tasks never overlap each other or an event, and meet their deadline', () => {
  for (const now of everyMinute) {
    const { plan, noRoom } = planDay(day({ now }));
    const slots = planned(sample.tasks, plan);
    assert.equal(slots.length + noRoom.length, sample.tasks.length);
    const blocks = [...slots, ...sample.events].sort((a, b) => a.start - b.start);
    blocks.slice(1).forEach((b, i) => assert.ok(b.start >= blocks[i].end, `${clock(now)}: ${b.title} overlaps ${blocks[i].title}`));
    slots.forEach((s) => assert.ok(s.start >= now && s.end <= (s.due ?? Infinity)));
  }
});

test('planning again keeps slots ahead and moves the ones that were missed', () => {
  const morning = planDay(day()).plan;
  const later = planDay(day({ now: at(14, 45), plan: morning })).plan;
  assert.equal(later.quiz, morning.quiz);
  assert.ok(later.bill >= at(14, 45));
});

test('free time leaves room around events', () => {
  assert.deepEqual(freeTime([{ start: at(9), end: at(10) }], [], at(8), at(11)), [{ start: at(8), end: at(8, 50) }, { start: at(10, 10), end: at(11) }]);
});

test('quick add tells events from tasks', () => {
  const today = '2026-12-29'; // a Tuesday
  const p = (text, now = at(7, 40)) => { const { date, ...rest } = parse(text, now, today); assert.ok(!date || date === today); return rest; };
  assert.deepEqual(p('call Lola 7pm'), { type: 'event', title: 'Call Lola', start: at(19), end: at(19, 30) });
  assert.deepEqual(p('gym 7:30 pm for 1.5 hours'), { type: 'event', title: 'Gym', start: at(19, 30), end: at(21) });
  assert.deepEqual(p('study group 1-3pm'), { type: 'event', title: 'Study group', start: at(13), end: at(15) });
  assert.deepEqual(p('brunch 11-1pm'), { type: 'event', title: 'Brunch', start: at(11), end: at(13) });
  assert.deepEqual(p('dentist at 7'), { type: 'event', title: 'Dentist', start: at(19), end: at(19, 30) });
  assert.deepEqual(p('dentist at 9'), { type: 'event', title: 'Dentist', start: at(9), end: at(9, 30) });
  assert.deepEqual(p('review at 3', at(1)), { type: 'event', title: 'Review', start: at(15), end: at(15, 30) });
  assert.deepEqual(p('gym at 7', at(1)), { type: 'event', title: 'Gym', start: at(7), end: at(7, 30) });
  assert.deepEqual(p('standup 14:15 15 min'), { type: 'event', title: 'Standup', start: at(14, 15), end: at(14, 30) });
  assert.deepEqual(p('flight 2am'), { type: 'event', title: 'Flight', start: at(2), end: at(2, 30) });
  assert.deepEqual(p('party 10pm-1am'), { type: 'event', title: 'Party', start: at(22), end: at(25) });
  assert.deepEqual(p('buy load 10 min'), { type: 'task', title: 'Buy load', minutes: 10 });
  assert.deepEqual(p('read chapter 4'), { type: 'task', title: 'Read chapter 4', minutes: 30 });
  assert.deepEqual(p('essay 1 h 30 min'), { type: 'task', title: 'Essay', minutes: 90 });
  assert.ok(p('   ').error);
  assert.ok(p('7pm').error);
});

test('quick add understands days', () => {
  const on = (text, now = at(12)) => { const r = parse(text, now, '2026-12-29'); return [r.title, r.date ?? r.dueDate, r.start]; };
  assert.deepEqual(on('Lunch tomorrow 12pm'), ['Lunch', '2026-12-30', at(12)]);
  assert.deepEqual(on('Call Lola Friday 7pm'), ['Call Lola', '2027-01-01', at(19)]);
  assert.deepEqual(on('dentist on Fri at 3pm'), ['Dentist', '2027-01-01', at(15)]);
  assert.deepEqual(on('dentist next Friday 3pm'), ['Dentist', '2027-01-08', at(15)]);
  assert.deepEqual(on('gym Tuesday 9am'), ['Gym', '2027-01-05', at(9)], 'nine has already passed today');
  assert.deepEqual(on('gym Tuesday 5pm'), ['Gym', '2026-12-29', at(17)]);
  assert.deepEqual(on('interview Jan 5 10am'), ['Interview', '2027-01-05', at(10)]);
  assert.deepEqual(on('interview 5th January 10am'), ['Interview', '2027-01-05', at(10)]);
  assert.deepEqual(on('submit essay due Friday'), ['Submit essay', '2027-01-01', undefined]);
  assert.deepEqual(on("review for Thursday's quiz"), ["Review for Thursday's quiz", undefined, undefined]);
  assert.deepEqual(on('mark 10 papers'), ['Mark 10 papers', undefined, undefined]);
  assert.deepEqual(on('trip Feb 31'), ['Trip Feb 31', undefined, undefined]);
  assert.deepEqual(parse('holiday Wednesday all day', at(12), '2026-12-29'), { type: 'event', title: 'Holiday', allDay: true, date: '2026-12-30', last: '2026-12-30' });
});

test('everything typed under To do goes on the list, with or without a time', () => {
  const on = (text) => asTask(parse(text, at(12), '2026-12-29'));
  assert.deepEqual(on('buy load 10 min'), { title: 'Buy load', minutes: 10 });
  assert.deepEqual(on('essay due Friday'), { title: 'Essay', minutes: 30, dueDate: '2027-01-01' });
  assert.deepEqual(on('study math Friday 8-9:30pm'), { title: 'Study math', minutes: 90, dueDate: '2027-01-01', wish: { start: at(20), end: at(21, 30) } });
  assert.deepEqual(on('holiday Wednesday all day'), { title: 'Holiday', minutes: 30, dueDate: '2026-12-30', wish: { allDay: true } });
});

test('white text stays readable on the sky all day', () => {
  const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const t of everyMinute) {
    for (const colour of colours(t).slice(0, 2)) {
      const ratio = 1.05 / (light(colour) + 0.05);
      assert.ok(ratio >= 4.5, `${clock(t)}: ${ratio.toFixed(2)}`);
    }
  }
});
