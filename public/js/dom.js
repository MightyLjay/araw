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

/** Redraws a container only when its contents changed, and keeps keyboard focus in place. */
export function fill(el, signature, build) {
  const key = JSON.stringify(signature);
  if (el.dataset.signature === key) return false;
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  el.dataset.signature = key;
  el.replaceChildren(...build().filter(Boolean));
  if (focused) el.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  return true;
}

/** Google keeps event notes as HTML. This reads the words out of them; nothing in it can run. */
export const plainNote = (note) => (/<[a-z/]/i.test(note ?? '')
  ? new DOMParser().parseFromString(note.replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n'), 'text/html').body.textContent.trim()
  : note ?? '');
