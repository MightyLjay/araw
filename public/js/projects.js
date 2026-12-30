// The Projects section: every project is a boat. Ones you worked on lately float close, quiet ones
// drift towards the horizon, and a raised flag means Claude is waiting for you.
import { arrange, boatIcon, chooseSails } from './boats.js';
import { $, fill, h } from './dom.js';

const KEPT = 'araw.projects.v1';
const HOUR = 36e5;

export function ago(last, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - last) / 60000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : `${Math.round(days / 7)} weeks ago`;
}


/** The line above the sea. */
export function fleetHeadline(projects) {
  const waiting = projects.filter((p) => p.state === 'waiting');
  if (!projects.length) return 'No boats on the water yet.';
  if (!waiting.length) return 'Nothing is waiting for you.';
  if (waiting.length === 1) return `${waiting[0].name} is waiting for you.`;
  return `${['Two', 'Three', 'Four', 'Five', 'Six'][waiting.length - 2] ?? waiting.length} projects are waiting for you.`;
}

/**
 * act: open(anchor, title, when, lines, actions), plan(project), notes() for what you saved about
 * your projects, note(id, fields), toast(message, undo), local() for whether Araw runs on your own
 * computer, changed()
 */
export function createProjects(act) {
  const small = matchMedia('(max-width: 860px)');
  let mode = 'sample';
  let sample = [];
  let mine = []; // the real ones, from this computer
  let state = 'loading'; // loading, ready, old, away
  let picked = null;
  let typing = null; // a next step that isn't saved yet, so a redraw doesn't lose it: { id, text }
  let boats = [];
  let asked = 0;

  const all = () => (mode === 'mine' ? mine : sample);
  const isShown = (p) => { const n = act.notes()[p.id]; return n?.hidden ? false : p.shown !== false || Boolean(n?.shown); };
  const shown = () => all().filter(isShown);
  const current = () => shown().find((p) => p.id === picked) ?? shown().find((p) => p.state === 'waiting') ?? shown()[0];

  /** Asks the program serving this page. Only a copy of Araw running on your computer can answer. */
  async function refresh(force = false) {
    if (mode !== 'mine' || (!force && Date.now() - asked < 20000)) return;
    asked = Date.now();
    try {
      if (!await act.local()) throw new Error('not on this computer');
      const answer = await fetch('local/projects.json', { cache: 'no-store' });
      if (!answer.ok) throw new Error('not here');
      mine = (await answer.json()).projects;
      state = 'ready';
      try { localStorage.setItem(KEPT, JSON.stringify(mine)); } catch { /* the list still works, it just isn't kept */ }
    } catch {
      if (!mine.length) try { mine = JSON.parse(localStorage.getItem(KEPT)) ?? []; } catch { mine = []; }
      state = mine.length ? 'old' : 'away';
    }
    act.changed();
  }

  function place(size) {
    const list = shown();
    const sails = chooseSails(all().map((p) => p.id));
    const now = Date.now();
    const sea = arrange(list.map((p) => ({ id: p.id, name: p.name, state: p.state, days: (now - p.last) / (24 * HOUR) })), size);
    const pick = current()?.id;
    boats = sea.map((b) => ({ ...b, stripes: sails.get(b.id), lit: b.id === pick }));
    return sails;
  }

  const status = (p) => (p.state === 'waiting' ? 'Waiting for you' : p.state === 'working' ? 'Claude is working' : '');
  const about = (p) => [`Worked on ${ago(p.last)}`, p.changes > 0 && `${p.changes} ${p.changes === 1 ? 'file' : 'files'} not committed`].filter(Boolean).join(', ');

  function pick(id) { picked = id; act.changed(); }
  const openIn = (p) => (mode === 'sample'
    ? { label: 'Open in Claude', run: () => act.toast('This project is made up. On your own day, this opens it in Claude.') }
    : { label: 'Open in Claude', href: p.open });

  function openBoat(p, anchor) {
    pick(p.id);
    act.open(anchor, p.name, status(p) || about(p), [p.question && `Claude asked: ${p.question}`, act.notes()[p.id]?.next && `Next: ${act.notes()[p.id].next}`], [
      openIn(p),
      { label: 'Details', run: () => { $('project').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('project').focus({ preventScroll: true }); } },
    ]);
  }

  function hide(p) {
    const before = act.notes()[p.id];
    act.note(p.id, { hidden: true, shown: false });
    act.toast(`Hid “${p.name}”`, () => act.note(p.id, { hidden: false, shown: Boolean(before?.shown) }));
  }

  function draw(size) {
    const sails = place(size);
    const list = shown();
    const chosen = current();
    const others = all().filter((p) => !isShown(p));
    const waiting = list.filter((p) => p.state === 'waiting').length;

    $('fleet-headline').textContent = state === 'loading' && mode === 'mine' ? 'Looking for your projects.' : state === 'away' && mode === 'mine' ? 'Your projects are on your computer.' : fleetHeadline(list);
    $('fleet-summary').textContent = mode === 'mine' && state === 'away' ? 'Open Araw on the computer where you use Claude and they set sail here.'
      : list.length ? 'The closer the boat, the more recently you worked on it. A red flag means Claude is waiting for you.' : '';

    fill($('boats'), [mode, boats.map((b) => [b.id, b.x, b.down, b.w, b.state, b.lit, b.labelled]), list.map((p) => p.name)], () => boats.map((b) => {
      const p = list.find((x) => x.id === b.id);
      return h('li', { style: `left:${b.x.toFixed(1)}px;top:${b.down.toFixed(1)}px;z-index:${1000 - Math.round(b.down)}` },
        h('button', {
          type: 'button', class: `boat${b.lit ? ' picked' : ''}${b.labelled ? '' : ' unlabelled'}`, 'data-key': `boat-${b.id}`,
          style: `--left:${(b.seen[0] - b.x).toFixed(0)}px;--w:${(b.seen[1] - b.seen[0]).toFixed(0)}px;--h:${Math.max(44, b.h).toFixed(0)}px;--below:${(b.unit * 3).toFixed(0)}px`,
          onclick: (e) => openBoat(p, e.currentTarget),
        }, boatIcon(b.stripes), h('span', { class: 'boat-label' }, h('b', {}, p.name), ' ', p.state === 'waiting' && h('span', {}, 'Waiting for you')),
        h('span', { class: 'sr' }, ` ${[p.state === 'working' && status(p), about(p)].filter(Boolean).join('. ')}`)));
    }));

    const minute = Math.floor(Date.now() / 60000);
    fill($('project-rows'), [mode, state, chosen?.id, small.matches, list.map((p) => [p.id, p.name, p.state, ago(p.last)])], () => (list.length ? list.map((p) => h('li', {},
      h('button', { type: 'button', class: 'project-row', 'data-key': `project-${p.id}`, 'aria-pressed': String(p.id === chosen.id), onclick: () => { pick(p.id); if (small.matches) $('project').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
        boatIcon(sails.get(p.id)), h('strong', {}, p.name), h('span', { class: p.state === 'waiting' ? 'flagged' : 'meta' }, status(p) || ago(p.last))))) : [h('li', { class: 'empty' }, mode === 'mine' && state === 'away'
      ? 'This only works when Araw runs on your own computer, because a website can’t see your Claude projects.'
      : state === 'loading' && mode === 'mine' ? 'Reading your Claude projects…' : 'Projects you pin in Claude, or worked on in the last two weeks, show up here.')]));

    $('project-more').hidden = !others.length;
    $('project-more').firstElementChild.textContent = `${others.length} not shown`;
    fill($('project-others'), others.map((p) => [p.id, p.name]), () => others.map((p) => h('li', {}, h('span', {}, p.name),
      h('button', { type: 'button', class: 'text', 'data-key': `show-${p.id}`, 'aria-label': `Show ${p.name}`, onclick: () => { picked = p.id; act.note(p.id, { hidden: false, shown: true }); } }, 'Show'))));

    drawDetail(chosen, sails, minute);
    return waiting;
  }

  function drawDetail(p, sails) {
    const box = $('project');
    box.hidden = !p;
    if (!p) return;
    const next = act.notes()[p.id]?.next ?? '';
    // Someone may be typing in here while the list refreshes.
    if (box.contains(document.activeElement) && document.activeElement.matches('input') && box.dataset.id === p.id) return;
    box.dataset.id = p.id;
    const link = openIn(p);
    const go = (look) => (link.href ? h('a', { class: look, href: link.href, 'data-key': 'open-project' }, link.label) : h('button', { type: 'button', class: look, 'data-key': 'open-project', onclick: link.run }, link.label));
    fill(box, [mode, state, p.id, p.name, p.state, about(p), p.question, p.recap, next], () => [
      h('div', { class: 'project-head' }, boatIcon(sails.get(p.id)), h('div', {}, h('h3', {}, p.name), h('p', { class: 'meta' }, [status(p), about(p)].filter(Boolean).join('. ')))),
      p.question && h('div', { class: `asking${p.state === 'waiting' ? ' flagged-box' : ''}` }, h('p', { class: 'meta' }, 'Claude asked'), h('p', {}, h('strong', {}, p.question))),
      p.recap && h('div', { class: 'stands' }, h('p', { class: 'meta' }, 'Where it stands'), h('p', {}, p.recap)),
      h('form', { class: 'field', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); keep(p, e.currentTarget.elements.next.value); } },
        h('label', { for: 'project-next' }, 'Your next step'),
        h('div', { class: 'add-row' },
          h('input', { id: 'project-next', name: 'next', type: 'text', maxlength: 160, value: typing?.id === p.id ? typing.text : next, placeholder: 'One thing to do next', 'data-key': 'project-next', oninput: (e) => { typing = { id: p.id, text: e.target.value }; } }),
          h('button', { type: 'submit', class: 'outline', 'data-key': 'keep-next' }, 'Save'))),
      h('div', { class: 'project-actions' }, go('solid'),
        h('button', { type: 'button', class: 'outline', 'data-key': 'plan-project', onclick: () => act.plan({ name: p.name, next: $('project-next').value.trim() }) }, 'Find time for it'),
        h('button', { type: 'button', class: 'text quiet', 'data-key': 'hide-project', onclick: () => hide(p) }, 'Hide')),
      mode === 'mine' && state === 'old' && h('p', { class: 'meta' }, "This is the last list Araw read. It can't reach your Claude projects right now."),
    ]);
  }
  function keep(p, text) {
    document.activeElement?.blur();
    typing = null;
    act.note(p.id, { next: text.trim() });
    act.toast(text.trim() ? 'Saved your next step' : 'Cleared the next step');
  }

  return {
    draw, refresh,
    get boats() { return boats; },
    get waiting() { return shown().filter((p) => p.state === 'waiting').length; },
    show(next, samples) {
      mode = next;
      picked = null;
      if (mode === 'mine' && state === 'loading') asked = 0;
      const now = Date.now();
      sample = samples.map(({ hoursAgo, ...p }) => ({ ...p, last: now - hoursAgo * HOUR }));
    },
  };
}
