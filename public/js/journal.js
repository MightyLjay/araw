// Every day so far: what is remembered of it ("day/2026-12-28") and what you wrote ("entry/2026-12-28").
// Unlike today's list, none of it is ever cleaned up. It is kept in this browser, and online if you're
// signed in. Two devices can change the same page. Both changes are then put together, and when both
// changed the same words, both versions stay.
//
// An item is { value, at, seq, sent }. `seq` is the version online that it started from, and `was` is
// what that said, for as long as a change to it hasn't been sent. A deleted item has `gone`.

const isMap = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
export const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => same(x, b[i]))
  : isMap(a) && isMap(b) && Object.keys({ ...a, ...b }).every((k) => same(a[k], b[k])));

/* ---------- putting two versions together ---------- */

/** One value that both may have changed since `was`. If both did, `pick` decides. */
export const either = (was, mine, theirs, pick) => (same(mine, theirs) || same(mine, was) ? theirs : same(theirs, was) ? mine : pick(mine, theirs));
/** A map that both may have changed: what either added stays, and what either took away goes. */
export function eachOf(was = {}, mine = {}, theirs = {}, pick = (a) => a) {
  const found = {};
  for (const key of Object.keys({ ...theirs, ...mine })) {
    const value = either(was[key], mine[key], theirs[key], (a, b) => (a === undefined ? b : b === undefined ? a : pick(a, b)));
    if (value !== undefined) found[key] = value;
  }
  return found;
}
const byId = (list) => Object.fromEntries((list ?? []).map((x) => [x.id, x]));
/** Without what is empty. */
export const clean = (value) => Object.fromEntries(Object.entries(value).filter(([, x]) => x !== undefined && !(isMap(x) && !Object.keys(x).length) && !(Array.isArray(x) && !x.length) && x !== ''));

/** What two devices remember of the same day. */
function twoDays(was, mine, theirs) {
  // Once a day is over and settled, nothing on the calendar changes it any more.
  const settled = theirs.settled ? theirs : mine.settled ? mine : null;
  const events = settled?.events ?? (settled ? [] : Object.values(eachOf(byId(was.events), byId(mine.events), byId(theirs.events))).sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || (a.id < b.id ? -1 : 1)));
  return clean({
    ...theirs, ...mine, settled: settled ? true : undefined, events,
    done: eachOf(was.done, mine.done, theirs.done, (a, b) => ((b.at ?? 1440) < (a.at ?? 1440) ? b : a)), plan: eachOf(was.plan, mine.plan, theirs.plan),
    weather: theirs.weather?.final ? theirs.weather : mine.weather?.final ? mine.weather : either(was.weather, mine.weather, theirs.weather, (a, b) => a ?? b),
  });
}

/** A short mark of a text, the same on every device. */
const markOf = (text) => [...text].reduce((sum, c) => Math.imul(sum ^ c.codePointAt(0), 16777619) >>> 0, 2166136261).toString(36);
/** A locked photo and the one it was before are the same picture. */
const picture = (photo) => photo?.first ?? photo?.id;
/** What two devices wrote about the same day. The words of both stay: `also` holds the other version. */
function twoEntries(was, mine, theirs, newest) {
  const others = Object.values(eachOf(byId(was.also), byId(mine.also), byId(theirs.also)));
  const text = either(was.text ?? '', mine.text ?? '', theirs.text ?? '', (a, b) => {
    if (a.includes(b.trim())) return a; // one is just the longer one
    if (b.includes(a.trim())) return b;
    if (!others.some((x) => x.text === b)) others.push({ id: `${newest.theirs.at}-${markOf(b)}`, text: b, at: newest.theirs.at });
    return a;
  });
  const photo = either(was.photo, mine.photo, theirs.photo, (a, b) => {
    if (a && b && picture(a) === picture(b)) return a.id < b.id ? a : b; // every device picks the same one
    if (a && b && !others.some((x) => picture(x.photo) === picture(b))) others.push({ id: `photo-${b.id}`, photo: b, at: newest.theirs.at });
    return a ?? b;
  });
  const also = others.filter((x) => !x.photo || picture(x.photo) !== picture(photo));
  return clean({ ...theirs, ...mine, text, also, photo, mood: either(was.mood, mine.mood, theirs.mood, newest.pick), habits: eachOf(was.habits, mine.habits, theirs.habits, newest.pick) });
}

/** Every version in a kept page by itself. */
const versionsIn = ({ others = [], mark, ...page }) => [page, ...others.flatMap((x) => versionsIn(x.page))];
const holds = (big, small) => versionsIn(small).every((x) => versionsIn(big).some((y) => same(x, y)));
/**
 * Pages that can't be read here. Both versions are kept until someone opens the lock (safe.js). `was` is what both
 * started from, so the other one stays whole: taken apart, its pieces would look as if they had deleted each other.
 */
function twoLocked(was, newest, page, at) {
  if (holds(newest, page)) return newest;
  if (holds(page, newest)) return page;
  const both = (from) => ({ ...newest, ...((newest.mark || page.mark) && { mark: true }), others: [...newest.others ?? [], { at, page, ...(from && { was: from }) }] });
  const next = both(was);
  return JSON.stringify(next).length > LONGEST * 1.5 ? both() : next;
}

/** `mine` and `theirs` both started from `was`. Each is an item, or a deleted one. */
export function merged(key, was, mine, theirs) {
  const [a, b] = [mine, theirs].map((x) => (x.gone ? undefined : x.value));
  const pick = (x, y) => (mine.at >= theirs.at ? x : y);
  const kind = key.split('/')[0];
  // Emptying a page never takes away what another device wrote on it since.
  if (a === undefined || b === undefined) return either(was, a, b, (x, y) => x ?? y);
  if (kind === 'day') return either(was, a, b, (x, y) => twoDays(was ?? {}, x, y));
  if (kind === 'lock') return either(was, a, b, (x, y) => ({ ...pick(x, y), keys: eachOf(was?.keys, x.keys, y.keys, pick) })); // a page may need either key
  if (kind === 'entry' && [a, b].some((page) => page.locked || page.others)) return either(was, a, b, (x, y) => (mine.at >= theirs.at ? twoLocked(was, x, y, theirs.at) : twoLocked(was, y, x, mine.at)));
  if (kind === 'entry') return either(was, a, b, (x, y) => twoEntries(was ?? {}, x, y, { theirs, pick }));
  return either(was, a, b, pick);
}

/* ---------- the journal itself ---------- */

const TABLE = 'pages';
const READ = 'araw.journal.v1'; // how far this browser has read what is online
const MOST = { items: 20, text: 120000 }; // in one message: the server has 10 ms for each
export const LONGEST = 100000; // characters of one page, in JSON

/**
 * `shelf` is where it is kept (see shelf.js), or null for a journal that lasts until the page is closed.
 * hear(keys): something changed, here or on another device. now(): the time.
 * `given` are pages that were there before you wrote anything, by key, for the sample.
 * The gym (gym.js) is kept the same way, with its own table, its own mark for how far it has `read` and its own way to `join` two versions.
 */
export async function openJournal({ shelf, table = TABLE, read = table === TABLE ? READ : 'none', join = merged, hear = () => {}, now = Date.now, given = {} }) {
  const items = shelf ? await shelf.use(table) : new Map();
  if (shelf) await shelf.use('kept');
  const PLACE = read; // the sample never goes online
  const out = new Map(); // what was sent of a page, newest last, until an answer comes in
  let flush = () => {}; // saves what is still being typed
  let settle = async () => {}; // waits for what is still being saved
  const lists = new Map(); // what all() gave, until something changes
  shelf?.listen((from, keys) => {
    if (from === table) { lists.clear(); hear(keys); }
    if (from === 'kept' && keys.includes(PLACE)) at = place(); // another tab read on, or signed out
  });

  const place = () => { try { return { after: [0, ''], seq: 0, ...JSON.parse(shelf?.table('kept').get(PLACE) ?? '{}') }; } catch { return { after: [0, ''], seq: 0 }; } };
  let at = place();
  /** Resolves to whether it was saved in this browser. */
  async function store(changes) {
    if (!changes.length) return true;
    lists.clear();
    if (!shelf) { for (const [key, item] of changes) if (item) items.set(key, item); else items.delete(key); return false; }
    try { await shelf.put(table, changes); return true; } catch { return false; }
  }
  const get = (key) => { const item = items.get(key); return !item ? given[key] : item.gone ? undefined : item.value; };

  /** A page with something else in it, as [key, item], or null if that changes nothing. */
  function changed(key, value) {
    const old = items.get(key);
    if (same(get(key), value) && (value !== undefined || !old || old.gone)) return null;
    const base = old?.sent ? { seq: old.seq, was: old.gone ? undefined : old.value } : { seq: old?.seq ?? 0, was: old?.was };
    if (value === undefined && !base.seq && !out.has(key) && !(key in given)) {
      if (!old || !at.era) return [key, undefined]; // nobody else ever heard of it
      base.was = old.value; // it may have been sent before this page was opened, without an answer
    }
    return [key, { ...(value === undefined ? { gone: true } : { value }), at: now(), sent: false, ...base }];
  }
  /** Changes pages, given as [key, value], or deletes them with undefined. Resolves to whether all of it was saved. */
  function putAll(pages) {
    const changes = pages.map(([key, value]) => changed(key, value)).filter(Boolean);
    if (!changes.length) return Promise.resolve(true);
    const saved = store(changes);
    hear(changes.map(([key]) => key));
    return saved;
  }
  const put = (key, value) => putAll([[key, value]]);

  // The lock goes first, so that no page is ever online without the key to it.
  const waiting = () => [...items].filter(([, item]) => !item.sent).sort(([a], [b]) => (b === 'lock') - (a === 'lock'));
  function batch() {
    let room = MOST.text;
    const list = [];
    for (const [key, item] of waiting()) {
      const value = item.gone ? null : JSON.stringify(item.value);
      if ((value?.length ?? 0) > LONGEST * 2 || list.length === MOST.items) continue;
      if ((room -= value?.length ?? 0) < 0 && list.length) break;
      list.push({ key, at: item.at, base: item.seq ?? 0, ...(value === null ? { gone: true } : { value }) });
    }
    return list;
  }

  /** Puts what the server answered together with what is here. */
  function take(answer) {
    const changes = [];
    for (const theirs of answer) {
      const { key, seq } = theirs;
      const mine = items.get(key);
      const mySent = out.get(key) ?? [];
      let found = theirs;
      if (theirs.taken) found = mySent.at(-1);
      else if (!theirs.gone) { try { found = { ...theirs, value: JSON.parse(theirs.value) }; } catch { continue; } }
      if (!found) continue;
      const online = { ...(found.gone ? { gone: true } : { value: found.value }), at: theirs.at, seq, sent: true };
      if (!mine || mine.sent) { if (!mine || !(mine.seq > seq)) changes.push([key, online]); continue; }
      if (mine.seq === seq) continue; // the same version it started from, so the change still has to be sent
      const said = found.gone ? undefined : found.value;
      // What came back is what was sent before from here. The change made since then starts from that.
      const was = mySent.some((s) => same(s.value, said)) ? said : mine.was;
      const value = join(key, was, mine, online);
      changes.push([key, same(value, said) ? online : { ...(value === undefined ? { gone: true } : { value }), at: Math.max(mine.at, theirs.at), sent: false, seq, was: said }]);
    }
    return changes;
  }

  /** Sends what changed here, and takes in what changed elsewhere. `ask` sends a message to the server. */
  async function exchange(ask) {
    for (let turns = 0; turns < 500; turns++) {
      flush();
      const sent = batch();
      for (const s of sent) out.set(s.key, [...(out.get(s.key) ?? []).slice(-4), { gone: s.gone, value: s.gone ? undefined : JSON.parse(s.value) }]);
      const answer = await ask({ era: at.era, after: at.after, items: sent, now: now() });
      flush(); // you may have typed on while it was on its way
      if (at.era && at.era !== answer.era) { // everything online was deleted since, so all of it is new there
        await store([...items].map(([key, item]) => [key, item.gone ? undefined : { value: item.value, at: item.at, seq: 0, sent: false }]));
        at = { era: answer.era, after: [0, ''], seq: 0 };
        continue;
      }
      const changes = take(answer.items);
      const saved = await store(changes);
      for (const s of sent) out.delete(s.key);
      at = { era: answer.era, after: answer.after, seq: answer.more ? -1 : answer.seq };
      // Only once the pages are safely here. Otherwise they are read again next time.
      if (saved && shelf) await shelf.put('kept', [[PLACE, JSON.stringify(at)]]).catch(() => {});
      if (changes.length) hear(changes.map(([key]) => key));
      if (!answer.more && !batch().length) break;
    }
  }

  return {
    get, put, putAll, exchange,
    get waiting() { return waiting().length; },
    /** Once nothing is waiting: whether the storage still has something unsent, from another tab that this page didn't hear. */
    async missed() { return shelf ? (await shelf.saved(table)).some((item) => !item.sent) : false; },
    /** Whether this browser still has what a page said before it was locked, for as long as that hasn't been sent. */
    get uncovered() { return [...items].some(([key, item]) => key.startsWith('entry/') && item.was && !item.was.locked && item.value?.locked); },
    /** Whether this browser has read what is online. */
    get online() { return Boolean(at.era); },
    /** Whether there is anything to say to the server, whose last change was `seq`. */
    behind: (seq) => at.seq !== seq || batch().length > 0,
    /** Pages that are too long to go online. */
    tooLong: () => waiting().filter(([, i]) => !i.gone && JSON.stringify(i.value).length > LONGEST * 2).map(([key]) => key),
    /** save(): called before pages change, so what is being typed counts as well. */
    onFlush(save) { flush = save; },
    /** wait(): called before everything here is forgotten. */
    onClear(wait) { settle = wait; },
    /** Every [key, value] of one kind, such as "entry", by date. */
    all(kind) {
      if (!lists.has(kind)) lists.set(kind, [...new Set([...items.keys(), ...Object.keys(given)])].filter((key) => key.startsWith(`${kind}/`) && get(key) !== undefined).map((key) => [key.slice(kind.length + 1), get(key)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
      return lists.get(kind);
    },
    /** Forgets everything in this browser. */
    async clear() {
      await settle();
      if (!shelf) { items.clear(); lists.clear(); return hear([]); }
      await shelf.clear(table);
      lists.clear();
      at = { after: [0, ''], seq: 0 };
      await shelf.put('kept', [[PLACE, undefined]]);
      hear([]);
    },
    /** Nothing here is online any more, or this browser isn't signed in. The next time, all of it is sent. */
    async leave() {
      await store([...items].map(([key, item]) => [key, item.gone ? undefined : { value: item.value, at: item.at, seq: 0, sent: false }]));
      at = { after: [0, ''], seq: 0 };
      await shelf?.put('kept', [[PLACE, undefined]]).catch(() => {});
    },
  };
}
