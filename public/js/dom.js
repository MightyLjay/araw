export const $ = (id) => document.getElementById(id);

/** Makes an element. Text is always set as text, so nothing typed can become markup. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') el.style.cssText = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

export const refocus = (key) => document.querySelector(`[data-key="${CSS.escape(key ?? '')}"]`)?.focus({ preventScroll: true });

/** Where keyboard focus can go when what had it is redrawn: the same thing, or else the row after it, or before it. */
function places(el, held) {
  const row = held.closest('[data-row], li') ?? held;
  const all = [...el.querySelectorAll('[data-key]')];
  const at = all.indexOf(held);
  const outside = (x) => !row.contains(x);
  return [held, ...all.slice(at + 1).filter(outside), ...all.slice(0, at).filter(outside).reverse()].map((x) => x.dataset.key);
}

/** What is folded away can't take the keyboard, and a text field only gets it back if it had it: on a phone it opens the keys. */
export const canTake = (x, held) => (x.matches('summary') || !x.closest('details:not([open])')) && (!x.matches('[type="text"]') || x.dataset.key === held.dataset.key);

/** Redraws a container only when its contents changed, and keeps keyboard focus in place. */
export function fill(el, signature, build) {
  const key = JSON.stringify(signature);
  if (el.dataset.signature === key) return false;
  const held = el.contains(document.activeElement) && document.activeElement.dataset.key ? document.activeElement : null;
  const keys = held ? places(el, held) : [];
  const caret = held?.matches('[type="text"]') ? [held.selectionStart, held.selectionEnd] : null;
  el.dataset.signature = key;
  el.replaceChildren(...build().filter(Boolean));
  if (held) {
    const free = [...el.querySelectorAll('[data-key], button, a, input')].filter((x) => canTake(x, held));
    const found = new Map(free.filter((x) => x.dataset.key).map((x) => [x.dataset.key, x]));
    const next = found.get(keys.find((k) => found.has(k))) ?? free[0];
    next?.focus({ preventScroll: true });
    if (caret && next?.dataset.key === keys[0]) next.setSelectionRange(...caret);
  }
  return true;
}

/** Closes a window when you press beside it. Letting go there after selecting some text doesn't count. */
export function closeBeside(dialog, may = () => true) {
  const beside = (e) => { const b = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  let pressed = false;
  dialog.addEventListener('pointerdown', (e) => { pressed = beside(e); });
  dialog.addEventListener('click', (e) => { if (pressed && beside(e) && may()) dialog.close(); });
}

/** Google keeps event notes as HTML. This reads the words out of them; nothing in it can run. */
export const plainNote = (note) => (/<[a-z/]/i.test(note ?? '')
  ? new DOMParser().parseFromString(note.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n'), 'text/html').body.textContent.trim()
  : note ?? '');
