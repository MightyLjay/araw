// The short message at the bottom of the page, often with an Undo.
import { $, h } from './dom.js';

const STAYS = 6000;
let timer;
let undo = null;
let from = null; // what had the keyboard before it went to the message

/** Someone is on the message, with the mouse or the keyboard, so it can't go away yet. */
const inUse = (box) => box.contains(document.activeElement) || (matchMedia('(hover: hover)').matches && box.matches(':hover'));
function wait() {
  clearTimeout(timer);
  timer = setTimeout(() => (inUse($('toast')) ? wait() : hideToast()), STAYS);
}

export function toast(message, takeBack) {
  undo = takeBack ?? null;
  from = null;
  $('toast').replaceChildren(h('span', {}, message), undo ? h('button', { type: 'button', title: 'Ctrl+Z', 'aria-keyshortcuts': 'Control+Z', onclick: goBack }, 'Undo') : '');
  $('toast').classList.add('show');
  wait();
}

export function hideToast() {
  clearTimeout(timer);
  undo = null;
  $('toast').classList.remove('show');
}

/** Undoes it, and gives the keyboard back to where it was. */
function goBack() {
  const [run, last] = [undo, from];
  hideToast();
  run?.();
  if (!last) return;
  const again = last.isConnected ? last : document.querySelector(`[data-key="${CSS.escape(last.dataset.key ?? '')}"]`);
  (again ?? document.querySelector('main button')).focus({ preventScroll: true });
}

/** Undo is far down the page, so Ctrl+Z does the same while the message is there. In a text field it undoes your typing. */
export function listen() {
  // The keyboard stays where it is. On a phone the message is at the top while you type, and it would move away under your finger.
  $('toast').addEventListener('mousedown', (e) => e.preventDefault());
  $('toast').addEventListener('focusin', (e) => { if (e.relatedTarget && !$('toast').contains(e.relatedTarget)) from = e.relatedTarget; });
  addEventListener('keydown', (e) => {
    if (!undo || e.key?.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    if (e.target.closest?.('input:not([type="checkbox"], [type="radio"]), textarea, dialog')) return;
    e.preventDefault();
    from = document.activeElement === document.body ? null : document.activeElement;
    goBack();
  });
}
