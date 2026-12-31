// The Projects section: every project is a boat. Ones you worked on lately float close, quiet ones
// drift towards the horizon, the sail goes up as steps get done, and a raised flag means the
// project is waiting for you. They come from GitHub, or from this computer when Araw runs on it.
import { arrange, boatIcon, chooseSails } from './boats.js';
import { $, fill, h } from './dom.js';
import { howFar, stepKey, understood } from './progress.js';

const KEPT = 'araw.projects.v1';
const HOUR = 36e5;
const FIRST = 5; // open steps shown before you ask for the rest

export function ago(last, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - last) / 60000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : `${Math.round(days / 7)} weeks ago`;
}

/**
 * What you saved about a project moves along when the project gets a new name for itself, which
 * happens when it turns out to be on GitHub too. Also turns the single next step of older versions
 * into a normal one. Returns the changes to make: { key: value, or null when it goes away }
 */
export function carried(notes, projects) {
  const changes = {};
  for (const { id, was = [] } of projects) {
    for (const [key, value] of Object.entries(notes)) {
      const old = was.find((w) => key === w || key.startsWith(`${w}/`));
      if (!old) continue;
      const now = id + key.slice(old.length);
      changes[key] = null;
      changes[now] ??= notes[now] ?? value;
    }
    const about = changes[id] ?? notes[id];
    if (about?.next) {
      const { next, ...rest } = about;
      changes[id] = rest;
      changes[`${id}/next`] = { text: next, done: false, made: 0 };
    }
  }
  return changes;
}

/**
 * One list from two places. A project that is on this computer and on GitHub is one boat: this
 * computer knows what Claude is doing, GitHub knows the rest, and the steps come from the newer file.
 */
export function joined(here, repos) {
  const known = new Map(repos.filter((r) => r.repo).map((r) => [r.repo.toLowerCase(), r]));
  const onGitHub = (p) => known.get(p.repo?.toLowerCase());
  const both = [...known.values()].map((r) => {
    const copies = here.filter((p) => onGitHub(p) === r); // newest first
    if (!copies.length) return r;
    const p = copies.find((c) => c.claude === 'waiting') ?? copies.find((c) => c.claude === 'working') ?? copies[0];
    const pushed = r.pushed ?? r.last; // kept apart, as an old list may be joined again
    const { steps, questions, file } = copies.find((c) => c.file && !(r.file && pushed > c.written)) ?? r;
    return {
      ...r, ...p, id: r.id, name: r.name, was: copies.map((c) => c.id), last: Math.max(r.last, ...copies.map((c) => c.last)),
      shown: r.shown || copies.some((c) => c.shown), recap: p.recap || r.recap, steps, questions, file, pushed,
      state: p.claude ?? (questions.length && !r.archived ? 'waiting' : 'quiet'),
    };
  });
  return [...here.filter((p) => !onGitHub(p)), ...both].sort((a, b) => b.last - a.last);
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
 * act: open(anchor, title, when, lines, actions), plan(project), booked() for the times steps have on
 * the calendar as { key: "Thu 2:00 pm" }, notes() for what you saved about
 * your projects, note(id, fields), forget(id), replace(changes) as carried() returns them, toast(message, undo), changed(), signIn(), and
 * where(): "here" on your own computer, "in" or "out" with Araw's server, or "unknown" when offline
 */
export function createProjects(act) {
  const small = matchMedia('(max-width: 860px)');
  let mode = 'sample';
  let sample = [];
  let mine = []; // the real ones
  let state = 'loading'; // loading, ready, old, away, out, unset, failed
  let trouble = '';
  let from = ''; // here or in, as where() said
  let picked = null;
  let typing = null; // a step that isn't added yet, so a redraw doesn't lose it: { id, text }
  let whole = null; // the project whose open steps are all shown
  let boats = [];
  let asked = 0;
  let turn = 0;

  const all = () => (mode === 'mine' ? mine : sample);
  const isShown = (p) => { const n = act.notes()[p.id]; return n?.hidden ? false : p.shown !== false || Boolean(n?.shown); };
  const shown = () => all().filter(isShown);
  const current = () => shown().find((p) => p.id === picked) ?? shown().find((p) => p.state === 'waiting') ?? shown()[0];

  /** The steps you added in Araw, oldest first. Each is saved by itself, so two devices can both add one. */
  function own(p) {
    const notes = act.notes();
    const list = Object.entries(notes).filter(([key, step]) => key.startsWith(`${p.id}/`) && step?.text).map(([key, step]) => ({ ...step, key }));
    return list.sort((a, b) => a.made - b.made || (a.key < b.key ? -1 : 1));
  }
  const far = (p) => howFar(p.steps ?? [], own(p));

  function kept() { try { return JSON.parse(localStorage.getItem(KEPT)).filter((p) => p?.id && p.name); } catch { return []; } } // nothing kept, or nothing usable

  /** Private projects don't stay behind in a browser that is signed out. */
  function leave() {
    turn++;
    if (mine.length) act.close();
    mine = [];
    picked = typing = null;
    state = 'out';
    try { localStorage.removeItem(KEPT); } catch { /* nothing was kept */ }
    act.changed();
  }
  // Signing out in another tab puts the list away in this one too.
  globalThis.addEventListener?.('storage', (e) => { if (from === 'in' && (e.key === KEPT || e.key === null) && !e.newValue) leave(); });

  /** Asks for the list again, unless it is newer than `wait`. */
  async function refresh(wait = from === 'here' ? 20000 : 180000) {
    if (mode !== 'mine' || Date.now() - asked < wait) return;
    asked = Date.now();
    trouble = '';
    const mineToo = ++turn; // an answer that comes in after you signed out or asked again is dropped
    const late = () => mineToo !== turn || mode !== 'mine';
    if (!mine.length) { mine = kept(); if (mine.length) act.changed(); } // the last list, until the new one is here
    try {
      const place = await act.where();
      if (late()) return;
      from = place;
      if (place === 'out') return leave();
      const answer = await fetch(place === 'here' ? 'local/projects.json' : 'api/projects', { cache: 'no-store', signal: AbortSignal.timeout(30000) });
      const body = await answer.json().catch(() => null);
      if (late()) return;
      if (answer.status === 401) return leave();
      if (!answer.ok || !body?.projects) throw new Error(place === 'here' ? '' : body?.error ?? '');
      // On your own computer the two lists come apart. When GitHub can't be read, what it said before still counts.
      mine = place === 'here' ? joined(body.projects, body.repos?.map(understood) ?? (body.problem ? mine.filter((p) => p.id.startsWith('gh-')) : [])) : body.projects.map(understood);
      trouble = body.problem ?? '';
      const moves = carried(act.notes(), mine);
      if (Object.keys(moves).length) act.replace(moves);
      state = body.connected === false ? 'unset' : 'ready';
      try { localStorage.setItem(KEPT, JSON.stringify(mine)); } catch { /* the list still works, it just isn't kept */ }
    } catch (error) {
      if (late()) return;
      trouble = error.name === 'Error' ? error.message : '';
      state = mine.length ? 'old' : from === 'here' ? 'away' : 'failed';
    }
    act.changed();
  }

  function place(size) {
    const list = shown();
    const sails = chooseSails(all().map((p) => p.id));
    const now = Date.now();
    const sea = arrange(list.map((p) => ({ id: p.id, name: p.name, state: p.state, share: far(p).share, days: (now - p.last) / (24 * HOUR) })), size);
    const pick = current()?.id;
    boats = sea.map((b) => ({ ...b, stripes: sails.get(b.id), lit: b.id === pick }));
    return sails;
  }

  const status = (p) => (p.state === 'waiting' ? 'Waiting for you' : p.state === 'working' ? 'Claude is working' : '');
  const about = (p) => [`Worked on ${ago(p.last)}`, p.changes > 0 && `${p.changes} ${p.changes === 1 ? 'file' : 'files'} not committed`].filter(Boolean).join(', ');

  const count = ({ done, total }) => `${done.length} of ${total} ${total === 1 ? 'step' : 'steps'} done`;
  const asks = (p) => (p.question && (p.claude === 'waiting' || !p.questions?.length) ? [p.question] : p.questions ?? []);
  const asker = (p) => (asks(p)[0] === p.question ? 'Claude asked' : 'Question for you');

  function pick(id) { if (id !== picked) whole = null; picked = id; act.changed(); }
  function ways(p) {
    if (mode === 'sample') return [{ label: 'Open on GitHub', run: () => act.toast('This project is made up. On your own day, this opens it on GitHub.') }];
    return [p.open && { label: 'Open in Claude', href: p.open }, p.url && { label: 'Open on GitHub', href: p.url }, p.site && { label: 'Visit the site', href: p.site }].filter(Boolean);
  }

  function openBoat(p, anchor) {
    pick(p.id);
    const f = far(p);
    act.open(anchor, p.name, status(p) || about(p), [asks(p)[0] && `${asker(p)}: ${asks(p)[0]}`, f.total > 0 && count(f), f.open[0] && `Next: ${f.open[0].text}`], [
      ...ways(p).slice(0, 1),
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

    const none = mode === 'mine' && !all().length && {
      loading: ['Looking for your projects.', '', 'Reading your projects…'],
      out: ['Your projects are on GitHub.', 'Sign in and they set sail here, on any device.', 'Only you can see them.'],
      unset: ['No way to GitHub yet.', 'Araw needs a key that lets it look at your projects. It can never change them.', 'Run “node scripts/secrets.js github” on your computer to add the key.'],
      failed: ["Your projects didn't load.", trouble || "You're offline, or Araw's server can't be reached.", 'Araw tries again by itself in a few minutes.'],
      away: ['Your projects are on your computer.', 'Open Araw on the computer where you use Claude and they set sail here.', 'This copy of Araw has no server, so it can’t reach your projects from here.'],
    }[state];
    $('fleet-headline').textContent = none ? none[0] : fleetHeadline(list);
    $('fleet-summary').textContent = none ? none[1] : list.length ? 'The closer the boat, the more recently you worked on it. The higher its sail, the more of its steps are done. A red flag means it is waiting for you.' : '';

    fill($('boats'), [mode, boats.map((b) => [b.id, b.x, b.down, b.w, b.state, b.lit, b.labelled]), list.map((p) => [p.name, p.last, far(p).share])], () => boats.map((b) => {
      const p = list.find((x) => x.id === b.id);
      return h('li', { style: `left:${b.x.toFixed(1)}px;top:${b.down.toFixed(1)}px;z-index:${1000 - Math.round(b.down)}` },
        h('button', {
          type: 'button', class: `boat${b.lit ? ' picked' : ''}${b.labelled ? '' : ' unlabelled'}`, 'data-key': `boat-${b.id}`,
          style: `--left:${(b.seen[0] - b.x).toFixed(0)}px;--w:${(b.seen[1] - b.seen[0]).toFixed(0)}px;--h:${Math.max(44, b.h).toFixed(0)}px;--below:${(b.unit * 3).toFixed(0)}px`,
          onclick: (e) => openBoat(p, e.currentTarget),
        }, boatIcon(b.stripes, b.share), h('span', { class: 'boat-label' }, h('b', {}, p.name), ' ', p.state === 'waiting' && h('span', {}, 'Waiting for you'), b.share != null && h('i', { class: 'mini', style: `--done:${(b.share * 100).toFixed(1)}%` })),
        h('span', { class: 'sr' }, ` ${[p.state === 'working' && status(p), b.share != null && count(far(p)), about(p)].filter(Boolean).join('. ')}`)));
    }));

    fill($('project-rows'), [mode, state, trouble, chosen?.id, small.matches, list.map((p) => [p.id, p.name, p.state, ago(p.last), far(p).done.length, far(p).total])], () => (list.length ? list.map((p) => {
      const f = far(p);
      return h('li', {}, h('button', { type: 'button', class: 'project-row', 'data-key': `project-${p.id}`, 'aria-pressed': String(p.id === chosen.id), onclick: () => { pick(p.id); if (small.matches) $('project').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
        boatIcon(sails.get(p.id), f.share),
        h('span', {}, h('strong', {}, p.name), f.total > 0 && h('span', { class: 'meta row-steps' }, h('i', { class: 'mini', style: `--done:${(f.share * 100).toFixed(1)}%` }), `${f.done.length} of ${f.total}`, h('span', { class: 'sr' }, ' steps done'))),
        h('span', { class: p.state === 'waiting' ? 'flagged' : 'meta' }, status(p) || ago(p.last))));
    }) : [h('li', { class: 'empty' }, none?.[2] ?? 'Projects you push to GitHub show up here.', state === 'out' && mode === 'mine' && h('button', { type: 'button', class: 'solid', 'data-key': 'projects-in', onclick: act.signIn }, 'Sign in'))]));

    $('project-more').hidden = !others.length;
    $('project-more').firstElementChild.textContent = `${others.length} not shown`;
    fill($('project-others'), others.map((p) => [p.id, p.name]), () => others.map((p) => h('li', {}, h('span', {}, p.name),
      h('button', { type: 'button', class: 'text', 'data-key': `show-${p.id}`, 'aria-label': `Show ${p.name}`, onclick: () => { picked = p.id; act.note(p.id, { hidden: false, shown: true }); } }, 'Show'))));

    drawDetail(chosen, sails);
    return waiting;
  }

  const isOwn = (step) => Boolean(step.key);
  /** One step. Yours can be ticked here. The ones from the project's own file are ticked in that file. */
  function stepRow(p, step, open, times = {}) {
    const at = times[stepKey(p.id, step)];
    const words = h('span', {}, h('span', { class: 'task-title' }, step.text), step.part && open && far(p).open.some((s) => s.part !== step.part) && h('span', { class: 'meta' }, step.part));
    const time = open && (at ? h('span', { class: 'at' }, h('span', { class: 'sr' }, 'On your calendar: '), at)
      : h('button', { type: 'button', class: 'text', 'data-key': `plan-${stepKey(p.id, step)}`, 'aria-label': `Schedule ${step.text}`, onclick: () => act.plan({ name: p.name, next: step.text, task: stepKey(p.id, step) }) }, 'Schedule'));
    if (!isOwn(step)) return h('li', { class: `task step${step.done ? ' done' : ''}` }, h('div', { class: 'fixed' }, h('span', { class: 'mark', 'aria-hidden': 'true' }), words), time);
    return h('li', { class: `task step${step.done ? ' done' : ''}` },
      h('label', {}, h('input', { type: 'checkbox', checked: step.done, 'data-key': step.key, onchange: (e) => act.note(step.key, { done: e.currentTarget.checked }) }), words),
      h('div', { class: 'task-actions' }, time, h('button', { type: 'button', class: 'text quiet', 'data-key': `drop-${step.key}`, 'aria-label': `Remove ${step.text}`, onclick: () => remove(step) }, 'Remove')));
  }
  function remove({ key, text, done, made }) {
    act.forget(key);
    act.toast(`Removed “${text}”`, () => act.note(key, { text, done, made }));
  }
  async function add(p, text) {
    typing = null;
    if (!text) return $('project-step').focus();
    $('project-step').value = '';
    const key = `${p.id}/${crypto.randomUUID()}`;
    if (await act.note(key, { text, done: false, made: Date.now() }) || $('project-step')?.value) return;
    act.forget(key); // it couldn't be saved, so the words go back in the box
    typing = { id: p.id, text };
    if ($('project-step')) $('project-step').value = text;
    act.toast("This browser has no room left, so that isn't saved. Your words are still in the box.");
  }

  /** Shows the other steps, and the keyboard goes on at the first of them. */
  function showAll(p, before) {
    whole = p.id;
    act.changed();
    $('project').querySelector(`.steps > li:nth-child(n + ${before + 1}) [data-key]`)?.focus({ preventScroll: true });
  }

  function tracker(p, f, stripes, times, opened) {
    const shownSteps = whole === p.id ? f.open : f.open.filter((s, i) => i < FIRST || isOwn(s));
    const more = f.open.length - shownSteps.length;
    const colours = stripes.map((c, i) => `${c} ${(i / 6) * 100}% ${((i + 1) / 6) * 100}%`).join(',');
    const pile = (name, list, words) => list.length > 0 && h('details', { class: 'pile', 'data-pile': name, open: opened.includes(name) }, h('summary', { 'data-key': `pile-${name}` }, words), h('ul', {}, list.map((s) => stepRow(p, s, false))));
    return h('section', { class: 'tracker', 'aria-labelledby': 'tracker-title' },
      h('h4', { id: 'tracker-title' }, !f.total ? 'Steps' : f.open.length ? count(f) : `All ${f.total} ${f.total === 1 ? 'step' : 'steps'} done`),
      // The bar is this boat's own sail, unrolled as far as the project has come.
      f.total > 0 && h('div', { class: 'voyage', role: 'progressbar', 'aria-labelledby': 'tracker-title', 'aria-valuemin': 0, 'aria-valuemax': f.total, 'aria-valuenow': f.done.length }, h('i', { style: `width:${f.share * 100}%;background-image:linear-gradient(90deg,${colours});background-size:${f.share ? 100 / f.share : 100}% 100%` })),
      shownSteps.length > 0 && h('ul', { class: 'steps' }, shownSteps.map((s) => stepRow(p, s, true, times))),
      more > 0 && h('button', { type: 'button', class: 'text', 'data-key': 'more-steps', onclick: () => showAll(p, shownSteps.length) }, `Show ${more} more`),
      h('form', { class: 'field', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); add(p, e.currentTarget.elements.step.value.trim()); } },
        h('label', { for: 'project-step' }, f.total ? 'Add a step of your own' : 'Break it into steps and the sail goes up as you finish them'),
        h('div', { class: 'add-row' },
          h('input', { id: 'project-step', name: 'step', type: 'text', maxlength: 160, value: typing?.id === p.id ? typing.text : '', placeholder: 'One thing to do next', 'data-key': 'project-step', oninput: (e) => { typing = { id: p.id, text: e.target.value }; } }),
          h('button', { type: 'submit', class: 'outline', 'data-key': 'add-step' }, 'Add'))),
      pile('done', f.done, `${f.done.length} done`), pile('later', f.later, `${f.later.length} for later`),
      (p.steps ?? []).length > 0 && mode === 'mine' && h('p', { class: 'meta' }, `The steps without a box to tick come from ${p.file ?? 'PROGRESS.md'}${from === 'in' ? ' on GitHub. Tick them there and push' : ' in the project. Tick them there'}, and they change here.`));
  }

  function drawDetail(p, sails) {
    const box = $('project');
    box.hidden = !p;
    if (!p) { // nothing of the last project stays behind on the page
      box.replaceChildren();
      delete box.dataset.signature;
      delete box.dataset.id;
      return;
    }
    const f = far(p);
    const booked = act.booked();
    const times = Object.fromEntries(f.open.map((s) => stepKey(p.id, s)).filter((key) => booked[key]).map((key) => [key, booked[key]]));
    // Someone may be typing in here while the list refreshes.
    if (box.contains(document.activeElement) && document.activeElement.matches('[type="text"]') && document.activeElement.value && box.dataset.id === p.id) return;
    const opened = box.dataset.id === p.id ? [...box.querySelectorAll('[data-pile][open]')].map((d) => d.dataset.pile) : [];
    box.dataset.id = p.id;
    const go = ({ label, href, run }, i) => {
      const look = { class: i ? 'outline' : 'solid', 'data-key': `open-project-${i}` };
      if (!href) return h('button', { type: 'button', ...look, onclick: run }, label);
      return h('a', { ...look, href, ...(/^http/.test(href) && { target: '_blank', rel: 'noopener' }) }, label);
    };
    fill(box, [mode, state, trouble, p.id, p.name, p.state, about(p), asks(p), p.recap, p.change, p.open, p.url, p.site, f, times, whole === p.id], () => [
      h('div', { class: 'project-head' }, boatIcon(sails.get(p.id), f.share), h('div', {}, h('h3', {}, p.name), h('p', { class: 'meta' }, [status(p), about(p)].filter(Boolean).join('. ')))),
      asks(p).length > 0 && h('div', { class: `asking${p.state === 'waiting' ? ' flagged-box' : ''}` }, h('p', { class: 'meta' }, asks(p).length > 1 ? `${asks(p).length} questions for you` : asker(p)),
        asks(p).length > 1 ? h('ul', {}, asks(p).map((q) => h('li', {}, q))) : h('p', {}, h('strong', {}, asks(p)[0]))),
      tracker(p, f, sails.get(p.id), times, opened),
      (p.recap || p.change?.text) && h('div', { class: 'stands' }, h('p', { class: 'meta' }, 'Where it stands'), p.recap && h('p', {}, p.recap),
        p.change?.text && h('p', p.recap ? { class: 'meta' } : {}, `Latest change${p.change.branch ? ` on ${p.change.branch}` : ''}: ${p.change.text}`)),
      h('div', { class: 'project-actions' }, ways(p).map(go),
        !f.open.length && h('button', { type: 'button', class: ways(p).length ? 'text' : 'outline', 'data-key': 'plan-project', onclick: () => act.plan({ name: p.name, next: '' }) }, 'Find time for it'),
        h('button', { type: 'button', class: 'text quiet', 'data-key': 'hide-project', onclick: () => hide(p) }, 'Hide')),
      mode === 'mine' && state === 'old' && h('p', { class: 'meta' }, `This is the last list Araw read. ${trouble || "It can't reach your projects right now."}`),
      mode === 'mine' && state === 'ready' && trouble && h('p', { class: 'meta' }, trouble),
    ]);
  }

  return {
    draw, refresh, leave,
    get boats() { return boats; },
    get all() { return shown(); },
    pick,
    get waiting() { return shown().filter((p) => p.state === 'waiting').length; },
    show(next, samples) {
      mode = next;
      picked = null;
      whole = null;
      if (mode === 'mine' && state === 'loading') asked = 0;
      const now = Date.now();
      sample = samples.map(({ hoursAgo, ...p }) => ({ ...p, last: now - hoursAgo * HOUR }));
    },
  };
}
