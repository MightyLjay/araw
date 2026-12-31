// The search window: type to find anything on the page, or to do something. Opens with Ctrl+K.
import { $, closeBeside, h } from './dom.js';
import { find } from './find.js';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * act: opening() when the window is about to open, things() for all there is to find, first() for what to show before anything is typed,
 * typed(query) for { before, days, after } made from the words themselves (`sure` when they can hardly mean a search), and note(query) for what can't be searched right now.
 * more() resolves when there is more to search than at first, if there will be. Each thing is { title, detail, icon, words, run },
 * and a detail can be [before, the word that was found, after].
 */
export function createFinder(act) {
  const [box, input, list] = [$('finder'), $('find-text'), $('found')];
  let things = [];
  let results = [];
  let at = 0;
  let telling = 0;

  /** A coloured block for an event, a circle for a to-do, and the section's own icon for the rest. */
  const icon = (name) => (/^(task|event|add|day|did)/.test(name) ? h('i', { class: `sign sign-${name}` }) : document.querySelector(`#sections a:is([href="#${name}"], [href="${name}"]) svg`).cloneNode(true));

  function mark(next, scroll = true) {
    at = next;
    [...list.children].forEach((row, i) => row.setAttribute('aria-selected', String(i === at)));
    const row = list.children[at];
    if (row) input.setAttribute('aria-activedescendant', row.id); else input.removeAttribute('aria-activedescendant');
    if (scroll) row?.scrollIntoView({ block: 'nearest' });
  }

  function draw() {
    const query = input.value.trim();
    const { before = [], days = [], after = [], sure } = query ? act.typed(query) : {};
    const matches = query ? find(query, things) : act.first();
    results = [...before, ...matches, ...days, ...after];
    list.replaceChildren(...results.map((r, i) => h('li', { id: `found-${i}`, role: 'option', onclick: () => choose(i), onpointermove: () => { if (at !== i) mark(i, false); } },
      icon(r.icon), h('span', {}, h('strong', {}, r.title), r.detail && h('span', { class: 'meta' }, Array.isArray(r.detail) ? [r.detail[0], r.detail[1] && h('mark', {}, r.detail[1]), r.detail[2]] : r.detail)))));
    list.hidden = !results.length;
    input.setAttribute('aria-expanded', String(!!results.length));
    const none = query && !before.length && !matches.length && !days.length && !sure ? `Nothing was found for “${query}”.` : '';
    $('find-none').textContent = none;
    $('find-note').textContent = act.note(query) ?? '';
    clearTimeout(telling);
    telling = setTimeout(() => { $('find-count').textContent = none || (query ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : ''); }, 600);
    mark(0);
    list.scrollTop = 0;
  }

  function choose(i) {
    const result = results[i];
    if (!result) return;
    box.close(); // gives the keyboard back first, so what opens can take it
    result.run();
  }

  function open() {
    if (box.open || document.querySelector('dialog[open], .focusing')) return;
    act.opening();
    things = act.things();
    input.value = '';
    draw();
    box.showModal();
    act.more()?.then(() => { if (!box.open) return; things = act.things(); if (input.value.trim()) draw(); });
  }

  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && results.length) { e.preventDefault(); mark((at + step + results.length) % results.length); }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); choose(at); }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // the keyboard stays in the box
  closeBeside(box);
  box.addEventListener('close', () => { clearTimeout(telling); $('find-count').textContent = ''; });
  $('close-find').addEventListener('click', () => box.close());
  $('open-find').addEventListener('click', open);
  $('open-find').lastElementChild.textContent = MAC ? '⌘ K' : 'Ctrl K';
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    e.preventDefault();
    if (box.open) box.close(); else open();
  });
}
