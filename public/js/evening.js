// The end of the day: what you did, as stars, and a time tomorrow for what is left.
import { nearName, say, shift } from './dates.js';
import { $, closeBeside, h } from './dom.js';
import { lasting, planDay } from './planner.js';
import { clock, duration, shortDuration } from './time.js';

const MOST = 9; // more stars than this wouldn't fit beside each other's names
const MORNING = 8 * 60; // tomorrow's to-dos start no earlier

const count = (n, one, many = `${one}s`) => n && `${n} ${n === 1 ? one : many}`;
const listed = (parts) => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/**
 * Looks back at a day: { title, told, stars, more, left }. Everything done becomes a star, in the order of the day.
 * `workouts` are the ones that weren't on the list or the calendar, as { id, name, at, minutes }.
 */
export function lookBack({ today, now, over, events, allDay = [], tasks, done, emails, answered, blind, workouts = [] }) {
  const been = events.filter((e) => e.end <= now);
  const ticked = tasks.filter((t) => done[t.id]);
  const replied = emails.filter((m) => answered[m.id]);
  // A to-do that was done in its place on the calendar is one star, not two.
  const doubles = new Set(been.map((e) => e.task).filter(Boolean));
  const all = [
    ...allDay.map((e) => ({ id: e.id, kind: e.kind, title: e.title, at: -1, when: 'all day', minutes: 60 })),
    ...been.map((e) => ({ id: e.id, kind: e.kind, title: e.title, at: e.start, when: `${clock(e.start)}, ${shortDuration(e.end - e.start)}`, minutes: e.end - e.start })),
    ...ticked.filter((t) => !doubles.has(t.id)).map((t) => ({ id: t.id, kind: 'did', title: t.title, at: 1440, when: 'done', minutes: t.minutes })),
    ...workouts.map((w) => ({ id: w.id, kind: 'did', title: w.name, at: w.at, when: `${clock(w.at)}, ${shortDuration(w.minutes)}`, minutes: w.minutes })),
    ...replied.map((m) => ({ id: m.id, kind: 'replied', title: m.from, at: 1441, when: 'answered', minutes: 10 })),
  ].sort((a, b) => a.at - b.at);
  const longest = [...been].sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
  const sums = [count(been.length + allDay.length, 'event'), count(ticked.length, 'to-do'), count(workouts.length, 'workout'), count(replied.length, 'email')].filter(Boolean);
  const day = say(today, { weekday: 'long' });
  return {
    title: over ? `That was ${day}.` : `${day} so far.`,
    told: !all.length ? `${blind ? "Your calendar isn't here to look back at, and nothing" : 'Nothing on the calendar, and nothing'} is ticked off yet.`
      : `You got through ${listed(sums)}.${been.length > 1 ? ` The longest was ${longest.noun ?? longest.title}, ${duration(longest.end - longest.start)}.` : ''}`,
    stars: all.length > MOST ? all.slice(0, MOST - 1) : all,
    more: all.length > MOST ? all.length - MOST + 1 : 0,
    left: tasks.filter((t) => !done[t.id] && !t.at),
  };
}

/** Times tomorrow for the chosen to-dos, around what is on the calendar: a Map of id to start. */
export function fitTomorrow(tasks, events) {
  const { plan } = planDay({ tasks, done: {}, plan: {}, events, now: MORNING });
  return new Map(Object.entries(plan));
}

const ROW = 52;
/** Where a star sits: always the same for the same thing, never straight under the one before. */
const across = (id, i) => 14 + (i % 2 ? 44 : 0) + ([...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7) % 34);

/** act: day() for the state lookBack() reads, tomorrow() for its events, book([{ task, date, start, end }]) and write() */
export function createEvening(act) {
  const box = $('evening');
  let chosen = new Set();
  let left = [];
  let date = '';

  function drawLeft() {
    const times = fitTomorrow(left.filter((t) => chosen.has(t.id)), act.tomorrow());
    $('evening-left').replaceChildren(...left.map((t) => h('li', {}, h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: chosen.has(t.id), 'data-key': `left-${t.id}`, onchange: (e) => { if (e.target.checked) chosen.add(t.id); else chosen.delete(t.id); drawLeft(); $('evening-left').querySelector(`[data-key="left-${CSS.escape(t.id)}"]`).focus(); } }),
      h('span', {}, t.title, lasting(t) && h('span', { class: 'meta' }, shortDuration(t.minutes))),
      h('b', {}, !chosen.has(t.id) ? '' : times.has(t.id) ? clock(times.get(t.id)) : 'No room')))));
    const move = $('evening-move');
    move.hidden = !left.length;
    move.disabled = !times.size;
    move.textContent = times.size ? `Put ${times.size} on ${nearName(date, act.day().today)}'s calendar` : 'Nothing chosen';
    return times;
  }

  function draw() {
    const day = act.day();
    const { title, told, stars, more, left: over } = lookBack(day);
    date = shift(day.today, 1);
    left = over;
    chosen = new Set(left.map((t) => t.id));
    $('evening-title').textContent = title;
    $('evening-told').textContent = told;
    const spots = stars.map((s, i) => [across(s.id, i), i * ROW + ROW / 2]);
    $('evening-line').setAttribute('points', spots.map((p) => p.join()).join(' '));
    $('evening-line').parentNode.setAttribute('height', stars.length * ROW);
    const rows = stars.map((s, i) => h('li', { class: `star ${s.kind}`, style: `--x:${spots[i][0]}px;--size:${Math.round(18 + Math.min(16, s.minutes / 13))}px;--turn:${i}` },
      h('i', { 'aria-hidden': 'true' }), h('span', {}, h('strong', {}, s.title), h('span', {}, s.when))));
    if (more) rows.push(h('li', { class: 'star-more' }, `and ${more} more`));
    $('evening-stars').replaceChildren(...rows);
    $('evening-head').textContent = left.length ? 'Left over' : 'Nothing left over';
    $('evening-hint').textContent = left.length ? 'These stay on your list. Araw found a time for each tomorrow.' : day.tasks.length ? 'Everything on your list is done or has a time.' : 'Your list is empty.';
    $('evening-next').textContent = day.next ? `Tomorrow starts at ${clock(day.next.time)} with ${day.next.text}.` : '';
    drawLeft();
  }

  $('evening-move').addEventListener('click', () => {
    const times = drawLeft();
    const slots = left.filter((t) => times.has(t.id)).map((t) => ({ task: t, date, start: times.get(t.id), end: times.get(t.id) + t.minutes }));
    box.close();
    act.book(slots);
  });
  $('evening-write').addEventListener('click', () => { box.close(); act.write(); });
  $('close-evening').addEventListener('click', () => box.close());
  closeBeside(box);
  return {
    open() {
      if (document.querySelector('dialog[open]')) return;
      draw();
      box.showModal();
      box.scrollTop = 0;
    },
  };
}
