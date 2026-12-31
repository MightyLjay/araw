// The calendar. Every day is painted as its own sky: dawn at the top, night at the bottom,
// sunset where the sun really sets that day, and rain at the hours it is forecast.
import { weekBriefing } from './briefing.js';
import { addMonths, dayName, daysBetween, daysFrom, monthDays, monthOf, say, shift, weekStart } from './dates.js';
import { $, fill, h } from './dom.js';
import { allDayOn, lanes, onDay } from './events.js';
import { colours } from './sky.js';
import { clamp, clock, DAY_START } from './time.js';

const END = 1440;
const STEP = 15;
const small = matchMedia('(max-width: 760px)');
// Weeks start on the day they do where you are.
const FIRST = (() => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() ?? l.weekInfo).firstDay % 7; } catch { return 1; } })();

const hourLabel = (t) => `${(t / 60) % 12 || 12} ${t < 720 ? 'am' : 'pm'}`;
const span = (e) => `${clock(e.start)} to ${clock(e.ends ?? e.end)}`;
/** When an event on a day ends, with the day if that isn't by the next night. */
const till = (e, d) => `${e.ends > 2880 ? `${say(shift(d, Math.floor(e.ends / 1440)), { weekday: 'long' })} at ` : ''}${clock(e.ends ?? e.end)}`;
const snap = (t) => Math.round(t / STEP) * STEP;

const skies = new Map();
/** A whole day of sky as a gradient. */
function paint(light, from, direction = '180deg') {
  const key = JSON.stringify([light.sunrise, light.sunset, light.rains, from, direction]);
  if (!skies.has(key)) {
    const stops = [];
    for (let t = from; t <= END; t += 30) stops.push(`rgb(${colours(Math.min(t, END - 1), light)[3].map(Math.round).join(' ')}) ${(((t - from) / (END - from)) * 100).toFixed(1)}%`);
    skies.set(key, `linear-gradient(${direction}, ${stops.join(', ')})`);
  }
  return skies.get(key);
}

/**
 * act: open(event, element), create(fields), move(event, fields), drop(item, fields), look(days), day(date), busy(),
 * pass(x, y) while something is carried
 */
export function createCalendar(act) {
  const root = $('calendar-body');
  let state = null;
  let view = 'week';
  let cursor = null;
  let first = DAY_START; // the hour the columns start at
  let expected = null; // what is being typed into the to-do box, if it has a time

  const shown = () => (view === 'week' ? daysFrom(weekStart(cursor, FIRST), 7) : monthDays(cursor, FIRST));

  /* ---------- drawing ---------- */

  function draw(next) {
    if (next) {
      if (state && state.mode !== next.mode) cursor = null;
      state = next;
    }
    cursor ??= state.today;
    const days = shown();
    const { today, now, version, slots, done } = state;
    const [from, to] = [days[0], days[6]];
    const same = monthOf(from) === monthOf(to);
    $('calendar-title').textContent = view === 'month' || same || small.matches ? say(cursor, { month: 'long', year: 'numeric' })
      : `${say(from, { month: 'short', ...(from.slice(0, 4) !== to.slice(0, 4) && { year: 'numeric' }) })} – ${say(to, { month: 'short', year: 'numeric' })}`;
    for (const name of ['week', 'month']) $(`view-${name}`).setAttribute('aria-pressed', String(view === name));
    $('earlier').setAttribute('aria-label', `Previous ${view}`);
    $('later').setAttribute('aria-label', `Next ${view}`);
    const told = view === 'week' ? weekBriefing({ days, ...state }) : '';
    $('week-briefing').textContent = told;
    $('week-briefing').hidden = !told;

    const phases = days.includes(today) ? onDay(state.events, today).map((e) => (e.end <= now) + (e.start <= now)) : [];
    fill(root, [version, view, cursor, small.matches, today, phases, slots.map((s) => [s.id, s.start, !!done[s.id]])], () => {
      if (small.matches) return phone(days);
      return view === 'week' ? week(days) : month(days);
    });
    const sun = root.querySelector('.day-sun');
    if (sun) {
      sun.hidden = now < first;
      sun.style.top = `${((now - first) / (END - first)) * 100}%`;
      sun.classList.toggle('moon', now < state.light(today).sunrise || now >= state.light(today).sunset);
    }
    drawExpected();
  }

  /** Where the words in the to-do box would land: a dashed block in the week, or a marked day in the month. */
  function drawExpected() {
    for (const el of root.querySelectorAll('.expected')) el.remove();
    for (const el of root.querySelectorAll('.marked')) el.classList.remove('marked');
    if (!expected) return;
    for (const el of root.querySelectorAll('[data-date], .pick')) {
      const day = el.dataset.date ?? el.dataset.key.slice(5);
      const [part] = onDay([expected], day);
      if (!part && !allDayOn([expected], day).length) continue;
      if (!part || !el.matches('.column')) { el.classList.add('marked'); continue; }
      const top = Math.max(part.start, first);
      if (part.end > top) el.append(h('div', { class: 'slot-hint expected', 'aria-hidden': 'true', style: `top:${((top - first) / (END - first)) * 100}%;height:${((part.end - top) / (END - first)) * 100}%` }, expected.title));
    }
  }

  const phase = (e, date) => (date < state.today || (date === state.today && e.end <= state.now) ? 'past' : date === state.today && e.start <= state.now ? 'current' : '');
  const looks = (e, date) => `${e.kind} ${e.allDay ? (date < state.today ? 'past' : '') : phase(e, date)}${e.task && state.done[e.task] ? ' done' : ''}`;
  const label = (e, date) => `${e.title}, ${say(date, { weekday: 'long', month: 'long', day: 'numeric' })}, ${e.allDay ? 'all day' : span(e)}`;
  const open = (e) => (click) => act.open(e.whole ?? e, click.currentTarget);

  /** One event in a column, or a planned task that isn't on the calendar yet. */
  function block({ event: e, lane, lanes: count }, d, top, height) {
    const draft = !e.whole;
    const minutes = e.end - e.start;
    const long = minutes >= 60 && !draft;
    return h('button', {
      type: 'button', 'data-key': `${draft ? 'draft' : 'block'}-${e.id}-${d}`, 'data-id': draft ? null : e.id,
      class: `block ${draft ? `draft${state.done[e.id] ? ' done' : ''}` : looks(e, d)}${minutes < 60 ? ' short' : minutes < 80 ? ' snug' : minutes < 110 ? ' mid' : ''}${e.whole?.locked ? ' locked' : ''}`,
      style: `top:${top};height:${height};left:${(lane / count) * 100}%;width:${100 / count}%`,
      onclick: draft ? (click) => act.openSlot(e, click.currentTarget) : open(e),
    }, h('strong', {}, e.title), long && ' ', long && h('span', {}, clock(e.start)),
    h('span', { class: 'sr' }, `${long ? '' : `, ${clock(e.start)}`} to ${till(e, d)}, ${say(d, { weekday: 'long' })}${draft ? ', planned' : ''}`),
    !draft && h('i', { class: 'grip' }));
  }

  function week(days) {
    const timed = days.map((d) => onDay(state.events, d));
    const early = Math.min(...timed.flat().map((e) => e.start), DAY_START);
    first = Math.floor(early / 60) * 60;
    const hours = [];
    for (let t = first; t < END; t += 60) hours.push(t);
    const at = (t) => `${((t - first) / (END - first)) * 100}%`;
    const size = (from, to) => `${((to - from) / (END - first)) * 100}%`;
    const whole = days.map((d) => allDayOn(state.events, d));

    const names = h('div', { class: 'week-names' }, h('span'), days.map((d) => {
      const { high } = state.light(d);
      return h('button', { type: 'button', class: `day-name${d === state.today ? ' today' : d < state.today ? ' past' : ''}${state.written(d) ? ' written' : ''}`, title: 'Open this day', 'data-key': `name-${d}`, onclick: () => act.day(d) },
        h('span', { class: 'day-short' }, say(d, { weekday: 'short' })), ' ',
        h('b', {}, Number(d.slice(8))),
        high != null && h('span', { class: 'high' }, `${high}°`), h('span', { class: 'sr' }, `, open ${say(d, { month: 'long', day: 'numeric' })}${state.written(d) ? ', written about' : ''}`));
    }));
    const banner = whole.some((list) => list.length) && h('div', { class: 'week-whole' }, h('span', { class: 'gutter-note' }, 'All day'), days.map((d, i) => h('div', {}, whole[i].map((e) => h('button', {
      type: 'button', class: `chip ${looks(e, d)}`, 'data-key': `whole-${e.id}-${d}`, 'aria-label': label(e, d), onclick: open(e),
    }, e.title)))));

    const columns = days.map((d, i) => {
      const light = state.light(d);
      return h('div', { class: `column${d < state.today ? ' past' : ''}`, 'data-date': d, style: `--sky:${paint(light, first)}` },
        light.rains.filter((r) => r.end > first).map((r) => h('div', { class: 'shower', 'aria-hidden': 'true', style: `top:${at(Math.max(r.start, first))};height:${size(Math.max(r.start, first), r.end)}` })),
        h('ol', { 'aria-label': say(d, { weekday: 'long', month: 'long', day: 'numeric' }) },
          lanes([...timed[i], ...(d === state.today ? state.slots : [])].sort((a, b) => a.start - b.start), 20).map((spot) => h('li', {}, block(spot, d, at(spot.event.start), size(spot.event.start, spot.until))))),
        d === state.today && h('div', { class: 'day-sun', 'aria-hidden': 'true' }));
    });
    const grid = h('div', { class: 'week-columns', style: `--rows:${hours.length}` },
      h('div', { class: 'gutter', 'aria-hidden': 'true' }, hours.map((t) => h('span', { style: `top:${at(t)}` }, hourLabel(t)))), columns);
    return [names, banner, grid];
  }

  /** A day as a thin strip of sky, with its events standing on it. */
  function strip(d) {
    const at = (t) => clamp(((t - DAY_START) / (END - DAY_START)) * 100, 0, 100);
    return h('span', { class: 'strip', 'aria-hidden': 'true', style: `--sky:${paint(state.light(d), DAY_START, '90deg')}` },
      onDay(state.events, d).map((e) => h('i', { class: e.kind, style: `left:${at(e.start)}%;width:${Math.max(4, at(e.end) - at(e.start))}%` })));
  }

  function month(days) {
    const MOST = 3;
    return [
      h('div', { class: 'month-names' }, days.slice(0, 7).map((d) => h('span', {}, say(d, { weekday: 'short' })))),
      h('ol', { class: 'month' }, days.map((d) => {
        const list = [...allDayOn(state.events, d), ...onDay(state.events, d)];
        const cut = list.length > MOST ? list.slice(0, MOST - 1) : list;
        return h('li', { class: `cell${d === state.today ? ' today' : d < state.today ? ' past' : ''}${monthOf(d) !== monthOf(cursor) ? ' other' : ''}${state.written(d) ? ' written' : ''}`, 'data-date': d },
          h('button', { type: 'button', class: 'cell-add', tabindex: -1, 'aria-label': `Add an event on ${say(d, { month: 'long', day: 'numeric' })}`, onclick: () => act.busy() || act.create({ date: d }) }, h('span', {}, 'Add')),
          h('button', { type: 'button', class: 'number', title: 'Open this day', 'data-key': `number-${d}`, 'aria-label': `Open ${say(d, { weekday: 'long', month: 'long', day: 'numeric' })}${state.written(d) ? ', written about' : ''}`, onclick: () => act.day(d) }, h('b', {}, Number(d.slice(8)))),
          strip(d),
          cut.map((e) => h('button', { type: 'button', class: `line ${looks(e, d)}`, 'data-key': `line-${e.id}-${d}`, 'data-id': e.id, 'aria-label': label(e, d), onclick: open(e) },
            h('i', { class: 'swatch' }), h('span', {}, e.title))),
          list.length > cut.length && h('button', { type: 'button', class: 'more', 'data-key': `more-${d}`, 'aria-label': `${list.length - cut.length} more on ${say(d, { month: 'long', day: 'numeric' })}`, onclick: () => go(d, 'week') }, `${list.length - cut.length} more`));
      })),
    ];
  }

  function phone(days) {
    const list = [...allDayOn(state.events, cursor), ...onDay(state.events, cursor)];
    const drafts = cursor === state.today ? state.slots : [];
    const { high, rains } = state.light(cursor);
    const about = [high != null && `High of ${high}°`, ...rains.map((r) => `rain ${span(r)}`)].filter(Boolean).join(', ');
    return [
      h('div', { class: `days ${view}` },
        days.slice(0, 7).map((d) => h('span', { class: 'day-short', 'aria-hidden': 'true' }, say(d, { weekday: 'narrow' }))),
        days.map((d) => h('button', {
          type: 'button', class: `pick${d === state.today ? ' today' : ''}${view === 'month' && monthOf(d) !== monthOf(cursor) ? ' other' : ''}${state.written(d) ? ' written' : ''}`, 'data-key': `pick-${d}`, 'aria-pressed': String(d === cursor),
          'aria-label': `${say(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${onDay(state.events, d).length + allDayOn(state.events, d).length} events${state.written(d) ? ', written about' : ''}`, onclick: () => go(d),
        }, h('b', {}, Number(d.slice(8))), strip(d)))),
      h('div', { class: 'picked-day' }, h('h3', { class: 'picked' }, cursor === state.today ? `Today, ${dayName(cursor)}` : say(cursor, { weekday: 'long', month: 'long', day: 'numeric' })),
        h('button', { type: 'button', class: 'outline', 'data-key': 'open-day', onclick: () => act.day(cursor) }, state.written(cursor) ? 'Read this day' : 'Open this day')),
      about && h('p', { class: 'meta' }, about),
      h('ul', { class: 'day-list' }, !list.length && !drafts.length ? h('li', { class: 'empty' }, 'Nothing on the calendar.') : [
        ...list.map((e) => h('li', {}, h('button', { type: 'button', class: `day-row ${looks(e, cursor)}`, 'data-key': `row-${e.id}`, onclick: open(e) },
          h('i', { class: 'swatch' }), h('span', { class: 'day-time' }, e.allDay ? 'All day' : clock(e.start)),
          h('span', {}, h('strong', {}, e.title), h('span', { class: 'meta' }, [e.place, !e.allDay && `until ${till(e, cursor)}`].filter(Boolean).join(', ')))))),
        ...drafts.map((s) => h('li', {}, h('button', { type: 'button', class: `day-row draft-row${state.done[s.id] ? ' done' : ''}`, 'data-key': `row-${s.id}`, onclick: (click) => act.openSlot(s, click.currentTarget) },
          h('i', { class: 'swatch' }), h('span', { class: 'day-time' }, clock(s.start)), h('span', {}, h('strong', {}, s.title), h('span', { class: 'meta' }, 'planned task'))))),
      ]),
    ];
  }

  /* ---------- moving around ---------- */

  function go(date, nextView = view) {
    cursor = date;
    view = nextView;
    draw();
    act.look(shown());
  }
  const step = (by) => {
    // Land on today, or else the first of the month, rather than on a stray date.
    if (view === 'week') return go(shift(cursor, by * 7));
    const next = addMonths(cursor, by);
    go(monthOf(next) === monthOf(state.today) ? state.today : `${monthOf(next)}-01`);
  };
  $('earlier').addEventListener('click', () => step(-1));
  $('later').addEventListener('click', () => step(1));
  $('to-today').addEventListener('click', () => go(state.today));
  for (const name of ['week', 'month']) $(`view-${name}`).addEventListener('click', () => go(cursor, name));
  small.addEventListener('change', () => { delete root.dataset.signature; draw(); });

  /* ---------- dragging, with a mouse or pen ---------- */

  let drag = null; // { kind: new | move | size | drop, x, y, event, item, grab, live }
  const ghost = h('div', { class: 'ghost-block', hidden: true }, h('strong'), h('span'));
  const carried = h('div', { class: 'carried', hidden: true });
  document.body.append(carried);

  const minuteAt = (column, y) => { const box = column.getBoundingClientRect(); return first + ((y - box.top) / box.height) * (END - first); };
  /** The day under the pointer. With `near`, the closest column counts too. */
  function dayAt(x, y, near) {
    const targets = [...root.querySelectorAll('[data-date]')];
    const inside = targets.find((el) => { const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && (near || (y >= b.top && y <= b.bottom)); });
    if (inside || !near) return inside;
    return targets.reduce((best, el) => { const b = el.getBoundingClientRect(); const far = Math.abs(x - (b.left + b.width / 2)); return far < best.far ? { el, far } : best; }, { far: Infinity }).el;
  }

  // Shows where a click would put an event, so it's plain that the sky can be clicked.
  const hint = h('div', { class: 'slot-hint', 'aria-hidden': 'true' });
  root.addEventListener('pointermove', (e) => {
    const column = !drag && e.pointerType !== 'touch' && !e.target.closest('button') && e.target.closest('.column');
    if (!column) return hint.remove();
    const start = clamp(Math.floor(minuteAt(column, e.clientY) / 30) * 30, first, END - 30);
    hint.textContent = `+ ${clock(start)}`;
    hint.style.top = `${((start - first) / (END - first)) * 100}%`;
    hint.style.height = `${((Math.min(END, start + 60) - start) / (END - first)) * 100}%`;
    if (hint.parentNode !== column) column.append(hint);
  });
  root.addEventListener('pointerleave', () => hint.remove());

  root.addEventListener('pointerdown', (e) => {
    if (e.button || e.pointerType === 'touch' || !e.target.closest('[data-date]') || act.busy()) return;
    const block = e.target.closest('.block, .line');
    const event = block && state.events.find((x) => x.id === block.dataset.id);
    const column = e.target.closest('.column');
    if (block ? !event || event.locked || (!event.allDay && (event.start < 0 || event.end > END)) : !column || e.target.closest('button')) return;
    const t = column ? minuteAt(column, e.clientY) : 0;
    begin(e, block
      ? { kind: e.target.closest('.grip') ? 'size' : 'move', event, grab: t - event.start }
      : { kind: 'new', from: Math.floor(t / 30) * 30, date: column.dataset.date });
  });
  // A finger scrolls the page, so on touch screens a tap makes the event instead.
  root.addEventListener('click', (e) => {
    const column = e.target.closest('.column');
    if (e.pointerType !== 'touch' || !column || e.target.closest('button') || act.busy()) return;
    const start = Math.floor(minuteAt(column, e.clientY) / 30) * 30;
    act.create({ date: column.dataset.date, start, end: Math.min(END, start + 60) });
  });

  function begin(e, what) {
    hint.remove();
    drag = { ...what, x: e.clientX, y: e.clientY, at: { x: e.clientX, y: e.clientY }, live: false };
    addEventListener('pointermove', track);
    addEventListener('pointerup', release);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', escape, true);
  }
  function track(e) {
    drag.at = { x: e.clientX, y: e.clientY };
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.live = true;
      document.body.classList.add('carrying');
      drag.frame = requestAnimationFrame(nudge);
    }
    follow();
  }
  /** Scrolls the page when something is held near the top or bottom edge. */
  function nudge() {
    if (!drag?.live) return;
    const { y } = drag.at;
    const by = y < 70 ? (y - 70) / 5 : y > innerHeight - 70 ? (y - innerHeight + 70) / 5 : 0;
    if (by && drag.kind !== 'new') { scrollBy(0, by); follow(); }
    drag.frame = requestAnimationFrame(nudge);
  }

  function follow() {
    const { kind, at, event, item } = drag;
    if (kind === 'drop') act.pass(at.x, at.y);
    const target = kind === 'new' || kind === 'size' ? root.querySelector(`[data-date="${kind === 'new' ? drag.date : event.date}"]`) : dayAt(at.x, at.y, kind === 'move' && view === 'week');
    for (const el of root.querySelectorAll('.over')) el.classList.remove('over');
    drag.to = null;
    if (kind === 'drop') {
      carried.hidden = Boolean(target);
      carried.textContent = item.title;
      carried.style.translate = `${at.x + 12}px ${at.y + 10}px`;
    }
    ghost.hidden = true;
    if (!target) return;
    const date = target.dataset.date;
    if (!target.matches('.column') || event?.allDay) {
      target.classList.add('over');
      drag.to = { date };
      return;
    }
    const t = minuteAt(target, at.y);
    if (kind === 'new') {
      const other = snap(t);
      drag.to = { date, start: Math.max(first, Math.min(drag.from, other)), end: Math.min(END, Math.max(drag.from + STEP, other)) };
    } else if (kind === 'size') {
      drag.to = { date, start: event.start, end: clamp(snap(t), event.start + STEP, END) };
    } else {
      const length = kind === 'move' ? event.end - event.start : item.minutes;
      const start = clamp(snap(t - (kind === 'move' ? drag.grab : 0)), first, Math.max(first, END - length));
      drag.to = { date, start, end: Math.min(END, start + length) };
    }
    const { start, end } = drag.to;
    ghost.className = `ghost-block ${event?.kind ?? item?.kind ?? 'personal'}`;
    ghost.firstChild.textContent = event?.title ?? item?.title ?? 'New event';
    ghost.lastChild.textContent = `${clock(start)} to ${clock(end)}`;
    ghost.style.top = `${((start - first) / (END - first)) * 100}%`;
    ghost.style.height = `${((end - start) / (END - first)) * 100}%`;
    ghost.hidden = false;
    if (ghost.parentNode !== target) target.append(ghost);
  }

  function release() {
    const { kind, live, to, event, item, from, date } = drag;
    end();
    if (live) {
      // The click that ends a drag shouldn't also open what was dragged.
      const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
    }
    if (kind === 'new') return act.create(live && to ? to : { date, start: from, end: Math.min(END, from + 60) });
    if (!live || !to) return;
    if (kind === 'drop') return act.drop(item, to);
    if (event.allDay) {
      const by = daysBetween(event.date, to.date);
      return by && act.move(event, { allDay: true, date: to.date, last: shift(event.last ?? event.date, by) });
    }
    const next = { date: to.date, start: to.start ?? event.start, end: to.end ?? event.end };
    if (next.date !== event.date || next.start !== event.start || next.end !== event.end) act.move(event, next);
  }
  function end() {
    cancelAnimationFrame(drag?.frame);
    drag = null;
    ghost.hidden = true;
    ghost.remove();
    carried.hidden = true;
    document.body.classList.remove('carrying');
    for (const el of root.querySelectorAll('.over')) el.classList.remove('over');
    removeEventListener('pointermove', track);
    removeEventListener('pointerup', release);
    removeEventListener('pointercancel', cancel);
    removeEventListener('keydown', escape, true);
  }
  const cancel = () => end();
  const escape = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };

  return {
    draw, go,
    expect(slot) { if (expected || slot) { expected = slot; drawExpected(); } },
    get cursor() { return cursor ?? state?.today; },
    get days() { return shown(); },
    /** Starts carrying a task or an email towards the calendar. */
    carry(item, e) { if (!small.matches && !e.button && e.pointerType !== 'touch') begin(e, { kind: 'drop', item }); },
  };
}
