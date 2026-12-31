// The buttons that download everything Araw keeps for you as one file (backup.js), and put it back.
import { asFile, changesFrom, joined, readFile, Unreadable } from './backup.js';
import { say } from './dates.js';
import { $ } from './dom.js';
import { MOODS } from './habits.js';

const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
const list = (parts) => new Intl.ListFormat('en').format(parts);
const tooBig = 400e6; // more than a browser can hold as one text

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
 * act: book() is your journal, state() your to-dos and events, today() the date, city() the one you picked,
 * latest() gets what your other devices did and resolves to why that failed, if it did, and
 * take(state, city) puts to-dos and events from a file in place, and resolves to whether they were saved.
 */
export function createCopies(act) {
  let found = null; // the file you chose
  const status = (text) => { $('copy-status').textContent = text; };
  const ask = (open) => { $('copy-ask').hidden = !open; $('copy-buttons').hidden = open; };

  /** What putting the file back would change, with everything as it is now. */
  async function plan() {
    const book = await act.book();
    const journal = changesFrom(found, book.get);
    const before = [...book.all('day'), ...found.pages.filter(([key]) => key.startsWith('day/')).map(([key, day]) => [key.slice(4), day])].filter(([date]) => date < act.today());
    const finished = new Set(before.flatMap(([, day]) => Object.keys(day.done ?? {})));
    const now = act.state();
    const next = found.state ? joined(now, act.adopted(found.state), finished) : now;
    return { book, journal, next, tasks: next.tasks.length - now.tasks.length, events: next.events.length - now.events.length };
  }

  return {
    async download() {
      status('Getting everything together…');
      const [book, trouble] = await Promise.all([act.book(), act.latest()]);
      const pages = ['day', 'entry', 'habit'].flatMap((kind) => book.all(kind).map(([id, value]) => [`${kind}/${id}`, value]));
      const today = act.today();
      const names = Object.fromEntries(book.all('habit').map(([id, habit]) => [id, habit.name]));
      const about = ({ mood, habits = {} }) => [mood && `Mood: ${MOODS[mood - 1].name.toLowerCase()}`, Object.keys(habits).length && `Habits: ${list(Object.keys(habits).map((id) => names[id] ?? 'one that is gone'))}`].filter(Boolean);
      saveFile(asFile({ pages, state: act.state(), city: act.city(), today, about }), `araw-${today}.html`, 'text/html');
      const days = new Set(pages.filter(([key]) => !key.startsWith('habit/')).map(([key]) => key.split('/')[1])).size;
      status(`Downloaded ${many(days, 'day')} as araw-${today}.html. Open it in any browser to read it.${trouble ? ` It has what is in this browser. ${trouble}` : ''}`);
    },

    /** Reads a file and says what is in it. Nothing changes yet. */
    async choose(file) {
      found = null;
      ask(false);
      if (!file) return;
      status('Reading the file…');
      try {
        if (file.size > tooBig) throw new Unreadable('That file is too big to be one from Araw.');
        found = readFile(await file.text());
      } catch (error) { return status(error instanceof Unreadable ? error.message : "That file couldn't be read. Try choosing it again."); }
      const { journal, tasks, events } = await plan();
      const news = [journal.added && many(journal.added, 'day'), tasks && many(tasks, 'to-do'), events && many(events, 'event')].filter(Boolean);
      const made = found.made ? ` from ${say(found.today, { month: 'long', day: 'numeric', year: 'numeric' })}` : '';
      if (!journal.pages.length && !news.length) { found = null; return status(`Everything in that file${made} is here already.`); }
      status([
        news.length ? `This file${made} adds ${list(news)}.` : `This file${made} knows more about ${many(journal.fuller, 'day')} you have here.`,
        journal.both ? `What you wrote on ${many(journal.both, 'day')} is different here, so both versions stay.` : '', 'Nothing here is deleted.',
      ].filter(Boolean).join(' '));
      ask(true);
      $('copy-restore').focus();
    },

    async restore() {
      const { book, journal, next } = await plan(); // something may have changed since you chose the file
      const safe = await book.putAll(journal.pages);
      const saved = await act.take(next, found.city);
      found = null;
      ask(false);
      $('copy-open').focus();
      status(safe && saved ? 'Everything from the file is back.' : "Everything from the file is on screen, but this browser couldn't save it. Make some room on this device, then restore it again.");
    },
    cancel() { found = null; ask(false); status(''); $('copy-open').focus(); },
  };
}
