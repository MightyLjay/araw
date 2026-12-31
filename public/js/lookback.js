// Looking back at a week or a month: one sky over all its days, coloured by how each day was, and what they held.
import { addMonths, daysBetween, daysFrom, monthOf, say, shift, weekStart } from './dates.js';
import { $, fill, h } from './dom.js';
import { habitsOn, moodIcon, MOODS } from './habits.js';
import { createUnlock } from './lock.js';
import { frame } from './photos.js';

const KINDS = { class: 'Class', work: 'Work', personal: 'Personal', focus: 'Focus' };
const MOST = 8; // finished to-dos to list before "more"

/** The days of the week or month that a date is in. */
export function daysOf(span, date, first = 1) {
  if (span === 'week') return daysFrom(weekStart(date, first), 7);
  const start = `${monthOf(date)}-01`;
  return daysFrom(start, daysBetween(start, addMonths(start, 1)));
}

/** "Last week." or "3 months ago.", for a week or month that began on `from`. */
export function longAgo(span, from, today) {
  const n = span === 'week' ? Math.floor(daysBetween(from, today) / 7) : (today.slice(0, 4) - from.slice(0, 4)) * 12 + (today.slice(5, 7) - from.slice(5, 7));
  return n === 1 ? `Last ${span}.` : `${n} ${span}s ago.`;
}

const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const hoursOf = (minutes) => { const half = Math.round(minutes / 30) / 2; return half < 1 ? `${Math.round(minutes)} minutes` : `${half} ${half === 1 ? 'hour' : 'hours'}`; };

/**
 * What the days held together. record(date) and entry(date) are what is kept of a day, trained(date) is how many workouts were in it, `habits` are [id, habit],
 * and `now` is the minute that today has got to. Days that are still to come don't count.
 */
export function lookOver(dates, { record, entry, habits, today, now = 1440, trained = () => 0 }) {
  const days = dates.map((date) => {
    if (date > today) return { date, ahead: true, done: [], minutes: {}, trained: 0 };
    const { done = {}, events = [], weather } = record(date) ?? {};
    const page = entry(date) ?? {};
    const minutes = {};
    for (const e of events) if (!e.allDay && (date < today || e.end <= now)) { const kind = Object.hasOwn(KINDS, e.kind) ? e.kind : 'personal'; minutes[kind] = (minutes[kind] ?? 0) + Math.min(e.end, 1440) - e.start; } // what is after midnight counts for the next day
    return { date, trained: trained(date), mood: page.mood, photo: page.photo, text: page.text ?? '', habits: page.habits ?? {}, done: Object.values(done).sort((a, b) => (a.at ?? 1440) - (b.at ?? 1440)), minutes, rain: Boolean(weather?.rains?.some((r) => date < today || r.start <= now)), known: Boolean(weather || events.length) };
  });
  const past = days.filter((d) => !d.ahead);
  const time = {};
  for (const d of past) for (const [kind, n] of Object.entries(d.minutes)) time[kind] = (time[kind] ?? 0) + n;
  const kept = new Map();
  for (const { date, habits: ticked } of past) for (const x of habitsOn(habits, date, ticked)) {
    if (!kept.has(x.id)) kept.set(x.id, { id: x.id, name: x.name, days: {} });
    kept.get(x.id).days[date] = Boolean(ticked[x.id]);
  }
  return {
    days, past, workouts: past.reduce((sum, d) => sum + d.trained, 0), soFar: dates.includes(today) && today !== dates.at(-1),
    wrote: past.filter((d) => d.text), finished: past.flatMap((d) => d.done.map((x) => ({ ...x, date: d.date }))),
    time: Object.entries(time).sort((a, b) => b[1] - a[1]), habits: [...kept.values()].map((x) => ({ ...x, count: Object.values(x.days).filter(Boolean).length })).filter((x) => x.count || dates.includes(today)),
  };
}

/** The same in a few sentences. Nothing is made of what isn't known. */
export function tell({ past, soFar, wrote, finished, workouts, time, habits }, span) {
  const name = (date) => say(date, span === 'week' ? { weekday: 'long' } : { month: 'long', day: 'numeric' });
  const said = [];
  const moods = past.filter((d) => d.mood);
  if (moods.length > 1) {
    const mean = Math.round(moods.reduce((sum, d) => sum + d.mood, 0) / moods.length);
    const sunny = moods.filter((d) => d.mood === 5);
    const [worst, next] = moods.toSorted((a, b) => a.mood - b.mood);
    const hard = worst.mood < 3 && worst.mood < next.mood && worst.mood < mean ? worst : null;
    const best = sunny.length === 1 && mean < 5 ? `${name(sunny[0].date)} was sunny` : sunny.length > 1 && mean < 5 ? `${many(sunny.length, 'day')} were sunny` : '';
    said.push(`${soFar ? `The ${span} has been` : `It was a`} ${MOODS[mean - 1].name.toLowerCase()}${soFar ? ' so far' : ` ${span}`}${[best, hard && `${name(hard.date)} was the hardest`].filter(Boolean).map((x, i) => (i ? ', and ' : '. ') + x).join('')}.`);
  } else if (moods.length) said.push(`${name(moods[0].date)} was ${MOODS[moods[0].mood - 1].name.toLowerCase()}.`);
  if (wrote.length) said.push(wrote.length === past.length && past.length > 1 ? 'You wrote every day.' : past.length > 1 ? `You wrote on ${wrote.length} of ${past.length} days.` : 'You wrote on one day.');
  if (finished.length) {
    const [top, next] = past.toSorted((a, b) => b.done.length - a.done.length);
    said.push(`You finished ${many(finished.length, 'to-do')}${top.done.length > 2 && top.done.length > (next?.done.length ?? 0) ? `, ${top.done.length === finished.length ? 'all of them' : top.done.length > finished.length / 2 ? 'most of them' : `${top.done.length} of them`} on ${name(top.date)}` : ''}.`);
  }
  if (workouts) said.push(`You worked out ${['once', 'twice'][workouts - 1] ?? `${workouts} times`}.`);
  const all = time.reduce((sum, [, n]) => sum + n, 0);
  if (all >= 60) said.push(`Your calendar took ${hoursOf(all)}${time.length > 1 && time[0][1] > all / 2 ? `, mostly ${time[0][0] === 'personal' ? 'your own time' : time[0][0]}` : ''}.`);
  const top = habits.toSorted((a, b) => b.count - a.count);
  if (top[0]?.count > 1 && top[0].count > (top[1]?.count ?? 0)) said.push(`“${top[0].name}” went best, on ${many(top[0].count, 'day')}.`);
  const wet = past.filter((d) => d.rain).length;
  if (wet && past.filter((d) => d.known).length > 2) said.push(`It rained on ${many(wet, 'day')}.`);
  return said;
}

/* ---------- the page ---------- */

/** The sky of a day by its mood, from the top to the horizon. 0 is a day without one. */
export const SKIES = [
  [[74, 104, 152], [86, 114, 160], [150, 172, 205], [196, 209, 228]],
  [[24, 32, 58], [42, 52, 86], [78, 88, 126], [118, 124, 158]],
  [[56, 74, 106], [72, 92, 128], [118, 137, 168], [160, 174, 196]],
  [[76, 99, 136], [86, 111, 149], [160, 179, 206], [208, 218, 231]],
  [[30, 92, 182], [44, 112, 196], [142, 193, 233], [240, 224, 196]],
  [[8, 78, 172], [22, 102, 198], [140, 202, 244], [255, 224, 160]],
];
const MIX = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/**
 * act: today(), now(), photos() for where the photos are, safe() for the lock (safe.js), forgot() for a lost passphrase, first() for the day weeks start on, record(date), entry(date), habits(), trained(date), open(date), go(span, date),
 * and calendar() to go back to it.
 */
export function createLookPage(act) {
  let [span, date] = ['week', null];
  const canvas = h('canvas', { height: 60, 'aria-hidden': 'true' });
  const title = h('h2', { id: 'back-title', tabindex: '-1' });
  const about = h('p', { class: 'day-about' });
  const arrow = (by, path) => {
    const button = h('button', { type: 'button', class: 'ghost arrow', onclick: () => act.go(span, span === 'week' ? shift(date, by * 7) : addMonths(`${monthOf(date)}-01`, by)) });
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    return button;
  };
  const [before, after] = [arrow(-1, 'M14.5 6l-6 6 6 6'), arrow(1, 'M9.5 6l6 6-6 6')];
  const views = ['week', 'month'].map((name) => h('button', { type: 'button', class: 'ghost', onclick: () => act.go(name, daysOf(span, date, act.first()).includes(act.today()) ? act.today() : date) }, name[0].toUpperCase() + name.slice(1)));
  const scene = h('ol', { class: 'back-days' });
  const labels = h('div', { class: 'track' });
  const told = h('p', { class: 'back-told' });
  const photos = h('div', { class: 'back-photos', role: 'group', 'aria-label': 'Photos' });
  const pages = h('section', { class: 'back-pages', 'aria-label': 'What you wrote' });
  const unlock = createUnlock({ name: 'back', safe: act.safe, forgot: act.forgot, opened: () => title.focus({ preventScroll: true }) });
  const locked = h('section', { class: 'back-pages' }, h('h3', {}, 'What you wrote is locked'), unlock.el);
  const side = h('div', { class: 'back-side' });
  $('back').replaceChildren(
    h('header', { class: 'day-sky' }, canvas, scene,
      h('div', { class: 'day-head' }, h('div', {}, title, about), h('div', { class: 'back-turn' }, h('div', { class: 'views-ghost', role: 'group', 'aria-label': 'Look back at a week or a month' }, views), h('div', { class: 'turn' }, before, after)))),
    h('div', { class: 'day-hours back-labels', 'aria-hidden': 'true' }, labels),
    h('div', { class: 'day-body' }, h('div', { class: 'back-main' }, told, photos, pages, locked), side),
  );

  /** The days blend into each other, as weather does. */
  function paint(days) {
    const EACH = 12;
    canvas.width = days.length * EACH;
    const pen = canvas.getContext('2d');
    for (let x = 0; x < canvas.width; x++) {
      const at = Math.min(days.length - 1, Math.max(0, (x + 0.5) / EACH - 0.5));
      const [a, b] = [Math.floor(at), Math.ceil(at)].map((i) => SKIES[days[i].mood ?? 0]);
      const soft = (t) => t * t * (3 - 2 * t);
      const shade = pen.createLinearGradient(0, 0, 0, canvas.height);
      [0, 0.5, 0.82, 1].forEach((stop, i) => shade.addColorStop(stop, `rgb(${MIX(a[i], b[i], soft(at % 1)).map(Math.round).join(' ')})`));
      pen.fillStyle = shade;
      pen.fillRect(x, 0, 1, canvas.height);
    }
  }

  function drawDays(days) {
    const wide = 100 / days.length;
    const place = (i) => (i + 0.5) * wide;
    const height = (mood) => 66 - mood * 12; // the better the day, the higher
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox', '0 0 100 100');
    line.setAttribute('preserveAspectRatio', 'none');
    let path = '';
    let last = false;
    days.forEach((d, i) => { if (d.mood) path += `${last ? 'L' : 'M'}${place(i).toFixed(2)} ${height(d.mood)}`; last = Boolean(d.mood); });
    line.innerHTML = `<path d="${path}"/>`;
    const words = (d) => [say(d.date, { weekday: 'long', month: 'long', day: 'numeric' }), d.mood && MOODS[d.mood - 1].name.toLowerCase(), d.done.length && `${many(d.done.length, 'to-do')} done`, d.trained > 0 && many(d.trained, 'workout'), d.text && 'written about'].filter(Boolean).join(', ');
    scene.replaceChildren(...days.map((d, i) => h('li', { style: `left:${i * wide}%;width:${wide}%` }, h('button', { type: 'button', class: `back-day${d.date === act.today() ? ' today' : ''}`, 'aria-label': words(d), title: words(d), 'data-key': `back-${d.date}`, onclick: () => act.open(d.date) },
      d.mood && h('span', { class: `back-mood m${d.mood}`, style: `top:${height(d.mood)}%` }, moodIcon(d.mood)),
      d.done.length > 0 && h('span', { class: 'back-stars' }, d.done.slice(0, 5).map(() => h('i', { class: 'did-star' })))))));
    scene.prepend(h('li', { class: 'back-line', role: 'presentation', 'aria-hidden': 'true' }, line));
    scene.classList.toggle('many', days.length > 7);
    labels.replaceChildren(...days.map((d, i) => (days.length === 7 || i === 0 || (i + 1) % 5 === 0) && !(i === 30) && h('span', { class: d.date === act.today() ? 'major' : '', style: `left:${place(i)}%` },
      days.length === 7 ? [h('span', {}, say(d.date, { weekday: 'short' })), ' ', String(+d.date.slice(8))] : String(i + 1))).filter(Boolean));
  }

  function draw() {
    if (!date) return;
    const today = act.today();
    const days = daysOf(span, date, act.first());
    const shut = days.some((day) => day <= today && act.safe().shutOn(day));
    const found = lookOver(days, { record: act.record, entry: act.entry, habits: shut ? [] : act.habits(), today, now: act.now(), trained: act.trained });
    const [from, to] = [days[0], days.at(-1)];
    const year = from.slice(0, 4) !== today.slice(0, 4) || to.slice(0, 4) !== today.slice(0, 4);
    title.textContent = span === 'month' ? say(from, { month: 'long', year: 'numeric' })
      : `${say(from, { month: 'long', day: 'numeric' })} to ${say(to, { ...(monthOf(from) !== monthOf(to) && { month: 'long' }), day: 'numeric' })}${year ? `, ${to.slice(0, 4)}` : ''}`;
    about.textContent = days.includes(today) ? `This ${span}${today === to ? '' : ' so far'}.` : from > today ? 'Still to come.' : longAgo(span, from, today);
    before.setAttribute('aria-label', `Previous ${span}`);
    after.setAttribute('aria-label', `Next ${span}`);
    if (to >= today && document.activeElement === after) before.focus({ preventScroll: true }); // the button is turned off
    after.disabled = to >= today;
    views.forEach((b, i) => b.setAttribute('aria-pressed', String(['week', 'month'][i] === span)));
    locked.hidden = !shut;
    if (shut) unlock.draw();
    const signature = JSON.stringify([today, found, shut]);
    if (scene.dataset.signature === signature) return;
    const held = scene.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    scene.dataset.signature = signature;
    drawDays(found.days);
    paint(found.days);
    if (held) scene.querySelector(`[data-key="${held}"]`)?.focus({ preventScroll: true });
    const said = tell(found, span);
    told.hidden = shut && !said.length; // more is known, but not without the passphrase
    told.textContent = said.length ? said.join(' ') : from > today ? 'These days are still ahead.' : `Nothing is kept from this ${span}. Araw remembers the days from when you began to use it, and you can still write about any of them.`;
    const pictures = found.past.filter((d) => d.photo);
    photos.hidden = !pictures.length;
    fill(photos, [span, pictures.map((d) => [d.date, d.photo])], () => pictures.map((d) => h('button', { type: 'button', class: 'back-photo', 'data-key': `photo-${d.date}`, onclick: () => act.open(d.date) },
      frame(act.photos(), d.photo), h('span', {}, h('span', { class: 'sr' }, 'Photo of '), say(d.date, span === 'week' ? { weekday: 'long' } : { month: 'short', day: 'numeric' })))));
    fill(pages, found.wrote, () => (found.wrote.length ? [h('h3', {}, 'What you wrote'), h('ul', {}, found.wrote.toReversed().map((d) => h('li', {}, h('button', { type: 'button', class: 'back-page', 'data-key': `page-${d.date}`, onclick: () => act.open(d.date) },
      d.mood ? moodIcon(d.mood) : h('span', { class: 'mood-icon' }), h('span', {}, h('strong', {}, say(d.date, { weekday: 'long', month: 'long', day: 'numeric' })), h('span', { class: 'memory-text' }, d.text))))))] : []));
    drawSide(found, days, today);
  }

  function drawSide({ habits, time, finished }, days, today) {
    const most = time[0]?.[1] ?? 1;
    fill(side, [habits, time, finished, today], () => [
      habits.length > 0 && h('section', {}, h('h3', {}, 'Habits'), h('ul', { class: 'back-habits' }, habits.map((x) => h('li', {},
        h('div', {}, h('strong', {}, x.name), h('span', { class: 'meta' }, many(x.count, 'day'))),
        h('div', { class: 'back-dots', 'aria-hidden': 'true', style: `--days:${days.length === 7 ? 7 : 16}` }, days.map((d) => h('i', { class: x.days[d] ? 'did-star' : d > today ? 'none ahead' : 'none' }))))))),
      time.length > 0 && h('section', {}, h('h3', {}, 'Time on the calendar'), h('ul', { class: 'back-time' }, time.map(([kind, n]) => h('li', {}, h('span', {}, KINDS[kind]), h('i', { class: kind, 'aria-hidden': 'true', style: `--part:${Math.max(3, (n / most) * 100)}%` }), h('span', {}, hoursOf(n)))))),
      finished.length > 0 && h('section', {}, h('h3', {}, 'Finished'), h('ul', { class: 'day-list' }, finished.toReversed().slice(0, MOST).map((x) => h('li', { class: 'happened-row did' }, h('i', { class: 'did-star', 'aria-hidden': 'true' }), h('span', { class: 'day-time' }, say(x.date, days.length === 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' })), h('strong', {}, x.title)))),
        finished.length > MOST && h('p', { class: 'meta' }, `And ${finished.length - MOST} more. Open a day to see all of it.`)),
    ]);
  }

  return {
    draw,
    show(nextSpan, nextDate) { [span, date] = [nextSpan, nextDate]; draw(); },
    close() { date = null; },
  };
}
