// What you see of the lock on your journal (safe.js): the form that opens it, and its part of the settings.
import { h } from './dom.js';
import { SHORTEST } from './safe.js';

const many = (n, one) => `${n.toLocaleString('en')} ${n === 1 ? one : `${one}s`}`;
const FAILED = "That didn't work. Try again.";
const button = (kind, text, onclick) => h('button', { type: onclick ? 'button' : 'submit', class: kind, onclick }, text);

/** A box for a passphrase, with a button to see what you type. */
function secret(id, label, fresh) {
  const input = h('input', { id, type: 'password', autocomplete: fresh ? 'new-password' : 'current-password', autocapitalize: 'off', spellcheck: 'false', maxlength: 200 });
  const show = (on) => { input.type = on ? 'text' : 'password'; eye.textContent = on ? 'Hide' : 'Show'; };
  const eye = button('text quiet', 'Show', () => { show(input.type === 'password'); input.focus(); });
  return { input, el: h('div', { class: 'secret' }, h('label', { for: id }, label), h('div', { class: 'add-row' }, input, eye)), clear() { input.value = ''; show(false); } };
}
/** So a password manager knows what this passphrase is for. */
const forManagers = () => h('input', { type: 'text', autocomplete: 'username', value: 'Araw journal', hidden: true });
const letters = (passphrase) => passphrase.trim().replace(/\s+/g, ' ').length;

/** Runs one thing at a time with a button turned off, and says what went wrong. */
async function busy(go, words, say, run) {
  if (go.disabled) return;
  const before = go.textContent;
  go.disabled = true;
  go.textContent = words;
  say('');
  try { await run(); } catch (error) { console.warn(error); say(FAILED); }
  go.disabled = false;
  go.textContent = before;
}

/** The form that opens the journal. `name` keeps its ids apart, safe() is the lock, forgot() shows what to do then, and opened() comes after it. */
export function createUnlock({ name, safe, forgot, opened = () => {} }) {
  const pass = secret(`${name}-pass`, 'Passphrase');
  const about = h('p', { class: 'meta' });
  const error = h('p', { class: 'error', role: 'alert' });
  const say = (text) => { error.textContent = text; pass.input.setAttribute('aria-invalid', String(Boolean(text))); };
  const go = button('solid', 'Open it');
  const el = h('form', { class: 'lock-form field', onsubmit(e) {
    e.preventDefault();
    if (!pass.input.value.trim()) { say('Type your passphrase.'); return pass.input.focus(); }
    busy(go, 'Opening…', say, async () => {
      const closed = safe().closed;
      if (!await safe().open(pass.input.value)) { say("That isn't the passphrase. Look for a small typo, such as a capital letter."); pass.input.select(); return; }
      if (safe().shut || (closed && safe().closed === closed)) { say('That one is right, but these pages were locked with another passphrase.'); return pass.input.select(); }
      pass.clear();
      opened();
    });
  } }, forManagers(), about, pass.el, error, h('div', { class: 'lock-actions' }, go, button('text quiet', 'I forgot it', () => forgot())));
  return {
    el, focus: () => pass.input.focus({ preventScroll: true }),
    draw() { about.textContent = safe().shut ? 'What you wrote opens with your passphrase, and stays open until you close Araw.' : 'This was locked with a passphrase you used before.'; },
  };
}

/** The lock in the settings. act: safe() is the lock, flush() saves what is still being typed, and saved() says where. */
export function createLockSettings(place, act) {
  let step = null; // set, change, forgot or working
  const head = h('h3', { id: 'lock-title' }, 'A lock for your journal');
  const told = h('p', { class: 'status', role: 'status' });
  const body = h('div', {});
  const tell = (text) => { told.textContent = text; told.hidden = !text; };
  const go = (next, focus) => { step = next; draw(true); (focus ? body.querySelector(focus) : body.querySelector('input:not([hidden]), button'))?.focus({ preventScroll: true }); };
  const actions = (...all) => h('div', { class: 'lock-actions' }, all);
  const unlock = createUnlock({ name: 'about', safe: act.safe, forgot: () => go('forgot'), opened: () => { tell(''); go(null); } });
  place.replaceChildren(head, told, body);

  const progress = (words) => (kind, done, all) => tell(`${kind === 'photo' ? 'Getting' : words} ${kind} ${done.toLocaleString('en')} of ${all.toLocaleString('en')}…`);
  /** Locks or opens every page, which can take a while. */
  async function work(first, run) {
    go('working');
    tell(first);
    act.flush();
    let end;
    try { end = await run(); } catch (error) { console.warn(error); end = FAILED; }
    tell(end);
    go(null);
  }

  /** The two boxes for a new passphrase. Resolves nothing: `use` gets it once both are the same. */
  function fresh(use, more, word, before = []) {
    const [one, two] = [secret('lock-new', 'New passphrase', true), secret('lock-again', 'The same again', true)];
    one.input.setAttribute('aria-describedby', 'lock-hint');
    const sure = more && h('input', { type: 'checkbox', id: 'lock-sure' });
    const error = h('p', { class: 'error', role: 'alert' });
    const say = (text, input) => { error.textContent = text; input?.focus(); };
    const send = button('solid', word);
    return h('form', { class: 'lock-form field', onsubmit(e) {
      e.preventDefault();
      if (letters(one.input.value) < SHORTEST) return say(`Use at least ${SHORTEST} letters. A few words are easier to remember than one hard one.`, one.input);
      if (letters(two.input.value) !== letters(one.input.value) || two.input.value.trim() !== one.input.value.trim()) return say("The two aren't the same.", two.input);
      if (sure && !sure.checked) return say('Tick the box first, so you know what a forgotten passphrase means.', sure);
      use(one.input.value, { send, say });
    } }, forManagers(), before, one.el, h('p', { class: 'meta', id: 'lock-hint' }, `Four or five words that nobody would guess together. At least ${SHORTEST} letters.`), two.el, more, sure && h('label', { class: 'lock-sure' }, sure, h('span', {}, 'I know that nobody can open these pages if I forget it.')),
      error, actions(send, button('text quiet', 'Cancel', () => go(null))));
  }

  const views = {
    off: () => [
      h('p', {}, 'You can lock your journal with a passphrase, which is a password made of a few words. What you write, how each day was, your ticked habits and your photos are then encrypted in this browser before they are saved, so not even Araw\'s server can read them.'),
      h('p', {}, 'Your to-dos, your events and the names of your habits are not part of it.'),
      actions(button('outline', 'Set a passphrase', () => { tell(''); go('set'); })),
    ],
    set: () => [fresh((passphrase) => work('Locking your journal…', async () => (await act.safe().turnOn(passphrase, progress('Locking'))
      ? 'Done. Araw asks for the passphrase the next time you open it.' : "This browser has no room left, so your journal isn't locked. Make some room on this device, then try again.")),
      h('div', { class: 'lock-warning' }, h('p', {}, h('strong', {}, "A forgotten passphrase can't be recovered."), ' There is no reset and no other way in. The pages would be lost for good.'), h('p', {}, 'Want a way back? Download everything first, and keep that file where only you can reach it. The file is not locked.')), 'Lock my journal')],
    open: () => [
      h('p', {}, 'Your journal is locked, and open right now. It locks itself when you close Araw or leave it for 10 minutes.'),
      act.safe().uncovered && h('p', {}, 'This browser still has a readable copy of older pages, until it has sent the locked ones. Connect to the internet to finish.'),
      ...(act.safe().closed ? older() : []),
      actions(button('outline', 'Lock it now', async () => { act.flush(); await act.safe().close(); tell(''); go(null); }), button('text', 'Change the passphrase', () => { tell(''); go('change'); }), remove()),
    ],
    shut: () => { unlock.draw(); return [h('p', {}, act.safe().shut ? 'Your journal is locked.' : `The lock is off, but ${many(act.safe().closed, 'page')} ${act.safe().closed === 1 ? 'is' : 'are'} still locked.`), unlock.el]; },
    change() {
      const old = secret('lock-old', 'The passphrase you have now');
      const form = fresh((passphrase, { send, say }) => busy(send, 'Changing it…', say, async () => {
        const why = await act.safe().change(old.input.value, passphrase);
        if (why) return say(why, old.input);
        tell('The passphrase is changed. Your other devices need the new one from now on.');
        go(null);
      }), null, 'Change it', [old.el]);
      return [form];
    },
    forgot() {
      const n = act.safe().closed;
      const wipe = button('outline', n ? `Delete ${many(n, 'locked page')}` : 'Take the lock away', () => {
        if (n && !wipe.dataset.sure) { wipe.dataset.sure = 'yes'; wipe.textContent = 'Yes, delete them for good'; return; }
        work(n ? 'Deleting them…' : 'Taking the lock away…', async () => (await act.safe().forget() ? (act.safe().on ? 'Those pages are deleted. The rest of your journal keeps its lock.' : n ? 'The locked pages are deleted, and the lock is off.' : 'The lock is off.') : 'Some of it could not be saved in this browser. Make some room on this device, then try again.'));
      });
      if (!n) return [h('p', {}, 'Nothing is locked yet, so nothing is lost. Take the lock away, and set a new one if you like.'), actions(wipe, button('text quiet', 'Try again', () => go(null)))];
      return [
        h('p', {}, 'Nobody can open these pages without the passphrase, so take your time. Your password manager may have saved it.'),
        h('p', {}, 'Is Araw still open and unlocked on another device? Take the lock away there. Did you download everything before? You can restore that file after this.'),
        h('p', {}, 'Otherwise all that is left is to delete what is locked, on every device, and start again. Your to-dos and events stay.'),
        actions(button('solid', 'Try again', () => go(null)), wipe),
      ];
    },
    working: () => [],
  };
  /** What is still locked with an older passphrase, while the rest is open. */
  function older() {
    const n = act.safe().closed;
    unlock.draw();
    return [h('p', {}, `${many(n, 'page')} still ${n === 1 ? 'needs' : 'need'} another passphrase.`), unlock.el];
  }
  function remove() {
    const off = button('text quiet', 'Take the lock away', () => {
      if (!off.dataset.sure) { off.dataset.sure = 'yes'; off.textContent = 'Yes, take it away'; return tell('Without the lock, your pages are encrypted by the server only, as they were before.'); }
      work('Opening your journal…', async () => await act.safe().turnOff(progress('Opening')) ?? 'The lock is off, and your pages are open again.');
    });
    return off;
  }

  let drawn;
  function draw(again = false) {
    const safe = act.safe();
    const now = step ?? (safe.shut || (!safe.on && safe.closed) ? 'shut' : safe.on ? 'open' : 'off');
    const signature = `${now}/${now === 'shut' || now === 'forgot' ? safe.closed : now === 'open' ? `${safe.closed}/${safe.uncovered}` : ''}`;
    if (!again && signature === drawn) return;
    if ((step === 'change' && safe.shut) || (step === 'forgot' && !safe.closed && !safe.shut) || (step === 'set' && safe.on)) { step = null; return draw(true); } // changed on another device
    drawn = signature;
    body.replaceChildren(...views[now]().filter(Boolean));
  }
  return {
    draw,
    /** What to do about a forgotten passphrase. */
    forgot() { tell(''); go('forgot'); head.scrollIntoView({ block: 'start' }); },
    /** The window closed. */
    rest() { if (step !== 'working') { step = null; tell(''); draw(true); } },
  };
}
