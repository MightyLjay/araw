import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from '../public/js/data.js';
import { briefing, inboxBriefing, plain, weekBriefing } from '../public/js/briefing.js';
import { addMonths, daysFrom, monthDays, nearName, shift, weekStart } from '../public/js/dates.js';
import { allDayOn, applied, busy, lanes, onDay, rebase } from '../public/js/events.js';
import { readInbox, toCalendar, toEmails, toGoogle } from '../public/js/google.js';
import { colours, sky, solar } from '../public/js/sky.js';
import { findSlot } from '../public/js/planner.js';
import { newDay } from '../public/js/store.js';
import { DAY_END, DAY_START, at } from '../public/js/time.js';
import { cityOf, cloudAt, nextRain, readForecast } from '../public/js/weather.js';

const today = new Date(2026, 11, 29, 8, 0); // a Tuesday
const on = (day, h = 0, m = 0) => new Date(2026, 11, day, h, m);

function forecast(wet, { sunrise = '06:18', sunset = '17:34' } = {}) {
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-${29 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  return {
    hourly: { time, precipitation: time.map((_, i) => wet[i]?.[0] ?? 0), precipitation_probability: time.map((_, i) => wet[i]?.[1] ?? 0) },
    daily: { sunrise: [`2026-12-29T${sunrise}`], sunset: [`2026-12-29T${sunset}`] },
  };
}

test('a forecast becomes sunrise, sunset and stretches of rain', () => {
  assert.deepEqual(readForecast(forecast({})), { sunrise: at(6, 18), sunset: at(17, 34), rains: [] });
  // The value at 9:00 is the rain that fell from 8:00 to 9:00.
  assert.deepEqual(readForecast(forecast({ 9: [0.7, 72], 10: [0.8, 81], 12: [0.3, 60], 17: [1, 90] })).rains, [{ start: at(8), end: at(12) }, { start: at(16), end: at(17) }]);
  assert.deepEqual(readForecast(forecast({ 0: [4, 90], 3: [2, 90], 14: [0.1, 90], 15: [2, 20] })).rains, [], 'night rain, drizzle and unlikely rain are left out');
  assert.deepEqual(readForecast(forecast({ 24: [2, 90] })).rains, [{ start: at(23), end: at(24) }]);
  const polar = readForecast(forecast({}, { sunrise: '00:00', sunset: '00:00' }));
  assert.deepEqual([polar.sunrise, polar.sunset], [at(6), at(18)]);
});

test('the weather starts with the city your time zone is named after', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => { asked.push(new URL(url).searchParams.get('name')); return Response.json({ results: [{ name: 'Elsewhere', timezone: 'Africa/Johannesburg', latitude: -29.26, longitude: 29 }, { name: 'Kolkata', timezone: 'Asia/Kolkata', latitude: 22.56, longitude: 88.36 }, { name: 'New York', timezone: 'America/New_York', latitude: 40.71, longitude: -74.01 }] }); });
  assert.deepEqual(await cityOf('America/New_York'), { name: 'New York', lat: 40.7, lon: -74 });
  assert.deepEqual(await cityOf('Asia/Calcutta'), { name: 'Kolkata', lat: 22.6, lon: 88.4 });
  assert.equal(await cityOf('Pacific/Auckland'), null, 'a city of the same name somewhere else is not it');
  assert.equal(await cityOf('UTC'), null);
  assert.deepEqual(asked, ['New York', 'Kolkata', 'Auckland']);
});

test('the cloud stands over the rain that matters now', () => {
  const rains = [{ start: at(8), end: at(10) }, { start: at(16), end: at(18) }];
  assert.equal(nextRain(rains, at(12)), rains[1]);
  assert.equal(nextRain(rains, at(18)), null);
  assert.equal(cloudAt([], at(12)), null);
  assert.deepEqual(cloudAt(rains, at(9)), { rain: rains[0], opacity: 1 });
  assert.equal(cloudAt(rains, at(12)).rain, rains[1]);
  assert.ok(cloudAt(rains, at(21)).opacity < 0.5);
});

test('the sky follows the real sunrise and sunset and stays readable', () => {
  const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [sunrise, sunset] of [[at(6, 18), at(17, 34)], [at(4, 40), at(21, 20)], [at(8, 5), at(15, 50)]]) {
    for (const rains of [[], [{ start: at(5), end: at(23) }]]) {
      const day = { sunrise, sunset, rains };
      assert.equal(Math.round(solar(sunrise, day)), sample.sunrise);
      assert.equal(sky(sunrise + 1, day).moon, false);
      assert.equal(sky(sunset + 1, day).moon, true);
      for (let t = DAY_START; t <= DAY_END; t += 1) for (const c of colours(t, day).slice(0, 2)) assert.ok(1.05 / (light(c) + 0.05) >= 4.5);
    }
  }
});

const event = (id, summary, start, end, more = {}) => ({ id, summary, start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() }, ...more });

test("Google's events keep their day, length and limits", () => {
  const found = toCalendar([
    event('late', 'Night bus', on(28, 23), on(29, 7)),
    event('a', 'Algorithms lecture', on(29, 9), on(29, 10, 30), { location: 'Room 2', recurringEventId: 'algo' }),
    event('no', 'Declined thing', on(29, 11), on(29, 12), { attendees: [{ self: true, responseStatus: 'declined' }] }),
    event('gone', 'Cancelled', on(29, 11), on(29, 12), { status: 'cancelled' }),
    event('home', 'Home', on(29, 8), on(29, 17), { eventType: 'workingLocation' }),
    event('team', '', on(29, 22), on(29, 23), { colorId: '2', attendees: [{ self: true }, { email: 'ana@example.com' }] }),
    event('mark', 'Reminder', on(30, 18), on(30, 18)),
    { id: 'trip', summary: 'Trip', start: { date: '2026-12-29' }, end: { date: '2026-12-31' } },
  ]);
  const by = Object.fromEntries(found.map((e) => [e.id, e]));
  assert.deepEqual(Object.keys(by), ['late', 'a', 'team', 'mark', 'trip']);
  assert.deepEqual([by.late.date, by.late.start, by.late.end], ['2026-12-28', at(23), at(31)]);
  assert.deepEqual([by.a.kind, by.a.place, by.a.series, by.a.locked], ['class', 'Room 2', 'algo', undefined]);
  assert.deepEqual([by.team.title, by.team.kind], ['Busy', 'work']);
  assert.match(by.team.locked, /Other people are invited/);
  assert.equal(by.mark.end - by.mark.start, 15);
  assert.deepEqual([by.trip.allDay, by.trip.date, by.trip.last], [true, '2026-12-29', '2026-12-30']);
  // The bus is on both days, cut at midnight.
  assert.deepEqual(['2026-12-28', '2026-12-29'].map((d) => onDay(found, d).filter((e) => e.id === 'late').map((e) => [e.start, e.end])), [[[at(23), at(24)]], [[0, at(7)]]]);
  assert.deepEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map((d) => allDayOn(found, d).length), [0, 1, 1, 0]);
});

test('only what changed is sent to Google', () => {
  assert.deepEqual(toGoogle({ place: 'Home' }, true), { location: 'Home' });
  const moved = toGoogle({ date: '2026-12-31', start: at(23), end: at(25), allDay: false }, true);
  assert.deepEqual([moved.start.dateTime, moved.end.dateTime, moved.start.date], ['2026-12-31T23:00:00', '2027-01-01T01:00:00', null]);
  const trip = toGoogle({ title: 'Trip', allDay: true, date: '2026-12-31', last: '2027-01-02' });
  assert.deepEqual([trip.summary, trip.start, trip.end], ['Trip', { date: '2026-12-31' }, { date: '2027-01-03' }]);
  assert.deepEqual(toGoogle({ title: 'Gym', repeat: 'week' }).recurrence, ['RRULE:FREQ=WEEKLY']);
  // There and back again.
  const back = toCalendar([{ id: 'x', ...toGoogle({ title: 'Lab', kind: 'focus', task: 't1', date: '2026-12-29', start: at(9), end: at(10) }) }])[0];
  assert.deepEqual([back.title, back.kind, back.task, back.date, back.start, back.end], ['Lab', 'focus', 't1', '2026-12-29', at(9), at(10)]);
});

test('events that overlap sit side by side', () => {
  const e = (start, end) => ({ start, end });
  const place = (list, least) => lanes(list, least).map((p) => [p.lane, p.lanes]);
  assert.deepEqual(place([e(0, 60), e(30, 90), e(60, 120), e(200, 260)]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
  assert.deepEqual(place([e(0, 10), e(10, 20)]), [[0, 1], [0, 1]]);
  assert.deepEqual(place([e(0, 10), e(10, 20)], 25), [[0, 2], [1, 2]], 'too short to stack and still be read');
  assert.equal(busy([e(0, 60), e(30, 90), e(200, 260)], 0, 230), 120);
});

test('your changes sit on top of the calendar, and move with the sample week', () => {
  const state = { date: '2026-12-29', events: [{ id: 'mine', date: '2026-12-30', start: 0, end: 60 }], changed: { a: null, b: { date: '2026-12-31', start: 60 } } };
  const shown = applied([{ id: 'a' }, { id: 'b', title: 'B', date: '2026-12-29', start: 0 }, { id: 'c' }], state);
  assert.deepEqual(shown.map((e) => [e.id, e.date, e.start]), [['b', '2026-12-31', 60], ['c', undefined, undefined], ['mine', '2026-12-30', 0]]);
  const next = rebase(state, '2027-01-05');
  assert.deepEqual([next.events[0].date, next.changed.b.date, next.changed.a], ['2027-01-06', '2027-01-07', null]);
});

test('months, weeks and leap days line up', () => {
  assert.equal(shift('2026-12-31', 1), '2027-01-01');
  assert.equal(weekStart('2026-12-29', 1), '2026-12-28');
  assert.equal(weekStart('2026-12-29', 0), '2026-12-27');
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.deepEqual([monthDays('2026-12-15', 1)[0], monthDays('2026-12-15', 1).at(-1)], ['2026-11-30', '2027-01-03']);
  for (let m = 0; m < 48; m++) for (const first of [0, 1, 6]) { const days = monthDays(addMonths('2026-01-01', m), first); assert.equal(days.length % 7, 0); assert.ok(days.length >= 28 && days.length <= 42); }
});

test('a day far off is named with its year', () => {
  const from = (key) => nearName(key, '2026-12-31');
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-04', '2027-01-08', '2027-12-20', '2026-12-20', '2026-02-01', '2025-12-20'].map(from), ['today', 'tomorrow', 'Monday', 'Jan 8', 'Dec 20, 2027', 'Dec 20', 'Feb 1', 'Dec 20, 2025']);
});

test('the week in words', () => {
  const days = daysFrom('2026-12-28', 7);
  const light = (d) => ({ rains: d === '2026-12-31' ? [{ start: at(13), end: at(16) }] : [] });
  const events = [{ date: '2026-12-29', start: at(9), end: at(12) }, { date: '2026-12-31', start: at(9), end: at(15) }];
  const say = (over) => weekBriefing({ days, today: '2026-12-29', now: at(8), events, light, ...over });
  assert.equal(say(), 'Thursday is the fullest day, with 6 hours booked. Wednesday is completely free. Expect rain on Thursday.');
  assert.match(say({ events: events.slice(0, 1) }), /^Today is your fullest day, with 3 hours booked\./);
  assert.match(say({ events: [] }), /^Nothing is booked for the rest of this week\./);
  const only = (minutes) => say({ events: [{ date: '2026-12-31', start: at(9), end: at(9) + minutes }] });
  assert.match(only(10), /with 10 minutes booked/);
  assert.match(only(30), /with 30 minutes booked/);
  assert.match(only(90), /with 1\.5 hours booked/);
  assert.equal(say({ today: '2027-02-01' }), '');
  const week = sample.calendar('2026-12-29');
  assert.equal(new Set(week.map((e) => e.id)).size, week.length, 'every sample event has its own id');
});

const mail = (id, from, subject, when, more = {}) => ({ id: `t-${id}`, messages: [{ id, labelIds: more.labels ?? ['INBOX'], internalDate: String(when.getTime()), payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }, ...(more.headers ?? [])] } }] });

test('only people who wrote last are waiting for a reply', () => {
  const found = toEmails([
    mail('1', '"Ana Cruz" <ana@example.com>', 'Re: RE: Group report', on(29, 7)),
    mail('2', 'ben@example.com', '', on(27, 15)),
    mail('3', 'Shop <no-reply@shop.example>', 'Your receipt', on(29, 6)),
    mail('4', 'News <hello@news.example>', 'Weekly', on(29, 6), { headers: [{ name: 'List-Unsubscribe', value: '<x>' }] }),
    mail('5', 'Me <me@example.com>', 'Re: Lunch', on(29, 6), { labels: ['SENT', 'INBOX'] }),
    mail('6', 'Sale <hi@sale.example>', 'Sale', on(29, 6), { labels: ['INBOX', 'CATEGORY_PROMOTIONS'] }),
    mail('7', 'Old <old@example.com>', 'Long ago', on(10, 6)),
    { id: 'empty' },
  ], 'me@example.com', today);
  assert.deepEqual(found.map((m) => [m.from, m.subject, m.needs, m.arrived, m.since]), [
    ['Ana Cruz', 'Group report', 'a reply about “Group report”', at(7), null],
    ['ben@example.com', 'No subject', 'your reply', at(15) - 2 * 1440, 'Sunday'],
  ]);
  assert.equal(found[0].link, 'https://mail.google.com/mail/?authuser=me%40example.com#inbox/t-1');
});

test('the briefing holds up on a real day', () => {
  const emails = toEmails([mail('1', 'Ana <ana@example.com>', 'Report', on(28, 7)), mail('2', 'Ben <ben@example.com>', 'Hi', on(29, 12))], 'me@example.com', today);
  const events = onDay(toCalendar([event('late', 'Night bus', on(28, 23), on(29, 7)), event('p', 'Party', on(29, 22), on(30, 1))]), '2026-12-29');
  const base = { tasks: [], done: {}, answered: {}, plan: {}, tomorrow: null };
  for (const over of [{ events, emails, rains: [{ start: at(23), end: at(24) }] }, { events: [], emails: [], rains: [], dry: true }, { events: [], emails: [], rains: [] }]) {
    for (let now = DAY_START; now <= DAY_END; now++) {
      const b = briefing({ ...base, ...over, now });
      assert.doesNotMatch([b.headline, ...b.sentences].map(plain).join(' '), /undefined|NaN|null|-\d| 0 (minutes|hours)/);
    }
  }
  assert.equal(plain(briefing({ ...base, events, emails, rains: [], now: at(13) }).sentences[0]), 'Ben is waiting for a reply about “Hi”. One more email needs a reply.');
});

test('a new day keeps unfinished tasks and your own events', () => {
  const old = { id: 'old', date: '2026-09-01' };
  const kept = { id: 'e', date: '2026-12-28' };
  const state = { date: '2026-12-28', tasks: [{ id: 'a' }, { id: 'b' }], done: { a: true }, plan: { b: 600 }, events: [old, kept], answered: { m: true }, changed: {}, projects: { p: { next: 'Ship it' } } };
  assert.deepEqual(newDay(state, '2026-12-29'), { date: '2026-12-29', tasks: [{ id: 'b' }], done: {}, plan: {}, events: [kept], answered: { m: true }, changed: {}, projects: { p: { next: 'Ship it' } } });
  assert.equal(newDay(state, '2026-12-28'), state);
});

test('the inbox is read from Primary first, and from everything when tabs are off', async (t) => {
  const asked = [];
  const reply = (body) => ({ ok: true, json: async () => body });
  let primary = [{ id: 'a' }];
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/profile')) return reply({ emailAddress: 'me@example.com' });
    const id = url.match(/threads\/(\w+)/)?.[1];
    if (id) return reply({ id, messages: [{ id: `m${id}`, labelIds: ['INBOX'], internalDate: String(+on(25, 9)), payload: { headers: [{ name: 'From', value: `${id} <${id}@example.com>` }, { name: 'Subject', value: 'Hi' }] } }] });
    asked.push(new URL(url).searchParams.getAll('labelIds').join('+'));
    return reply(url.includes('CATEGORY_PERSONAL') ? { threads: primary } : { threads: [{ id: 'b' }] });
  });
  assert.deepEqual((await readInbox({ value: 'x' }, today)).map((m) => m.from), ['a']);
  primary = undefined;
  assert.deepEqual((await readInbox({ value: 'x' }, today)).map((m) => m.from), ['b']);
  assert.deepEqual(asked, ['INBOX+CATEGORY_PERSONAL', 'INBOX+CATEGORY_PERSONAL', 'INBOX']);
});

test('before 6 am the clock is right and nothing is planned for the night', () => {
  const now = at(0, 25);
  const event = { id: 'e', title: 'Breakfast', start: at(7), end: at(8) };
  const b = briefing({ now, events: [event], emails: [], tasks: [], done: {}, answered: {}, plan: {}, rains: [], dry: false, tomorrow: null });
  assert.equal(plain(b.headline), "You're free until Breakfast at 7:00 am.");
  assert.equal(findSlot({ minutes: 30 }, [event], [], now), DAY_START);
  const night = { sunrise: at(6, 18), sunset: at(17, 34), rains: [] };
  assert.equal(sky(now, night).moon, true);
  assert.equal(sky(now, night).top, sky(at(23, 59), night).top);
});

test('sign-in codes are not waiting for a reply, but people who mention logging in are', () => {
  const from = (subject) => toEmails([{ id: 't', messages: [{ id: 'm', labelIds: ['INBOX'], internalDate: String(+on(28, 9)), payload: { headers: [{ name: 'From', value: 'Someone <hello@example.com>' }, { name: 'Subject', value: subject }] } }] }], 'me@example.com', today).length;
  for (const subject of ['Your security code: 123456', 'Login Request: 1234', 'Sign-in link', 'Verify your email', 'Your one-time password', 'Your passcode is 1234', 'Password reset']) assert.equal(from(subject), 0, subject);
  for (const subject of ["I can't log in to the group drive", 'Internship application', 'Code for the lab', 'Security guard shift', 'Meeting request', 'Pass the notes?']) assert.equal(from(subject), 1, subject);
});

test('all-day events are part of the briefing, and their days are not free', () => {
  const trip = { id: 'trip', title: 'Batangas trip', kind: 'personal', allDay: true, date: '2026-12-29', last: '2026-12-30' };
  const say = (allDay, events = [], now = at(9)) => { const b = briefing({ now, events, allDay, tasks: [], emails: [], done: {}, answered: {}, plan: {}, rains: [], dry: false }); return [plain(b.headline), b.sentences.map(plain).join(' ')]; };
  assert.deepEqual(say([trip]), ['Batangas trip, all day.', '']);
  const lunch = { id: 'l', title: 'Lunch', start: at(12), end: at(13) };
  assert.deepEqual(say([trip], [lunch]), ["You're free until Lunch at 12:00 pm.", 'All day today: Batangas trip.']);
  assert.deepEqual(say([trip, { id: 'b', title: 'Payday' }, { id: 'c', title: 'Holiday' }], [lunch])[1], 'All day today: Batangas trip, Payday and 1 more.');

  const days = Array.from({ length: 7 }, (_, i) => shift('2026-12-28', i));
  const week = (events) => weekBriefing({ days, today: '2026-12-28', now: at(6), events, light: () => ({ rains: [] }) });
  assert.equal(week([trip]), 'Batangas trip and nothing else this week.');
  const busyDays = days.filter((d) => d !== '2026-12-29').map((date, i) => ({ id: `e${i}`, title: 'Work', date, start: at(9), end: at(10 + i) }));
  const told = week([trip, ...busyDays]);
  assert.match(told, /On Tuesday: Batangas trip\./);
  assert.doesNotMatch(told, /Tuesday (is completely free|has the most room)/);
});

test('an event that ends another day says when it really ends', () => {
  const shift6 = { id: 's', title: 'Night shift', date: '2026-12-29', start: at(22), end: at(30) };
  const line = (events, day, now) => plain(briefing({ now, events: onDay(events, day), tasks: [], emails: [], done: {}, answered: {}, plan: {}, rains: [] }).headline);
  assert.equal(line([shift6], '2026-12-29', at(22, 30)), 'Night shift, until 6:00 am.');
  assert.equal(line([shift6], '2026-12-30', at(5)), 'Night shift, until 6:00 am.');
  const camp = { id: 'c', title: 'Camp', date: '2026-12-29', start: at(9), end: at(17) + 2 * 1440 };
  assert.equal(line([camp], '2026-12-29', at(10)), 'Camp, for the rest of the day.');
  assert.equal(line([camp], '2026-12-30', at(10)), 'Camp, for the rest of the day.');
  assert.equal(line([camp], '2026-12-31', at(10)), 'Camp, until 5:00 pm.');
});

test('the inbox says what to answer first', () => {
  const emails = [{ id: 'a', from: 'Ana', arrived: 0, due: at(15) }, { id: 'b', from: 'Ben', arrived: 0, due: at(11) }, { id: 'c', from: 'Cy', arrived: at(12), due: null }];
  const say = (now, answered = {}) => inboxBriefing({ emails, answered, now });
  assert.equal(say(at(9)), '2 emails need an answer. Start with Ben, who needs it by 11:00 am.');
  assert.equal(say(at(9), { b: true }), 'One email needs an answer, by 3:00 pm.');
  assert.equal(say(at(16)), '3 emails need an answer.');
  assert.equal(say(at(9), { a: true, b: true }), '');
});
