// How a day was, as its weather, and the few small things you want to do every day.
import { shift } from './dates.js';
import { fill, h, refocus } from './dom.js';

export const MOST_HABITS = 5;
const LONGEST = 40;

const CLOUD = '<path class="cloud" d="M11 27a5.5 5.5 0 0 1 .6-10.9 8 8 0 0 1 15.2 1.6A4.8 4.8 0 0 1 26.5 27z"/>';
const sunAt = (x, y, r) => `<circle class="sunny" cx="${x}" cy="${y}" r="${r}"/>`;
/** From 1, the worst, to 5, the best. */
export const MOODS = [
  { name: 'Stormy', means: 'a hard day', art: `${CLOUD.replace('cloud', 'cloud dark')}<path class="bolt" d="M20 22l-5 7h4l-2 6 6-8h-4l2-5z"/>` },
  { name: 'Rainy', means: 'not a good day', art: `${CLOUD}<path class="drops" d="M13 30l-1.5 4M19 30l-1.5 4M25 30l-1.5 4"/>` },
  { name: 'Cloudy', means: 'an ordinary day', art: `<g transform="translate(0 2)">${CLOUD}</g>` },
  { name: 'Bright', means: 'a good day', art: `${sunAt(25, 13, 7)}<g transform="translate(-1 4)">${CLOUD}</g>` },
  { name: 'Sunny', means: 'a great day', art: `${sunAt(19, 19, 8)}<path class="rays" d="M19 4v4M19 30v4M4 19h4M30 19h4M8.4 8.4l2.8 2.8M26.8 26.8l2.8 2.8M8.4 29.6l2.8-2.8M26.8 11.2l2.8-2.8"/>` },
];
export function moodIcon(mood) {
  const icon = h('span', { class: 'mood-icon', 'aria-hidden': 'true' });
  icon.innerHTML = `<svg viewBox="0 0 38 38">${MOODS[mood - 1].art}</svg>`;
  return icon;
}

/**
 * The habits to show on a day: the ones you had then, and any that is ticked. A new one can be ticked for the
 * week before it was made. `all` are [id, { name, made, ended }].
 */
export const habitsOn = (all, date, ticked = {}) => all.map(([id, habit]) => ({ id, ...habit }))
  .filter((x) => ticked[x.id] || (date >= shift(x.made, -7) && !(x.ended <= date)))
  .sort((a, b) => (a.made + a.id < b.made + b.id ? -1 : 1));

/** Five sorts of weather to choose from. Pressing the chosen one again takes it back. choose(mood): undefined for none. */
export function createMoods(choose) {
  const buttons = MOODS.map(({ name, means }, i) => h('button', { type: 'button', class: 'mood', 'aria-pressed': 'false', title: `${name}: ${means}`, onclick: () => choose(buttons[i].getAttribute('aria-pressed') === 'true' ? undefined : i + 1) },
    moodIcon(i + 1), h('span', {}, name, h('span', { class: 'sr' }, `, ${means}`))));
  const el = h('div', { class: 'moods', role: 'group', 'aria-label': 'How the day was' }, buttons);
  return { el, draw(mood) { buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(mood === i + 1))); } };
}

/**
 * act: all() the habits as [id, habit], put(id, habit or undefined), today(), tick(date, id, on), said(message, undo).
 * `whole` also lets you add and change them. Without it there are only the boxes to tick.
 */
export function createHabits(act, { whole = false } = {}) {
  let date = null;
  let ticked = {};
  let editing = false;
  const el = h('div', { class: 'habits' });

  const chip = (x) => h('label', { class: 'habit' }, h('input', { type: 'checkbox', checked: Boolean(ticked[x.id]), 'data-key': `habit-${x.id}`, onchange: (e) => act.tick(date, x.id, e.target.checked) }), h('span', {}, x.name));
  const going = () => habitsOn(act.all(), act.today()).filter((x) => !x.ended);
  const tidy = (text) => text.replace(/\s+/g, ' ').trim().slice(0, LONGEST);

  function add(e) {
    e.preventDefault();
    const box = e.target.elements.name;
    const name = tidy(box.value);
    if (!name) return box.focus();
    if (going().some((x) => x.name.toLowerCase() === name.toLowerCase())) { box.setCustomValidity('You have that one already.'); return void box.reportValidity(); }
    box.value = '';
    act.put(`h${Date.now().toString(36)}`, { name, made: act.today() });
    el.querySelector('[name="name"]')?.focus();
  }
  const now = (id) => act.all().find(([key]) => key === id)?.[1];
  function rename(id, box) {
    const [habit, name] = [now(id), tidy(box.value)];
    if (!habit) return;
    box.value = name || habit.name;
    if (name && name !== habit.name) act.put(id, { ...habit, name });
  }
  function stop(id) {
    const habit = now(id);
    const used = act.used(id);
    act.put(id, used ? { ...habit, ended: act.today() } : undefined); // one that was never ticked leaves nothing behind
    act.said(`Stopped “${habit.name}”${used ? '. The days you did it stay' : ''}`, () => act.put(id, habit));
  }
  const addRow = () => h('form', { class: 'field add-row habit-add', onsubmit: add },
    h('input', { type: 'text', name: 'name', maxlength: LONGEST, autocomplete: 'off', placeholder: 'Read 10 pages', 'aria-label': 'A new habit', 'data-key': 'habit-new', oninput: (e) => e.target.setCustomValidity('') }),
    h('button', { type: 'submit', class: 'outline' }, 'Add'));
  const editRow = ({ id, name }) => h('li', { class: 'field' }, h('input', { type: 'text', value: name, maxlength: LONGEST, 'data-key': `name-${id}`, onchange: (e) => rename(id, e.target), onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); refocus('habit-edit'); } } }),
    h('button', { type: 'button', class: 'text quiet', 'data-key': `stop-${id}`, onclick: () => stop(id) }, 'Stop', h('span', { class: 'sr' })));
  /** The names in the rows. A row stays when only its name changes, as you may be pressing the button beside it right now. */
  function nameRows(mine) {
    for (const { id, name } of mine) {
      const box = el.querySelector(`[data-key="name-${id}"]`);
      if (box !== document.activeElement) box.value = name;
      box.setAttribute('aria-label', `Name of “${name}”`);
      box.nextSibling.lastChild.textContent = ` ${name}`;
    }
  }

  function draw(day, ticks = {}) {
    if (day !== date) editing = false;
    [date, ticked] = [day, ticks];
    const list = habitsOn(act.all(), date, ticked);
    const mine = whole ? going() : [];
    const past = date < act.today();
    if (!mine.length) editing = false;
    el.hidden = whole ? date > act.today() : !list.length;
    fill(el, editing ? [date, mine.map((x) => x.id)] : [date, list, ticked, mine], () => (!whole ? [h('div', { class: 'habit-chips' }, list.map(chip))] : [
      h('div', { class: 'habit-head' }, h('h3', {}, 'Habits'), mine.length > 0 && h('button', { type: 'button', class: 'text', 'data-key': 'habit-edit', 'aria-expanded': String(editing), onclick: () => { editing = !editing; draw(date, ticked); refocus('habit-edit'); } }, editing ? 'Done' : 'Change')),
      !editing && list.length > 0 && h('div', { class: 'habit-chips' }, list.map(chip)),
      !mine.length && !(past && list.length) && h('p', { class: 'meta' }, `Up to ${['', 'one', 'two', 'three', 'four', 'five'][MOST_HABITS]} small things to do every day. Each one you tick is part of that day.`),
      editing && h('ul', { class: 'habit-edit' }, mine.map(editRow)),
      (editing || !mine.length) && !(past && list.length && !editing) && (mine.length < MOST_HABITS ? addRow() : h('p', { class: 'meta' }, 'Five is the most. Stop one to add another.')),
    ].filter(Boolean)));
    if (editing) nameRows(mine);
    for (const input of el.querySelectorAll('.habit input')) input.checked = Boolean(ticked[input.dataset.key.slice(6)]);
  }
  return { el, draw };
}
