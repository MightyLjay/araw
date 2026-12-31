// The buttons that download everything Araw keeps for you as one file (backup.js), and put it back.
import { asFile, changesFrom, joined, readFile, Unreadable } from './backup.js';
import { say } from './dates.js';
import { $ } from './dom.js';
import { MOODS } from './habits.js';
import { photosOf, typeOf } from './photos.js';

const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
const list = (parts) => new Intl.ListFormat('en').format(parts);
const TOGETHER = 4; // photos to get at the same time
const SHUT = 'Your journal is locked. Open it with your passphrase first.';

/** A picture as a piece of a page. It is kept outside the page's own memory, as there can be thousands. */
const written = (bytes) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(new Blob([reader.result]));
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(new Blob([bytes], { type: typeOf(bytes) }));
});

/** The text of a file, a part at a time. */
async function* textOf(file) {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) return; yield value; }
}

/** Saves a file to this device. */
export function saveFile(parts, name, type) {
  const address = URL.createObjectURL(new Blob(parts, { type }));
  const link = Object.assign(document.createElement('a'), { href: address, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60000);
}

/**
 * act: book() is your journal as you can read it (safe.js), photos() its photos, gym() your gym (gym.js), state() your to-dos and events, today() the date, city() the one you picked,
 * latest() gets what your other devices did and resolves to why that failed, if it did, and
 * take(add, city) puts to-dos and events from a file in place, where add(now) gives them together with yours, and resolves to whether they were saved.
 */
export function createCopies(act) {
  let found = null; // the file you chose
  const status = (text) => { $('copy-status').textContent = text; };
  const ask = (open) => { $('copy-ask').hidden = !open; $('copy-buttons').hidden = open; };

  /** Runs something with every photo of a page. */
  const eachPhoto = (page, run) => ({ ...page, ...(page.photo && { photo: run(page.photo) }), ...(page.also && { also: page.also.map((x) => (x.photo ? { ...x, photo: run(x.photo) } : x)) }) });
  const nameOf = (photo) => photo.first ?? photo.id; // the same with and without a lock

  /** What putting the file back would change, with everything as it is now. */
  async function plan() {
    const [book, album] = await Promise.all([act.book(), act.photos()]);
    const here = new Map(book.all('entry').flatMap(([, page]) => photosOf(page)).map((photo) => [nameOf(photo), photo]));
    const photos = [...found.photos].filter(([id]) => !here.has(id) && !album.has(id));
    const pages = found.pages.map(([key, page]) => [key, key.startsWith('entry/') ? eachPhoto(page, (photo) => here.get(photo.id) ?? photo) : page]);
    const journal = changesFrom({ ...found, pages }, book.get);
    const before = [...book.all('day'), ...found.pages.filter(([key]) => key.startsWith('day/')).map(([key, day]) => [key.slice(4), day])].filter(([date]) => date < act.today());
    const finished = new Set(before.flatMap(([, day]) => Object.keys(day.done ?? {})));
    const old = found.state && act.adopted(found.state);
    const add = (state) => (old ? joined(state, old, finished) : state);
    const [now, next] = [act.state(), add(act.state())];
    const training = await act.gym();
    return { book, album, photos, journal, add, training, more: await training.add(found.gym, { dry: true }), tasks: next.tasks.length - now.tasks.length, events: next.events.length - now.events.length };
  }

  return {
    async download() {
      status('Getting everything together…');
      const [book, album, training, trouble] = await Promise.all([act.book(), act.photos(), act.gym(), act.latest()]);
      if (book.shut) return status(SHUT);
      const all = book.all('entry').flatMap(([, page]) => photosOf(page));
      const pages = ['day', 'entry', 'habit'].flatMap((kind) => book.all(kind).map(([id, value]) => [`${kind}/${id}`, kind === 'entry' ? eachPhoto(value, (photo) => ({ id: nameOf(photo), w: photo.w, h: photo.h })) : value]));
      const today = act.today();
      const names = Object.fromEntries(book.all('habit').map(([id, habit]) => [id, habit.name]));
      const about = ({ mood, habits = {} }) => [mood && `Mood: ${MOODS[mood - 1].name.toLowerCase()}`, Object.keys(habits).length && `Habits: ${list(Object.keys(habits).map((id) => names[id] ?? 'one that is gone'))}`].filter(Boolean);
      const ids = [...new Map(all.map((photo) => [nameOf(photo), photo]))];
      const photos = new Map();
      for (let i = 0; i < ids.length; i += TOGETHER) {
        if (i) status(`Getting photo ${(i + 1).toLocaleString('en')} of ${ids.length.toLocaleString('en')}…`);
        await Promise.all(ids.slice(i, i + TOGETHER).map(async ([id, photo]) => { const bytes = await album.open(photo).catch(() => null); if (bytes) photos.set(id, await written(bytes)); }));
      }
      const missing = ids.length - photos.size;
      const gym = { pages: training.pages(), data: training.data };
      saveFile(asFile({ pages, state: act.state(), city: act.city(), gym, today, about, photos }), `araw-${today}.html`, 'text/html');
      const days = new Set(pages.filter(([key]) => !key.startsWith('habit/')).map(([key]) => key.split('/')[1])).size;
      status(`Downloaded ${list([many(days, 'day'), gym.data.workouts.length && many(gym.data.workouts.length, 'workout'), photos.size && many(photos.size, 'photo')].filter(Boolean))} as araw-${today}.html. Open it in any browser to read it.${missing ? ` ${many(missing, 'photo')} couldn't be found, so ${missing === 1 ? "it isn't" : "they aren't"} in the file.` : ''}${book.on ? ' The file is not locked, so keep it where only you can reach it.' : ''}${book.closed ? ` ${many(book.closed, 'page')} ${book.closed === 1 ? 'is' : 'are'} still locked and not in it.` : ''}${trouble ? ` It has what is in this browser. ${trouble}` : ''}`);
    },

    /** Reads a file and says what is in it. Nothing changes yet. */
    async choose(file) {
      found = null;
      ask(false);
      if (!file) return;
      if ((await act.book()).shut) return status(SHUT);
      status('Reading the file…');
      try {
        found = await readFile(textOf(file));
      } catch (error) { return status(error instanceof Unreadable ? error.message : "That file couldn't be read. Try choosing it again."); }
      const { journal, tasks, events, photos, more } = await plan();
      const news = [journal.added && many(journal.added, 'day'), more.workouts && many(more.workouts, 'workout'), more.days && many(more.days, 'weigh-in'), more.other && 'gym settings', photos.length && many(photos.length, 'photo'), tasks && many(tasks, 'to-do'), events && many(events, 'event')].filter(Boolean);
      const made = found.made ? ` from ${say(found.today, { month: 'long', day: 'numeric', year: 'numeric' })}` : '';
      if (!journal.pages.length && !news.length) { found = null; return status(`Everything in that file${made} is here already.`); }
      status([
        news.length ? `This file${made} adds ${list(news)}.` : journal.fuller ? `This file${made} knows more about ${many(journal.fuller, 'day')} you have here.` : journal.both ? '' : `This file${made} has habits that aren't here.`,
        journal.both ? `What you wrote on ${many(journal.both, 'day')} is different in ${news.length || journal.fuller ? 'it' : `this file${made}`}, so both versions stay.` : '', 'Nothing here is deleted.',
      ].filter(Boolean).join(' '));
      ask(true);
      $('copy-restore').focus();
    },

    async restore() {
      if ((await act.book()).shut) { ask(false); return status(SHUT); }
      const { book, album, photos } = await plan(); // something may have changed since you chose the file
      ask(false);
      let safe = true;
      for (const [i, [id, picture]] of photos.entries()) { // before the pages that name them
        if (i % 20 === 0) status(`Putting back photo ${i + 1} of ${photos.length}…`);
        safe = await album.put(id, await picture.arrayBuffer()) && safe;
      }
      const { journal, add, training } = await plan(); // and while the photos were put back
      safe = await book.putAll(journal.pages) && safe;
      safe = (await training.add(found.gym)).saved && safe;
      await book.relock();
      const saved = await act.take(add, found.city);
      found = null;
      $('copy-open').focus();
      status(safe && saved ? 'Everything from the file is back.' : "Everything from the file is on screen, but this browser couldn't save it. Make some room on this device, then restore it again.");
    },
    cancel() { found = null; ask(false); status(''); $('copy-open').focus(); },
  };
}
