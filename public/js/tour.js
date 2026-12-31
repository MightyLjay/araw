// Shows a visitor around. The page does each thing by itself while a small card says what is happening.
import { $ } from './dom.js';

/**
 * act: stops() as [{ text, spot, place, run(still) }], begin() and end(). `spot` is what gets a ring around it,
 * `place` is the corner the card goes to on a wide screen, and `still()` turns false once the visitor has moved on.
 */
export function createTour(act) {
  const card = $('tour');
  let stops = [];
  let at = -1; // -1 while there is no tour
  let turn = 0;
  let from = null; // what had the keyboard before

  const ring = (spot) => {
    document.querySelector('.toured')?.classList.remove('toured');
    if (spot) $(spot).classList.add('toured');
  };

  function show(next) {
    at = next;
    const mine = ++turn;
    const { text, spot, place = 'side', last } = stops[at];
    card.dataset.place = place;
    $('tour-text').textContent = text;
    $('tour-count').textContent = last ? '' : `${at + 1} of ${stops.length - 1}`;
    $('tour-next').textContent = last ? 'Try it yourself' : 'Next';
    $('tour-back').hidden = !at || last;
    $('tour-stop').hidden = last;
    $('tour-more').hidden = !last;
    stops[at].run(() => mine === turn);
    ring(spot);
  }

  function stop() {
    if (at < 0) return;
    at = -1;
    turn++;
    ring(null);
    card.hidden = true;
    for (const el of document.querySelectorAll('[data-toured]')) { el.inert = false; delete el.dataset.toured; }
    document.body.classList.remove('touring');
    removeEventListener('keydown', keys, true);
    removeEventListener('pointerdown', beside, true);
    act.end();
    (from?.isConnected && from.offsetParent ? from : $('sun')).focus({ preventScroll: true });
  }

  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); }
    if (e.key === 'ArrowRight' && at < stops.length - 1) { e.preventDefault(); show(at + 1); }
    if (e.key === 'ArrowLeft' && at > 0) { e.preventDefault(); show(at - 1); }
  }
  /** Pressing anywhere else ends the tour. The page can't be used meanwhile, so nothing a visitor does gets lost at the end. */
  const beside = (e) => { if (!card.contains(e.target)) stop(); };

  $('tour-next').addEventListener('click', () => (at < stops.length - 1 ? show(at + 1) : stop()));
  $('tour-back').addEventListener('click', () => show(at - 1));
  $('tour-stop').addEventListener('click', stop);

  return {
    get on() { return at >= 0; },
    stop,
    start() {
      if (at >= 0) return;
      from = document.activeElement;
      act.begin();
      stops = act.stops();
      document.body.classList.add('touring');
      for (const el of [$('sky'), $('main')]) { el.inert = true; el.dataset.toured = ''; }
      card.hidden = false;
      addEventListener('keydown', keys, true);
      setTimeout(() => { if (at >= 0) addEventListener('pointerdown', beside, true); });
      show(0);
      $('tour-next').focus({ preventScroll: true });
    },
  };
}

/** Types the words one letter at a time. */
export async function typeOut(words, put, still, wait = 45) {
  for (let n = 1; n <= words.length && still(); n++) {
    put(words.slice(0, n));
    await new Promise((done) => { setTimeout(done, wait); });
  }
}
