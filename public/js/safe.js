// An optional lock on what you write. A passphrase that only you know opens it, and it never leaves this browser.
//
// Every page is encrypted here with a random key, before it is kept or sent. The passphrase only opens that key,
// so changing it doesn't touch the pages. The key is saved, and goes online, before any page is locked with it.
// A page that two devices changed while neither could read it holds both versions, until the lock is opened.
//
// The rest of the journal doesn't notice: this has the same get, put and all as journal.js, with readable pages.
import { merged, same } from './journal.js';
import { idsIn, photosOf } from './photos.js';

const ROUNDS = 600000; // so that trying many passphrases takes very long
const TOGETHER = 50; // pages to open at the same time
export const SHORTEST = 10; // letters in a passphrase
/** What stands in for a page that can't be read yet. */
export const SHUT = Object.freeze({ locked: true });

const text = new TextEncoder();
function to64(bytes) { let found = ''; for (let i = 0; i < bytes.length; i += 0x8000) found += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(found); }
/** What a photo is called once it is locked: the same on every device, so two of them never make two of it. */
const lockedName = async (first, key) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(`${first}/${key}`)))].slice(0, 20).map((n) => 'abcdefghijklmnopqrstuvwxyz234567'[n % 32]).join('');
const from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Encrypts bytes for one place, such as a page. They can't be opened as if they were from another one. */
async function encrypt(key, place, bytes) {
  const iv = random(12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(place) }, key, bytes));
  const all = new Uint8Array(12 + sealed.length);
  all.set(iv);
  all.set(sealed, 12);
  return all;
}
const decrypt = async (key, place, all) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: text.encode(place) }, key, all.subarray(12)));
const keyOf = (bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

/** The key that a passphrase makes. Spaces before, after and doubled don't count. */
async function fromPassphrase(passphrase, { salt, rounds }) {
  const said = await crypto.subtle.importKey('raw', text.encode(passphrase.normalize('NFKC').trim().replace(/\s+/g, ' ')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: from64(salt), iterations: rounds }, said, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * `book` is the journal as it is kept (journal.js) and `photos` its photos. changed(keys): pages became readable,
 * unreadable or different. wrote(): something has to go online. The lock itself is the page "lock": { on, use, keys: { id: { salt, rounds, sealed } } }.
 */
export function createSafe({ book, photos, changed = () => {}, wrote = () => {}, rounds = ROUNDS, now = Date.now }) {
  const opened = new Map(); // id of a key -> the key, while it is open
  const seen = new Map(); // a page -> { raw, page }: as it is kept, and what it says
  const pending = new Map(); // a page -> { page, raw, was }: written, and being encrypted right now
  const running = new Map();
  const quiet = new Set(); // pages that are only being locked or opened, and say the same as before
  let turn = Promise.resolve(); // one big change at a time
  let list = null;
  let leaving = false; // the lock closes, or everything is forgotten

  const lock = () => book.get('lock');
  /** The id of the key that pages have to be locked with, if they have to. */
  const using = () => { const l = lock(); return l?.on ? l.use : null; };
  const shut = () => Boolean(using()) && !opened.has(using());
  const isLocked = (raw) => typeof raw?.locked === 'string';
  const covered = (raw) => isLocked(raw) || Boolean(raw?.others);

  /* ---------- one page ---------- */

  /** Every version in a kept page by itself. */
  const versions = ({ others = [], ...page }) => [page, ...others.flatMap((x) => versions(x.page))];
  /** The ids of the keys that a kept page is locked with. */
  const keysOf = (raw) => new Set(versions(raw).filter(isLocked).map((x) => x.locked.split('.')[0]));
  const canRead = (raw) => [...keysOf(raw)].every((id) => opened.has(id));

  /**
   * What a kept page says, or null when a key for it isn't open. What two versions started from only counts when
   * it needs none but the `keys` of the page. Otherwise a device with more of them open would read it differently
   * than another one, and they would correct each other forever.
   */
  async function read(key, raw, keys = keysOf(raw)) {
    const { locked, others = [], names, mark, ...plain } = raw;
    let page = plain;
    if (isLocked({ locked })) {
      const [id, sealed] = locked.split('.');
      if (!opened.has(id)) return null;
      page = JSON.parse(new TextDecoder().decode(await decrypt(opened.get(id), key, from64(sealed))));
    }
    for (const other of others) {
      const theirs = await read(key, other.page, keys);
      if (!theirs) return null;
      const was = other.was && [...keysOf(other.was)].every((id) => keys.has(id)) ? await read(key, other.was, keys) : undefined;
      page = merged(key, was ?? undefined, { value: page, at: Infinity }, { value: theirs, at: other.at }) ?? {};
    }
    return page;
  }
  /** A page as it is kept. Which photos it has stays readable, so none of them is deleted by mistake. */
  async function cover(key, page) {
    const id = using();
    if (!page || !id) return page;
    const names = idsIn(page);
    const sealed = await encrypt(opened.get(id), key, text.encode(JSON.stringify(page)));
    return { locked: `${id}.${to64(sealed)}`, ...(names.length && { names }), ...(Object.keys(page).some((part) => part !== 'habits') && { mark: true }) };
  }

  /** The versions in a kept page that never were locked. */
  const readable = (raw) => versions(raw).filter((x) => !isLocked(x)).map(({ locked, names, mark, ...page }) => page).filter((page) => Object.keys(page).length);

  function get(key) {
    if (!key.startsWith('entry/')) return book.get(key);
    if (pending.has(key)) return pending.get(key).page;
    const raw = book.get(key);
    if (raw && shut()) return SHUT; // also what isn't locked yet, or opens with an older key
    if (!covered(raw)) return raw;
    const known = seen.get(key);
    return known && canRead(raw) ? known.page : SHUT; // when it changed elsewhere, the old words stay for the moment it takes to read the new ones
  }

  function put(key, page) {
    if (!key.startsWith('entry/')) return book.put(key, page);
    const raw = book.get(key);
    let before = pending.get(key); // what is still being kept goes first, or the page after this one would start from older words
    if (!before && !using() && !covered(raw)) { if (page) seen.set(key, { raw: page, page }); else seen.delete(key); return book.put(key, page); }
    if (!before && (shut() || get(key) === SHUT)) { // it waits beside what is there
      return page === undefined ? Promise.resolve(false) : book.put(key, { ...raw, mark: true, others: [...raw?.others ?? [], { at: now(), page }] });
    }
    before ??= covered(raw) ? { raw: seen.get(key).raw, was: seen.get(key).page } : { raw, was: raw }; // what you saw while you wrote
    pending.set(key, { ...before, page });
    list = null;
    if (!running.has(key)) running.set(key, store(key).catch((error) => { running.delete(key); throw error; }));
    return running.get(key);
  }
  /** Encrypts and keeps the newest words of a page. Resolves to whether they were saved. */
  async function store(key) {
    for (let saved = false; ;) {
      const mine = pending.get(key);
      if (!mine) { running.delete(key); return saved; } // all of it is kept, or everything was forgotten
      if (shut()) { pending.delete(key); saved = await put(key, mine.page); continue; } // another lock came in just now
      const id = using();
      const raw = await cover(key, mine.page);
      if (pending.get(key) !== mine || using() !== id) continue; // you typed on, or the lock changed
      const there = book.get(key);
      if (there !== mine.raw) { // another device changed it in the meantime
        const theirs = there && await read(key, there).catch(() => null);
        if (pending.get(key) !== mine) continue;
        if (theirs === null) { // it can't be read, so this waits beside it
          pending.delete(key);
          list = null;
          saved = raw ? await book.put(key, { ...there, mark: true, others: [...there.others ?? [], { at: now(), page: raw }] }) : false;
          continue;
        }
        const both = merged(key, mine.was, mine.page === undefined ? { gone: true, at: now() } : { value: mine.page, at: now() }, theirs ? { value: theirs, at: 0 } : { gone: true, at: 0 });
        pending.set(key, { page: both, raw: there, was: theirs });
        continue;
      }
      if (raw) seen.set(key, { raw, page: mine.page }); else seen.delete(key);
      pending.delete(key);
      list = null;
      saved = await book.put(key, raw);
    }
  }
  const idle = async () => { while (running.size) await Promise.allSettled(running.values()); };

  /* ---------- every page ---------- */

  const entries = () => book.all('entry').map(([date]) => `entry/${date}`);
  /** Whether a photo still needs a passphrase from before. */
  const isOlder = (photo) => Boolean(photo.key && !opened.has(photo.key) && lock()?.keys?.[photo.key]);
  /** Whether a page, or a photo on it, can't be opened with the keys that are open, or is damaged. */
  const isClosed = (key) => {
    if (!canRead(book.get(key))) return true;
    const page = shut() ? null : get(key);
    return page === SHUT || (page && photosOf(page).some(isOlder)) || false;
  };
  /** Reads what can be read. */
  async function look(keys) {
    const news = keys.filter((key) => covered(book.get(key)) && seen.get(key)?.raw !== book.get(key));
    for (let i = 0; i < news.length; i += TOGETHER) {
      await Promise.all(news.slice(i, i + TOGETHER).map(async (key) => {
        const raw = book.get(key);
        const page = raw && await read(key, raw).catch((error) => { console.warn(`${key} can't be opened: ${error.message}`); return null; });
        if (page && (opened.size || !using()) && book.get(key) === raw) seen.set(key, { raw, page }); // otherwise it changed in the meantime
      }));
    }
    list = null;
    return news;
  }
  /** The photos of a page, locked or opened like the page itself. Resolves to [page, the photos that were replaced]. */
  async function withPhotos(page) {
    const gone = [];
    const right = async (photo) => {
      if (!photo || (photo.key ?? null) === using()) return photo;
      const bytes = await photos.open(photo);
      const next = bytes && await photos.add({ bytes, w: photo.w, h: photo.h, first: photo.first ?? photo.id });
      if (!next?.safe) return photo; // another time
      gone.push(photo.id);
      return next.photo;
    };
    const photo = await right(page.photo);
    const also = page.also && await Promise.all(page.also.map(async (x) => (x.photo ? { ...x, photo: await right(x.photo) } : x)));
    return gone.length ? [{ ...page, photo, ...(also && { also }) }, gone] : [page, gone];
  }
  /** One of the versions that already is what a page should be. Every device picks the same one, or they would lock it for each other forever. */
  async function ready(key, raw, page, id) {
    const found = [];
    for (const x of versions(raw)) if (isLocked(x) && x.locked.startsWith(`${id}.`) && same(await read(key, x), page)) found.push(x);
    return found.sort((a, b) => (a.locked < b.locked ? -1 : 1))[0];
  }
  /** Locks every page that should be, opens every one that shouldn't, and puts versions together. */
  async function settle(keys, tell) {
    await look(keys);
    let any = false;
    for (const [i, key] of keys.entries()) {
      if (shut() || leaving) break;
      const raw = book.get(key);
      const page = get(key);
      if (!raw || page === SHUT || pending.has(key)) continue;
      if (covered(raw) && seen.get(key)?.raw !== raw) continue; // a newer version came in, and gets its own turn once it is read
      const [next, gone] = await withPhotos(page);
      const id = using();
      const right = !raw.others && (id ? isLocked(raw) && raw.locked.startsWith(`${id}.`) : !raw.locked);
      if (right && !gone.length) continue;
      const there = raw.others && !gone.length && id ? await ready(key, raw, page, id) : null;
      if (book.get(key) !== raw || pending.has(key) || shut() || leaving) continue; // it changed just now, and gets its own turn
      seen.set(key, { raw: there ?? raw, page });
      quiet.add(key);
      const saved = await (there ? book.put(key, there) : put(key, next));
      quiet.delete(key);
      if (saved && gone.length) await photos.forget(gone);
      any = true;
      if (i % 5 === 0) tell?.('page', i + 1, keys.length);
    }
    if (any) wrote();
    return any;
  }
  const later = (run) => { const done = turn.then(run); turn = done.catch((error) => { console.warn(error); }); return done; };

  /* ---------- the lock ---------- */

  const newKey = async (passphrase, id, bytes) => { const made = { salt: to64(random(16)), rounds }; return { ...made, sealed: to64(await encrypt(await fromPassphrase(passphrase, made), `lock/${id}`, bytes)) }; };
  /** The keys that a passphrase opens, as [id, bytes]. */
  async function tried(passphrase) {
    const found = await Promise.all(Object.entries(lock()?.keys ?? {}).map(async ([id, k]) => {
      try { return [id, await decrypt(await fromPassphrase(passphrase, k), `lock/${id}`, from64(k.sealed))]; } catch { return null; }
    }));
    return found.filter(Boolean);
  }

  const self = {
    get, put,
    putAll: (pages) => Promise.all([book.putAll(pages.filter(([key]) => !key.startsWith('entry/'))), ...pages.filter(([key]) => key.startsWith('entry/')).map((page) => put(...page))]).then((all) => all.every(Boolean)),
    /** Every [key, value] of one kind that can be read, by date. */
    all(kind) {
      const kept = book.all(kind);
      if (kind !== 'entry') return kept;
      if (list?.kept !== kept) {
        const dates = pending.size ? [...new Set([...kept.map(([date]) => date), ...[...pending.keys()].map((key) => key.slice(6))])].sort() : kept.map(([date]) => date);
        list = { kept, pages: dates.map((date) => [date, get(`entry/${date}`)]).filter(([, page]) => page && page !== SHUT) };
      }
      return list.pages;
    },
    /** Whether a lock is set. */
    get on() { return Boolean(using()); },
    /** Whether the passphrase is needed before anything can be written. */
    get shut() { return shut(); },
    /** Whether a page can't be read for now. */
    shutOn: (date) => shut() || get(`entry/${date}`) === SHUT,
    /** How many pages need a passphrase that wasn't given yet, if only for a photo. */
    get closed() { return entries().filter(isClosed).length; },
    /** Whether a page has more than habits on it. That much is known of a locked one too. */
    written(date) {
      const [raw, page] = [book.get(`entry/${date}`), get(`entry/${date}`)];
      if (page === SHUT && covered(raw)) return Boolean(raw.mark);
      return Object.keys((page === SHUT ? raw : page) ?? {}).some((part) => part !== 'habits');
    },
    /** Whether pages from before the lock are still readable in this browser, until they are online. */
    get uncovered() { return book.uncovered; },
    /** Whether something is still being encrypted. */
    get busy() { return running.size > 0; },
    idle: async () => { await idle(); await turn; await idle(); },
    /** Waits for what was written up to now. */
    kept: () => Promise.allSettled([...running.values()]),
    /** Whether a change to a page is only its lock, so nothing has to be drawn again. */
    isQuiet: (key) => quiet.has(key),
    /** Locks what came in without a lock, such as from a file. */
    relock: () => later(() => settle(entries())),

    /** Something in the journal changed, here or on another device. */
    heard(keys) {
      if (!keys.length) { opened.clear(); seen.clear(); pending.clear(); list = null; return; } // all of it was forgotten
      if (!opened.size && using()) return;
      const isNews = (key) => {
        const raw = book.get(key);
        if (!key.startsWith('entry/') || pending.has(key) || (raw && seen.get(key)?.raw === raw)) return false;
        if (!raw) { seen.delete(key); return false; }
        return covered(raw) || Boolean(using());
      };
      const news = keys.includes('lock') ? null : keys.filter(isNews); // with another lock, every page counts
      if (news && !news.length) return;
      later(async () => { const all = news ?? entries(); if ((await look(all)).length || !news) changed(all); if (await settle(all)) changed(all); });
    },

    /** Opens the lock until the page is closed. Resolves to whether the passphrase was right. */
    async open(passphrase) {
      const found = await tried(passphrase);
      for (const [id, bytes] of found) opened.set(id, await keyOf(bytes));
      if (!found.length) return false;
      await later(() => look(entries()));
      changed(entries());
      later(async () => { if (await settle(entries())) changed(entries()); }).catch(() => {});
      return true;
    },
    /** Locks it again. */
    async close() {
      leaving = true;
      await self.idle();
      leaving = false;
      opened.clear();
      seen.clear();
      list = null;
      photos.hide();
      changed(entries());
    },
    /** Sets a lock and locks every page. tell(done, all) says how far it is. Resolves to whether it was saved. */
    async turnOn(passphrase, tell) {
      const id = to64(random(6)).replace(/\W/g, 'x');
      const bytes = random(32);
      const [key, before] = [await newKey(passphrase, id, bytes), lock()];
      // Without this safely kept, nothing may be locked with it.
      if (!await book.put('lock', { on: true, use: id, keys: { ...before?.keys, [id]: key } })) { await book.put('lock', before); return false; }
      opened.set(id, await keyOf(bytes));
      wrote();
      await later(() => settle(entries(), tell));
      changed(entries());
      return true;
    },
    /** Takes the lock away and opens every page. Resolves to why that can't be done, or nothing. */
    async turnOff(tell) {
      if (shut()) return 'Open your journal first.';
      const locked = self.all('entry').flatMap(([, page]) => photosOf(page)).filter((photo) => photo.key);
      if (locked.some(isOlder)) return 'Some photos were locked with a passphrase you used before. Open those first.';
      for (const [i, photo] of locked.entries()) {
        if (i % 5 === 0) tell?.('photo', i + 1, locked.length);
        if (!await photos.open(photo)) return "Some photos aren't on this device. Connect to the internet, then try again.";
      }
      await book.put('lock', { ...lock(), on: false }); // the key stays, for a page that another device still sends
      wrote();
      await later(() => settle(entries(), tell));
      changed(entries());
    },
    /** Resolves to why that can't be done, or nothing. */
    async change(old, next) {
      const found = await tried(old);
      if (!found.some(([id]) => id === using())) return "That isn't the passphrase you have now.";
      const keys = Object.fromEntries(await Promise.all(found.map(async ([id, bytes]) => [id, await newKey(next, id, bytes)])));
      const before = lock();
      if (await book.put('lock', { ...before, keys: { ...before.keys, ...keys } })) return wrote();
      await book.put('lock', before);
      return "This browser has no room left, so the passphrase is still the old one.";
    },
    /** For a forgotten passphrase: deletes the pages that can't be read any more, and the lock. */
    async forget() {
      await self.idle();
      const [now, keep] = [lock(), !shut()]; // pages that are open now stay as they are, and so does the key to them
      const closed = entries().filter(isClosed);
      const half = shut() ? [] : closed.filter((key) => get(key) !== SHUT); // only a photo on it is locked, so the words stay
      const without = ({ photo, also, ...page }) => ({ ...page, ...(photo && !isOlder(photo) && { photo }), ...(also && { also: also.filter((x) => !x.photo || !isOlder(x.photo)) }) });
      const words = half.map((key) => [key, without(get(key))]);
      const pages = closed.filter((key) => !half.includes(key)).map((key) => {
        const plain = readable(book.get(key));
        return [key, plain.length ? plain.reduce((a, b) => merged(key, undefined, { value: a, at: Infinity }, { value: b, at: 0 })) : undefined];
      });
      const keys = Object.fromEntries(Object.entries(now?.keys ?? {}).filter(([id]) => opened.has(id)));
      list = null;
      const saved = await book.putAll([['lock', Object.keys(keys).length ? { ...now, on: Boolean(now.on && keep), keys } : undefined], ...pages]);
      wrote();
      for (const [key, page] of words) await put(key, Object.keys(page).length ? page : undefined);
      if (!keep) await later(() => settle(entries()));
      changed(entries());
      return saved;
    },
  };

  // A page that was written just as the lock closed waits to be read, also when the lock is off by now.
  if (!using()) later(async () => { const left = entries().filter((key) => covered(book.get(key))); if (left.length && (await look(left)).length && await settle(left)) changed(left); });
  book.onClear(async () => { leaving = true; pending.clear(); await self.idle(); leaving = false; }); // so nothing comes back after it
  photos.guard({
    async seal(first, bytes) {
      const key = using();
      if (!key || shut()) return null;
      const own = opened.get(key); // it can close before the name is made
      const id = await lockedName(first, key);
      return { id, key, bytes: await encrypt(own, `photo/${id}`, new Uint8Array(bytes)) };
    },
    all: (kind) => self.all(kind),
    /** The other names that the same picture can have, as { id, key }: before it was locked, and with another key. */
    async twins({ id, first = id }) {
      const found = [{ id: first }, ...await Promise.all([...opened.keys()].map(async (key) => ({ id: await lockedName(first, key), key })))];
      return found.filter((x) => x.id !== id);
    },
    /** Locks a picture under a name it already has, or null when that key isn't open. */
    sealAs: async ({ id, key }, bytes) => (opened.has(key) ? encrypt(opened.get(key), `photo/${id}`, new Uint8Array(bytes)) : null),
    get shut() { return shut(); },
    open: async (key, place, bytes) => (opened.has(key) ? decrypt(opened.get(key), place, new Uint8Array(bytes)) : null),
  });
  return self;
}
