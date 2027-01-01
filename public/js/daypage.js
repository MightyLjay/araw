// The page of one day: its whole sky from dawn to night, what happened in it, and room to write.
import { daysBetween, keyOf, say } from './dates.js';
import { $, fill, h } from './dom.js';
import { createHabits, createMoods } from './habits.js';
import { createUnlock } from './lock.js';
import { frame, NotAPhoto, shrink } from './photos.js';
import { colours, sky, wholeSky } from './sky.js';
import { clamp, clock, DAY_END, DAY_START, percent, shortDuration, SPAN } from './time.js';

const PAUSE = 500; // saves this long after the last letter
const LOCKED_PAUSE = 150; // sooner with a lock, as nothing can be encrypted any more once the page is closing
const MOST = 60000; // characters on a page
const NO_PHOTO = "This browser has no room left for the photo. It's here until you close the page.";
const NOT_HERE = "This photo isn't on this device yet. It shows up once you're online.";
const NO_ROOM = "This browser has no room left, so that isn't saved. Your words are still here.";

/** Always the same number from 0 to 1 for the same thing. */
const chance = (id) => ([...String(id)].reduce((sum, c) => Math.imul(sum ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 1009) / 1009;

/** "Yesterday", "In 3 days" */
function howFar(date, today) {
  const away = daysBetween(today, date);
  if (Math.abs(away) < 2) return ['Yesterday', 'Today', 'Tomorrow'][away + 1];
  return away < 0 ? `${-away} days ago` : `In ${away} days`;
}
const otherFrom = (at) => { const d = new Date(at); return `Another version of this page${at ? `, from ${say(keyOf(d), { month: 'long', day: 'numeric' })} at ${clock(d.getHours() * 60 + d.getMinutes())}` : ''}`; };
const askFor = (date, today) => { const away = daysBetween(today, date); return away === 0 ? 'Write about today' : `Write ${away > 0 ? 'for' : 'about'} ${Math.abs(away) < 7 ? say(date, { weekday: 'long' }) : say(date, { month: 'long', day: 'numeric' })}`; };

/** What happened in a day as rows, in the order it happened. `over` is the minute up to which the day has gone. */
export function rowsOf({ done = {}, plan = {}, events = [] }, over) {
  const finished = Object.entries(done).map(([id, d]) => ({ id, kind: 'did', title: d.title, at: d.at, minutes: d.minutes ?? 30, about: d.step ? 'Project step, done' : 'Done' }));
  const planned = Object.entries(plan).filter(([id]) => !done[id]).map(([id, p]) => ({ id, kind: 'meant', title: p.title, at: p.start, minutes: p.minutes ?? 30, about: p.start < over ? 'Planned, not done' : 'Planned' }));
  const booked = events.map((e) => ({ id: e.id, kind: e.kind ?? 'personal', event: true, title: e.title, at: e.allDay ? -1 : e.start, end: e.end, about: [e.place, !e.allDay && `until ${clock(e.end)}`].filter(Boolean).join(', ') }));
  return [...booked, ...finished, ...planned].sort((a, b) => (a.at ?? 1440) - (b.at ?? 1440) || Boolean(b.event) - Boolean(a.event));
}

/**
 * act: today(), now() for the minute the day has got to, record(date), light(date), entry(date), write(date, next, began),
 * gym(date) for { line, to } about the gym that day, go(by) to turn the page, where() for where it was saved, before(date) for the pages of the same date earlier, and
 * open(date) for one of those, diary() for the journal that is open right now, photos() for where its photos are (photos.js), safe() for the lock (safe.js), forgot() for a lost passphrase, habits() and putHabit(id, habit), and said(message, undo).
 */
export function createDayPage(act) {
  let date = null;
  let began; // the page as it was when this box last had the same words
  let timer = 0;
  let light = null;
  let shut = false; // whether this page needs the passphrase first

  const canvas = h('canvas', { width: 160, height: 60, 'aria-hidden': 'true' });
  const scene = h('div', { class: 'day-scene', 'aria-hidden': 'true' });
  const sun = h('div', { class: 'here-sun' }, h('i'));
  const title = h('h2', { id: 'day-title', tabindex: '-1' });
  const about = h('p', { class: 'day-about' });
  const arrow = (by, name, path) => {
    const button = h('button', { type: 'button', class: 'ghost arrow', 'aria-label': name, title: name, onclick: () => act.go(by) });
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    return button;
  };
  const toToday = h('button', { type: 'button', class: 'ghost', onclick: () => act.go(0) }, 'Today');
  const head = h('h3', { id: 'write-title' });
  const box = h('textarea', { id: 'entry', 'aria-labelledby': 'write-title', 'aria-describedby': 'entry-status', maxlength: MOST, rows: 7, oninput: typed, onblur: save });
  const status = h('p', { class: 'meta', id: 'entry-status', role: 'status' });
  const others = h('div', { class: 'others' });
  const picture = h('div', { class: 'picture' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const [one] = file.files; file.value = ''; if (one) addPhoto(one); } });
  const pick = h('button', { type: 'button', class: 'outline', id: 'add-photo', onclick: () => file.click() }, 'Add a photo');
  const moods = createMoods((mood) => { save(); keep({ ...began, mood }); draw(); });
  const forHabits = {
    all: act.habits, put: act.putHabit, said: act.said, today: act.today, used: act.habitUsed,
    tick(day, id, on) {
      if (day === date) save();
      const now = act.entry(day);
      const { [id]: _, ...rest } = now?.habits ?? {};
      const next = { ...now, habits: on ? { ...rest, [id]: true } : rest };
      if (day === date) { keep(next); draw(); } else act.write(day, next, now);
      const name = act.habits().find(([key]) => key === id)?.[1].name;
      if (day === act.today() && name) act.ticked(name, on);
    },
  };
  const habits = createHabits(forHabits, { whole: true });
  const todays = createHabits(forHabits); // the same boxes, on Today
  const unlock = createUnlock({ name: 'day', safe: act.safe, forgot: act.forgot, opened: () => { if (date) self.write(); } });
  const listHead = h('h3', {});
  const training = h('p', { class: 'day-gym' });
  const list = h('ul', { class: 'day-list happened' });
  const then = h('div', { class: 'then' });
  $('day').replaceChildren(
    h('header', { class: 'day-sky' }, canvas, scene,
      h('div', { class: 'day-head' }, h('div', {}, title, about), h('div', { class: 'turn' }, arrow(-1, 'Previous day', 'M14.5 6l-6 6 6 6'), toToday, arrow(1, 'Next day', 'M9.5 6l6 6-6 6')))),
    h('div', { class: 'day-hours', 'aria-hidden': 'true' }, h('div', { class: 'track' }, h('div', { class: 'hours' }, Array.from({ length: SPAN / 60 + 1 }, (_, i) => DAY_START + i * 60)
      .map((t) => h('span', { class: (t / 60) % 3 ? '' : 'major', style: `left:${percent(t)}%` }, (t / 60) % 3 ? String((t / 60) % 12 || 12) : clock(t).replace(':00', '')))))),
    h('div', { class: 'day-body' },
      h('section', { class: 'writing', 'aria-labelledby': 'write-title' }, head, unlock.el, moods.el, picture, box, others, h('div', { class: 'write-foot' }, pick, status), file, habits.el),
      h('section', { class: 'happenings' }, listHead, training, list, then)),
  );

  /* ---------- the sky ---------- */

  /** Every hour of that day beside each other, each with its own colours from the top of the sky to the horizon. */
  function paint() {
    if (!light || !scene.offsetWidth) return;
    const edge = ($('day').offsetWidth - scene.offsetWidth) / 2 / scene.offsetWidth; // the sky goes on to the edges of the page
    const pen = canvas.getContext('2d');
    for (let x = 0; x < canvas.width; x++) {
      const t = clamp(DAY_START + (((x + 0.5) / canvas.width) * (1 + 2 * edge) - edge) * SPAN, 0, 1439);
      const shade = pen.createLinearGradient(0, 0, 0, canvas.height);
      const [top, middle, haze, horizon] = colours(t, light).map((c) => `rgb(${c.map(Math.round).join(' ')})`);
      for (const [stop, colour] of [[0, top], [0.42, middle], [0.78, haze], [1, horizon]]) shade.addColorStop(stop, colour);
      pen.fillStyle = shade;
      pen.fillRect(x, 0, 1, canvas.height);
    }
  }
  new ResizeObserver(paint).observe(scene);

  const wide = (from, to) => `left:${percent(from)}%;width:${percent(to) - percent(from)}%`;
  function drawScene(rows) {
    const stars = rows.filter((r) => r.kind === 'did').map((r) => ({ ...r, x: percent(r.at ?? DAY_END), y: 12 + chance(r.id) * 56 }));
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox', '0 0 100 100');
    line.setAttribute('preserveAspectRatio', 'none');
    line.innerHTML = '<polyline/>';
    line.firstChild.setAttribute('points', stars.map((s) => `${s.x},${s.y}`).join(' '));
    scene.replaceChildren(
      ...light.rains.map((r) => h('div', { class: 'shower', style: wide(r.start, r.end) })),
      h('div', { class: 'dark', style: `left:${percent(light.sunset + 45)}%` }),
      ...rows.filter((r) => r.event && r.at >= 0 && r.end > DAY_START && r.at < DAY_END).map((r) => h('div', { class: `stand ${r.kind}`, style: wide(r.at, Math.min(r.end, 1440)) }, h('span', {}, r.title))),
      line, sun,
      ...stars.map((s, i) => h('i', { class: 'did-star', 'data-star': s.id, style: `left:${s.x}%;top:${s.y}%;--size:${Math.round(17 + Math.min(15, s.minutes / 9))}px;--turn:${i}` })),
    );
  }

  /* ---------- writing ---------- */

  const tell = (text, bad = false) => { status.textContent = text; status.classList.toggle('error', bad); };
  function typed() {
    clearTimeout(timer);
    timer = setTimeout(save, act.safe().on ? LOCKED_PAUSE : PAUSE);
    tell(box.value.length >= MOST ? 'This page is full. Go on in the next day, or in a shorter version.' : '');
  }
  /** Saves what is in the box, if it changed. */
  function save() {
    clearTimeout(timer);
    timer = 0;
    if (!date || box.value === (began?.text ?? '')) return;
    keep({ ...began, text: box.value });
  }
  async function keep(next) {
    const day = date;
    if (!day) return;
    const saving = act.write(day, next, began);
    began = act.entry(day);
    if ((began?.text ?? '') !== box.value) put(began?.text ?? '');
    const ok = await saving;
    if (day === date && !timer) tell(ok ? act.where() : NO_ROOM, !ok);
  }
  /** New words in the box, from another device. The caret stays where it was. */
  function put(text) {
    const at = [box.selectionStart, box.selectionEnd];
    box.value = text;
    if (document.activeElement === box) box.setSelectionRange(...at);
  }

  /** Changes the page of a day, which may not be the one that is open any more. how(page) is what changes in it. */
  function change(day, how) {
    if (day !== date) { const now = act.entry(day); return act.write(day, { ...now, ...how(now ?? {}) }, now); }
    save();
    const done = keep({ ...began, ...how(began ?? {}) });
    draw();
    return done;
  }

  /* ---------- the photo ---------- */

  let busy = false;
  /** Puts a photo on a day in place of the one it has, or takes it away. */
  const setPhoto = (day, photo) => change(day, () => ({ photo }));
  async function addPhoto(from) {
    if (busy) return;
    const [day, diary] = [date, act.diary()];
    const said = (text) => { if (day === date && diary === act.diary()) tell(text, true); }; // you may have turned the page
    const held = pick.contains(document.activeElement);
    busy = true;
    pick.disabled = true;
    tell('Making the photo smaller…');
    try {
      const { photo, safe } = await diary.photos.add(await shrink(from));
      const now = diary.entry(day);
      if (diary !== act.diary()) await diary.write(day, { ...now, photo }, now); // the other journal is open by now
      else {
        await setPhoto(day, photo);
        if (now?.photo) act.said('Changed the photo', () => setPhoto(day, now.photo));
      }
      if (!safe) said(NO_PHOTO);
    } catch (error) {
      if (!(error instanceof NotAPhoto)) console.warn(error);
      said(error instanceof NotAPhoto ? error.message : "That photo couldn't be added. Try again.");
    }
    busy = false;
    pick.disabled = false;
    if (held && document.activeElement === document.body) (pick.hidden ? picture.querySelector('button') : pick)?.focus({ preventScroll: true });
  }
  function removePhoto() {
    const [day, old] = [date, began.photo];
    setPhoto(day, undefined);
    pick.focus({ preventScroll: true });
    act.said('Removed the photo', () => setPhoto(day, old));
  }
  const altOf = (day) => `Your photo of ${say(day, { month: 'long', day: 'numeric' })}`;
  function drawPhoto(ahead) {
    const photo = began?.photo;
    pick.hidden = Boolean(photo) || ahead || shut;
    fill(picture, [date, photo], () => (photo ? [frame(act.photos(), photo, { alt: altOf(date), missing: NOT_HERE }), h('div', { class: 'picture-actions' },
      h('button', { type: 'button', class: 'text quiet', 'data-key': 'photo-change', onclick: () => file.click() }, 'Change photo'),
      h('button', { type: 'button', class: 'text quiet', 'data-key': 'photo-remove', onclick: removePhoto }, 'Remove photo'))] : []));
  }
  // A picture can also be pasted, or dropped anywhere on the page.
  const pictureIn = (data) => [...data?.files ?? []].find((x) => x.type.startsWith('image/'));
  const welcome = (e) => date <= act.today() && !shut && [...e.dataTransfer?.types ?? []].includes('Files');
  // Some programs copy a picture of the text along with the text. Then it is the words you want.
  box.addEventListener('paste', (e) => { const one = pictureIn(e.clipboardData); if (one && !e.clipboardData.types.includes('text/plain') && date <= act.today()) { e.preventDefault(); addPhoto(one); } });
  $('day').addEventListener('dragover', (e) => { if (welcome(e)) e.preventDefault(); });
  $('day').addEventListener('drop', (e) => { if (!welcome(e)) return; e.preventDefault(); const one = pictureIn(e.dataTransfer); if (one) addPhoto(one); else tell("That isn't a picture.", true); });

  /** What another device wrote on the same page at the same time. */
  const drawOthers = () => fill(others, began?.also ?? [], () => (began?.also ?? []).map((x) => h('div', { class: 'other' },
    h('p', { class: 'meta' }, x.photo ? 'Another photo, from another device' : otherFrom(x.at)),
    x.photo ? frame(act.photos(), x.photo, { alt: 'The other photo of this day', missing: NOT_HERE }) : h('blockquote', {}, x.text),
    h('div', { class: 'other-actions' },
      h('button', { type: 'button', class: 'outline', 'data-key': `join-${x.id}`, onclick: () => settle(x, true) }, x.photo ? 'Use this photo' : 'Add it to this page'),
      h('button', { type: 'button', class: 'text quiet', 'data-key': `drop-${x.id}`, onclick: () => settle(x, false) }, x.photo ? 'Delete this photo' : 'Delete this version')))));
  function settle(other, join) {
    const [day, before] = [date, began.photo];
    change(day, ({ text = '', also = [] }) => ({ also: also.filter((x) => x.id !== other.id), ...(join && (other.photo ? { photo: other.photo } : { text: `${text}\n\n${other.text}`.trim() })) }));
    box.focus({ preventScroll: true });
    const back = (more) => () => change(day, ({ also = [] }) => ({ ...more, also: [...also, other] }));
    if (join && other.photo) act.said('Changed the photo', back({ photo: before }));
    if (!join) act.said(other.photo ? 'Deleted the other photo' : 'Deleted the other version', back());
  }

  /* ---------- the rest ---------- */

  function draw() {
    if (!date) return;
    const today = act.today();
    const record = act.record(date);
    light = act.light(date, record.weather);
    const rows = rowsOf(record, date < today ? 1440 : date > today ? -1 : act.now());
    const high = record.weather?.high;
    fill(title, [date], () => [say(date, { weekday: 'long', month: 'long', day: 'numeric', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })]);
    about.textContent = `${[howFar(date, today), high != null && `high of ${high}°`, ...light.rains.map((r) => `rain from ${clock(r.start)} to ${clock(r.end)}`)].filter(Boolean).join(', ')}.`;
    if (date === today && document.activeElement === toToday) title.focus({ preventScroll: true }); // the button goes away
    toToday.hidden = date === today;
    if (act.safe().shutOn(date) && timer) save(); // it closed while you typed, and what you typed waits there
    shut = act.safe().shutOn(date);
    for (const el of [box, status]) el.hidden = shut;
    unlock.el.hidden = !shut;
    if (shut) unlock.draw();
    head.textContent = shut ? 'This page is locked' : askFor(date, today);
    box.placeholder = date > today ? 'Something to remember for that day' : 'What happened, and how was it?';
    listHead.textContent = date > today ? 'On the calendar' : date === today ? 'Today' : 'That day';
    const gym = act.gym(date);
    training.hidden = !gym;
    fill(training, gym, () => (gym ? [h('a', { href: gym.to, 'data-key': 'day-gym' }, gym.line)] : []));
    const signature = [date, today, rows, light, Boolean(gym)];
    fill(list, signature, () => (rows.length ? rows.map((r) => h('li', { class: `happened-row ${r.kind}`, onpointerenter: () => shine(r.id, true), onpointerleave: () => shine(r.id, false) },
      h('i', { class: r.event ? 'swatch' : 'did-star', 'aria-hidden': 'true' }), h('span', { class: 'day-time' }, r.at === -1 ? 'All day' : r.at == null ? '' : clock(r.at)),
      h('span', {}, h('strong', {}, r.title), h('span', { class: 'meta' }, r.about, !r.event && r.minutes && r.kind === 'meant' ? `, ${shortDuration(r.minutes)}` : ''))))
      : gym ? [] : [h('li', { class: 'empty' }, date > today ? 'Nothing on the calendar yet.' : date === today ? 'Nothing yet. What you finish becomes a star in this sky.' : record.events ? 'Nothing was on the calendar or ticked off.' : 'Nothing is kept from this day. You can still write about it.')]));
    if (scene.dataset.signature !== JSON.stringify(signature)) { scene.dataset.signature = JSON.stringify(signature); drawScene(rows); paint(); }
    const earlier = act.before(date);
    fill(then, [earlier, date === today], () => (earlier.length ? [h('h3', {}, 'On this day'), ...earlier.map((x) => h('button', { type: 'button', class: 'memory', 'data-key': `then-${x.date}`, style: `--sky:${wholeSky(act.light(x.date, act.record(x.date).weather), DAY_START, '90deg')}`, onclick: () => act.open(x.date) },
      x.photo && frame(act.photos(), x.photo), h('strong', {}, date === today ? x.when.replace('before', 'ago') : x.when), h('span', { class: 'meta' }, say(x.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })), h('span', { class: 'memory-text' }, x.text)))] : []));
    // The sun stands where it is right now, on today's page only.
    const now = act.now();
    sun.hidden = date !== today || now < DAY_START || now > DAY_END;
    if (!sun.hidden) { const { altitude, moon } = sky(now, light); sun.classList.toggle('moon', moon); sun.style.cssText = `left:${percent(now)}%;top:${90 - altitude * 78}%`; }
    // New words from another device. What is being typed here is saved first, so it is never lost.
    if (!timer) { began = act.entry(date); if ((began?.text ?? '') !== box.value) put(began?.text ?? ''); }
    moods.el.hidden = date > today || shut;
    moods.draw(began?.mood);
    habits.draw(date, began?.habits);
    if (shut) habits.el.hidden = true;
    drawPhoto(date > today);
    drawOthers();
  }
  const shine = (id, on) => scene.querySelector(`[data-star="${CSS.escape(id)}"]`)?.classList.toggle('lit', on);

  const self = {
    draw, save,
    /** Turns to a day. */
    show(next) {
      if (next === date) return draw();
      save();
      date = next;
      clearTimeout(timer);
      timer = 0;
      began = act.entry(date);
      box.value = began?.text ?? '';
      tell('');
      draw();
    },
    /** Another day of the same sort of page, or none. */
    close() { save(); date = null; },
    /** Today's habits to tick, for a place on another page. */
    habitsIn(place) { if (todays.el.parentNode !== place) place.append(todays.el); todays.draw(act.today(), act.entry(act.today())?.habits); return !todays.el.hidden && !act.safe().shutOn(act.today()); },
    write() { if (shut) return unlock.focus(); box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length); },
    /** Where it was saved can change later, once it went online. */
    told() { if (status.textContent && !timer && !status.classList.contains('error')) tell(act.where()); },
  };
  return self;
}
