import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from '../public/js/data.js';
import { briefing, plain } from '../public/js/briefing.js';
import { findSlot, freeTime, planDay, planned } from '../public/js/planner.js';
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
  const p = (text, now = at(7, 40)) => { const { date, guessed, ...rest } = parse(text, now, today); assert.ok(!date || date === today); return rest; };
  assert.deepEqual(p('call Lola 7pm'), { type: 'event', title: 'Call Lola', start: at(19), end: at(19, 30) });
  assert.deepEqual(p('gym 7:30 pm for 1.5 hours'), { type: 'event', title: 'Gym', start: at(19, 30), end: at(21) });
  assert.deepEqual(p('study group 1-3pm'), { type: 'event', title: 'Study group', start: at(13), end: at(15) });
  assert.deepEqual(p('brunch 11-1pm'), { type: 'event', title: 'Brunch', start: at(11), end: at(13) });
  assert.deepEqual(p('dentist at 7'), { type: 'event', title: 'Dentist', start: at(19), end: at(19, 30) });
  assert.deepEqual(p('dentist at 9'), { type: 'event', title: 'Dentist', start: at(9), end: at(9, 30) });
  assert.deepEqual(p('review at 3', at(1)), { type: 'event', title: 'Review', start: at(15), end: at(15, 30) });
  assert.deepEqual(p('gym at 7', at(1)), { type: 'event', title: 'Gym', start: at(7), end: at(7, 30) });
  assert.deepEqual(p('standup 14:15 15 min'), { type: 'event', title: 'Standup', start: at(14, 15), end: at(14, 30) });
  assert.deepEqual(p('flight 2am', at(1)), { type: 'event', title: 'Flight', start: at(2), end: at(2, 30) });
  assert.deepEqual(p('party 10pm-1am'), { type: 'event', title: 'Party', start: at(22), end: at(25) });
  assert.deepEqual(p('buy load 10 min'), { type: 'task', title: 'Buy load', minutes: 10 });
  assert.deepEqual(p('read chapter 4'), { type: 'task', title: 'Read chapter 4', minutes: 30 });
  assert.deepEqual(p('essay 1 h 30 min'), { type: 'task', title: 'Essay', minutes: 90 });
  assert.ok(p('   ').error);
  assert.ok(p('7pm').error);
});

test('quick add understands "in 2 hours"', () => {
  const on = (text, now = at(9, 2)) => { const r = parse(text, now, '2026-12-29'); return [r.title, r.date ?? r.dueDate, r.start, r.minutes ?? r.end - r.start]; };
  assert.deepEqual(on('meeting in 2 hours'), ['Meeting', '2026-12-29', at(11), 30]);
  assert.deepEqual(on('take out laundry in 45 min'), ['Take out laundry', '2026-12-29', at(9, 45), 30]);
  assert.deepEqual(on('call Ana in half an hour for 10 min'), ['Call Ana', '2026-12-29', at(9, 30), 10]);
  assert.deepEqual(on('bus in an hour and a half'), ['Bus', '2026-12-29', at(10, 30), 30]);
  assert.deepEqual(on('bus in 1 hour 15 min'), ['Bus', '2026-12-29', at(10, 15), 30]);
  assert.deepEqual(on('call home in 2 hours', at(23)), ['Call home', '2026-12-30', at(1), 30], 'past midnight');
  assert.deepEqual(on('study 2 hours'), ['Study', undefined, undefined, 120], 'how long, not when');
  assert.deepEqual(on('trip in 3 days'), ['Trip', '2027-01-01', undefined, 30]);
});

test('quick add puts a night shift on the night to come', () => {
  const on = (text, now) => { const r = parse(text, now, '2026-12-29'); return [r.title, r.date, r.start, r.end]; };
  assert.deepEqual(on('shift 10-6am', at(12)), ['Shift', '2026-12-29', at(22), at(30)]);
  assert.deepEqual(on('shift Friday 10 to 6am', at(12)), ['Shift', '2027-01-01', at(22), at(30)]);
  assert.deepEqual(on('shift 10pm-6am', at(12)), ['Shift', '2026-12-29', at(22), at(30)]);
  assert.match(parse('nap at noon for 30 hours', at(9), '2026-12-29').error, /longer than a day/);
});

test('quick add understands mornings, afternoons and nights', () => {
  const on = (text, now = at(9)) => { const r = parse(text, now, '2026-12-29'); return [r.title, r.date ?? r.dueDate, r.start ?? r.dueTime]; };
  assert.deepEqual(on('call at 7 tomorrow morning'), ['Call', '2026-12-30', at(7)]);
  assert.deepEqual(on('call tomorrow morning at 7'), ['Call', '2026-12-30', at(7)]);
  assert.deepEqual(on('gym tomorrow at 6 in the morning'), ['Gym', '2026-12-30', at(6)]);
  assert.deepEqual(on('review Friday afternoon at 3'), ['Review', '2027-01-01', at(15)]);
  assert.deepEqual(on('movie Friday night at 9'), ['Movie', '2027-01-01', at(21)]);
  assert.deepEqual(on('run 5k tomorrow morning'), ['Run 5k', '2026-12-30', at(12)], 'before noon');
  assert.deepEqual(on('pay bill this afternoon'), ['Pay bill', '2026-12-29', at(18)]);
  assert.deepEqual(on('laundry Saturday night'), ['Laundry', '2027-01-02', undefined]);
  assert.deepEqual(on('gym tomorrow morning 6am'), ['Gym', '2026-12-30', at(6)]);
  assert.deepEqual(on('gym Sat morning'), ['Gym', '2027-01-02', at(12)]);
  assert.deepEqual(on('call Lola on sun afternoon at 2'), ['Call Lola', '2027-01-03', at(14)]);
  assert.deepEqual(on('essay due Fri night'), ['Essay', '2027-01-01', undefined]);
  assert.deepEqual(on('morning run tomorrow'), ['Morning run', '2026-12-30', undefined], 'part of its name');
  assert.deepEqual(on('buy Good Morning towels'), ['Buy Good Morning towels', undefined, undefined]);
  assert.deepEqual(on("write about this morning's talk"), ["Write about this morning's talk", undefined, undefined]);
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

test('a time that has already gone by means the next one', () => {
  const on = (text, now) => { const r = parse(text, now, '2026-12-30'); return [r.title, r.date, r.start, r.end]; };
  assert.deepEqual(on('Gym 6am', at(20)), ['Gym', '2026-12-31', at(6), at(6, 30)]);
  assert.deepEqual(on('Gym 6am today', at(20)), ['Gym', '2026-12-30', at(6), at(6, 30)], 'today was asked for');
  assert.deepEqual(on('Study 7-9pm', at(20)), ['Study', '2026-12-30', at(19), at(21)], 'it is still going on');
  assert.deepEqual(on('Call 9:30', at(20)), ['Call', '2026-12-30', at(21, 30), at(22)]);
  assert.deepEqual(on('Train 09:05', at(20)), ['Train', '2026-12-31', at(9, 5), at(9, 35)]);
  assert.deepEqual(on('Call at 3', at(17)), ['Call', '2026-12-31', at(15), at(15, 30)]);
});

test('without am or pm, the likelier half of the day is taken', () => {
  const on = (text, now = at(10)) => { const r = parse(text, now, '2026-12-30'); return [r.title, r.date, r.start]; };
  assert.deepEqual(on('Dentist Friday at 9'), ['Dentist', '2027-01-01', at(9)]);
  assert.deepEqual(on('Dentist Friday 2:30'), ['Dentist', '2027-01-01', at(14, 30)]);
  assert.deepEqual(on('Dinner Friday at 8'), ['Dinner', '2027-01-01', at(20)]);
  assert.deepEqual(on('Call Mom tonight at 9', at(8)), ['Call Mom', '2026-12-30', at(21)]);
  assert.deepEqual(on('Bus tonight 1am'), ['Bus', '2026-12-31', at(1)]);
  assert.deepEqual(on('Study from 2 to 4'), ['Study', '2026-12-30', at(14)]);
});

test('noon, midnight, short days and dates in numbers', () => {
  const on = (text) => { const r = parse(text, at(10), '2026-12-30', { dayFirst: false }); return [r.title, r.date ?? r.dueDate, r.start]; };
  for (const text of ['Lunch at noon', 'Lunch 12nn', 'Lunch 12 noon', 'Lunch 12:00 nn']) assert.deepEqual(on(text), ['Lunch', '2026-12-30', at(12)], text);
  assert.deepEqual(on('Party at midnight'), ['Party', '2026-12-31', 0]);
  assert.deepEqual(on('Meet Sam tues 4pm'), ['Meet Sam', '2027-01-05', at(16)]);
  assert.deepEqual(on('Meet Sam sat 4pm'), ['Meet Sam', '2027-01-02', at(16)]);
  assert.deepEqual(on('Dentist 1/5 3pm'), ['Dentist', '2027-01-05', at(15)]);
  assert.equal(parse('Dentist 5/1 3pm', at(10), '2026-12-30', { dayFirst: true }).date, '2027-01-05');
  assert.deepEqual(on('Dentist 2027-01-05 3pm'), ['Dentist', '2027-01-05', at(15)]);
  assert.deepEqual(on('Report in 2 days'), ['Report', '2027-01-01', undefined]);
  assert.deepEqual(on('Buy milk day after tomorrow'), ['Buy milk', '2027-01-01', undefined]);
  assert.deepEqual(on('Pay rent by the 5th'), ['Pay rent', '2027-01-05', undefined]);
});

test('words that only look like a day or a time are left alone', () => {
  for (const text of ['Buy sun cream', 'Watch Pokémon', 'Sat with Lola', 'Buy snacks at 7-Eleven', 'Buy 1/2 kg rice', 'Buy 2 m cable', 'Read by 10 pages', 'Feb 30 party', 'Pay 500 for 2 tickets']) {
    assert.deepEqual(parse(text, at(10), '2026-12-30'), { type: 'task', title: text, minutes: 30, guessed: true });
  }
});

test('"by 5pm" is a deadline, not an appointment', () => {
  const on = (text, now = at(10)) => { const { type, title, dueDate, dueTime } = parse(text, now, '2026-12-30'); return [type, title, dueDate, dueTime]; };
  assert.deepEqual(on('Submit essay by 5pm'), ['task', 'Submit essay', '2026-12-30', at(17)]);
  assert.deepEqual(on('Submit essay by 5pm', at(18)), ['task', 'Submit essay', '2026-12-31', at(17)]);
  for (const text of ['Essay due Friday 5pm', 'Essay due 5pm Friday', 'Essay due Friday at 5pm', 'Essay by Friday 5pm']) assert.deepEqual(on(text), ['task', 'Essay', '2027-01-01', at(17)], text);
  assert.deepEqual(on('Pay by midnight'), ['task', 'Pay', '2026-12-30', 1439]);
});

test('how long something takes can be written in many ways', () => {
  const long = (text) => { const r = parse(text, at(10), '2026-12-30'); return [r.title, r.end ? r.end - r.start : r.minutes]; };
  assert.deepEqual(long('Gym 7pm 1h30m'), ['Gym', 90]);
  assert.deepEqual(long('1h30 study'), ['Study', 90]);
  assert.deepEqual(long('Study 7pm for an hour'), ['Study', 60]);
  assert.deepEqual(long('Read half an hour'), ['Read', 30]);
  assert.deepEqual(long('Nap 20m'), ['Nap', 20]);
});

test('a task that is late can still be given a time', () => {
  assert.equal(findSlot({ minutes: 30, due: at(17) }, [], [], at(18)), at(18));
  assert.equal(findSlot({ minutes: 30, due: at(17) }, [], [], at(16, 45)), null);
});

test('everything typed under To do goes on the list, with or without a time', () => {
  const on = (text) => asTask(parse(text, at(12), '2026-12-29'));
  assert.deepEqual(on('buy load 10 min'), { title: 'Buy load', minutes: 10 });
  assert.deepEqual(on('essay due Friday'), { title: 'Essay', minutes: 30, guessed: true, dueDate: '2027-01-01' });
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
