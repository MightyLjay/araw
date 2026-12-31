// The photos of the journal. A page only names its photo: { id, w, h }. A locked one (safe.js) also has the `key` it
// is locked with and the `first` name it had, or gets once it is opened, so it is known as the same photo. The picture itself is kept apart, under
// a name that is never used again, so it never changes. What a page names and isn't online yet is sent, and
// what no page has named for a day is deleted. Nothing else has to be remembered.
import { Refused } from './account.js';
import { h } from './dom.js';

const SIDE = 1280; // pixels along the longer side
const ENOUGH = 160000; // bytes. At one a day, the free space online lasts for years
const DAY = 864e5;
const READ = 'araw.photos.v1'; // what this browser knows to be online
const AT_HAND = 80; // pictures to keep ready to show

/** The size a picture gets, never bigger than it was. */
export function fitted(w, height, side = SIDE) {
  const by = Math.min(1, side / Math.max(w, height));
  return { w: Math.max(1, Math.round(w * by)), h: Math.max(1, Math.round(height * by)) };
}
/** What sort of picture some bytes are. */
export function typeOf(bytes) {
  const b = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  return b[0] === 0xff ? 'image/jpeg' : b[0] === 0x89 ? 'image/png' : 'image/webp';
}
/** The photos of a page that can be read. */
export const photosOf = (page) => [page.photo, ...(page.also ?? []).map((x) => x.photo)].filter(Boolean);
/** The ids of the photos that a page names, also while it is locked. */
export const idsIn = (page) => [...new Set([...photosOf(page).map((photo) => photo.id), ...(page.names ?? []), ...(page.others ?? []).flatMap((x) => idsIn(x.page))])];
/** The same for many pages, as [date, page]. */
export const named = (entries) => new Set(entries.flatMap(([, page]) => idsIn(page)));

export class NotAPhoto extends Error {}
/**
 * Makes a photo small enough to keep: { bytes, w, h }. The new one is drawn from the pixels alone, so the place
 * and the camera that were written in the file are gone.
 */
export async function shrink(file) {
  const picture = await createImageBitmap(file).catch(() => { throw new NotAPhoto("This browser can't open that picture. Try a JPEG or a PNG."); });
  try {
    for (const side of [SIDE, 960, 640]) {
      const size = fitted(picture.width, picture.height, side);
      const canvas = Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
      const pen = canvas.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.fillStyle = '#fff'; // behind a picture that is see-through
      pen.fillRect(0, 0, size.w, size.h);
      pen.drawImage(picture, 0, 0, size.w, size.h);
      for (const quality of [0.82, 0.7, 0.55]) {
        const as = (type) => new Promise((done) => { canvas.toBlob(done, type, quality); });
        let small = await as('image/webp');
        if (small?.type !== 'image/webp') small = await as('image/jpeg'); // Safari doesn't write WebP
        if (small && small.size <= ENOUGH) return { bytes: await small.arrayBuffer(), ...size };
      }
    }
  } finally { picture.close(); }
  throw new NotAPhoto("That picture can't be made small enough to keep. Try another one.");
}

/* ---------- the server ---------- */

async function call(method, path, body) {
  const answer = await fetch(path, { method, cache: 'no-store', signal: AbortSignal.timeout(40000), ...(body && { body }) });
  if (!answer.ok) throw new Refused(answer.status, (await answer.json().catch(() => null))?.error ?? "Araw's server can't be reached right now.");
  return answer;
}
const server = {
  list: async () => (await call('GET', '/api/photos')).json(),
  get: async (id) => (await call('GET', `/api/photo?id=${id}`)).arrayBuffer(),
  put: (id, bytes) => call('PUT', `/api/photo?id=${id}`, bytes),
  drop: (ids) => call('POST', '/api/photos/drop', JSON.stringify({ ids })),
};

/* ---------- keeping them ---------- */

const random = () => [...crypto.getRandomValues(new Uint8Array(20))].map((n) => 'abcdefghijklmnopqrstuvwxyz234567'[n % 32]).join('');

/**
 * `book` is the journal whose pages name the photos (journal.js), and `shelf` is where they are kept (shelf.js), or
 * null to have them until the page is closed. signedIn(): whether they can go online. `given` are the addresses of
 * the sample's own photos, by id.
 */
export async function openPhotos({ shelf, book, table = 'photos', signedIn = () => false, given = {}, net = server, now = Date.now }) {
  let held = new Set(shelf ? await shelf.keys(table).catch(() => []) : []);
  const loose = new Map(); // what isn't on the shelf, or not yet
  const addresses = new Map(); // id -> the address a picture can be shown from
  let safe = null; // locks and opens pictures, see safe.js
  shelf?.listen((from) => { if (from === table) shelf.keys(table).then((ids) => { held = new Set(ids); lookAgain(); }, () => {}); }); // another tab added or deleted one
  let online = null; // { era, read, ids }
  let unread = false; // whether the lock was closed the last time that list was read
  try { const kept = JSON.parse(shelf?.table('kept')?.get(READ) ?? 'null'); online = kept && { ...kept, ids: new Set(kept.ids) }; } catch { /* read again */ }
  const note = (next) => { online = next; return shelf?.put('kept', [[READ, next ? JSON.stringify({ ...next, ids: [...next.ids] }) : undefined]]).catch(() => {}); };

  const gone = new Set(); // replaced by a locked or an opened copy, and to delete online once the pages are there
  let pages = null;
  let names = new Set();
  const wanted = () => { const now = book.all('entry'); if (now !== pages) { pages = now; names = named(now); } return names; };
  const here = async (id) => loose.get(id) ?? (held.has(id) ? (await shelf.one(table, id))?.bytes : undefined);

  /** Keeps a picture. Resolves to whether this browser saved it. */
  async function put(id, bytes) {
    loose.set(id, bytes); // at hand right away
    if (!shelf) return false;
    try { await shelf.put(table, [[id, { bytes, at: now() }]]); } catch { return false; }
    held.add(id);
    loose.delete(id);
    return true;
  }
  /** The picture itself, from here or from online, or null when it can't be had now. */
  async function bytesOf(id) {
    const mine = await here(id).catch(() => undefined);
    if (mine || !signedIn()) return mine ?? null;
    const found = await net.get(id).catch(() => null);
    if (found) put(id, found);
    return found;
  }
  /** The picture that a page names, without its lock, or null when it can't be had or opened now. */
  async function open(photo) {
    const { id, key } = photo;
    const bytes = await bytesOf(id);
    if (bytes) return key ? safe?.open(key, `photo/${id}`, bytes) ?? null : bytes;
    // Two devices that change the lock at the same time each make a copy, and then a page can name one that is gone.
    for (const twin of await safe?.twins(photo) ?? []) {
      const found = await here(twin.id).catch(() => null) ?? (signedIn() ? await net.get(twin.id).catch(() => null) : null);
      const plain = found && (twin.key ? await safe.open(twin.key, `photo/${twin.id}`, found) : found);
      if (!plain) continue;
      const again = key ? await safe.sealAs(photo, plain) : plain;
      if (again) await keepAgain(id, again);
      return plain;
    }
    return null;
  }
  /** Keeps a picture that has to go online again, because another device may have deleted it when the lock changed. */
  async function keepAgain(id, bytes) {
    if (online?.ids.delete(id)) note(online);
    return put(id, bytes);
  }
  const has = (id) => held.has(id) || loose.has(id) || Boolean(online?.ids.has(id));
  /** Finds the pictures that are neither here nor online under the name their page gives them. */
  async function mend() {
    for (const [, page] of safe?.all('entry') ?? []) for (const photo of photosOf(page)) if (!has(photo.id) && (await safe.twins(photo)).some((twin) => has(twin.id))) await open(photo);
  }
  async function forget(ids) {
    for (const id of ids) { loose.delete(id); held.delete(id); }
    await shelf?.put(table, ids.map((id) => [id, undefined])).catch(() => {});
  }
  /** What no page has named for a day is forgotten here. */
  async function tidy() {
    if (!shelf || !book.all('entry').length || ((online || signedIn()) && (!online || unread || book.waiting || now() - online.read > DAY))) return; // what comes in may still name them
    const over = [];
    for (const id of held) if (!wanted().has(id) && !((await shelf.one(table, id).catch(() => null))?.at > now() - DAY)) over.push(id);
    if (over.length) await forget(over);
  }

  return {
    open, put, tidy,
    guard(next) { safe = next; },
    /** Forgets the pictures that are ready to show, because they were locked. */
    hide() { for (const address of addresses.values()) address.then((found) => found && URL.revokeObjectURL(found)); addresses.clear(); },
    has,
    /** Keeps a new picture, and resolves to what a page needs to name it, and whether it was `safe`. */
    async add({ bytes, w, h, first = random() }) {
      const sealed = await safe?.seal(first, bytes);
      const id = sealed?.id ?? first;
      return { safe: await keepAgain(id, sealed?.bytes ?? bytes), photo: { id, w, h, ...(sealed && { key: sealed.key, first }) } };
    },
    /** Deletes photos that were replaced by a locked or an opened copy, here now and online the next time. */
    async forget(ids) { for (const id of ids) gone.add(id); await forget(ids); },
    /** Resolves to where a picture can be shown from, or null. */
    address(photo) {
      const { id } = photo;
      if (given[id]) return Promise.resolve(given[id]);
      if (!addresses.has(id)) {
        addresses.set(id, open(photo).then((bytes) => { if (bytes) return URL.createObjectURL(new Blob([bytes], { type: typeOf(bytes) })); addresses.delete(id); return null; }).catch(() => { addresses.delete(id); return null; }));
        for (const old of [...addresses.keys()].slice(0, -AT_HAND)) { addresses.get(old).then((address) => address && URL.revokeObjectURL(address)); addresses.delete(old); }
      }
      return addresses.get(id);
    },
    /** How many still have to go online. */
    get waiting() { return [...wanted()].filter((id) => (held.has(id) || loose.has(id)) && !online?.ids.has(id)).length; },
    /** Sends what isn't online yet. Only for after the pages themselves were sent and read. */
    async exchange(era) {
      lookAgain();
      const fresh = online?.era !== era || now() - online.read > DAY || (unread && !safe?.shut);
      if (!fresh && !this.waiting && !gone.size) return;
      if (fresh) {
        const answer = await net.list();
        await note({ era: answer.era, read: now(), ids: new Set(answer.photos.map(([id]) => id)) });
        unread = Boolean(safe?.shut);
        if (!unread) await mend();
        // Never on the word of an empty, unfinished or locked journal.
        const over = book.all('entry').length && !book.waiting && !unread ? answer.photos.filter(([id, age]) => age > DAY && !wanted().has(id)).map(([id]) => id).slice(0, 500) : [];
        if (over.length) { await net.drop(over); for (const id of over) online.ids.delete(id); await note(online); }
      }
      for (const id of wanted()) {
        if (online.ids.has(id)) continue;
        const bytes = await here(id);
        if (!bytes) continue; // another device has it
        await net.put(id, bytes);
        online.ids.add(id);
        await note(online);
      }
      if (!gone.size || book.waiting) return; // what is online may still name them
      const old = [...gone].filter((id) => !wanted().has(id)); // another device may have sent them, so not only the ones known here
      for (let i = 0; i < old.length; i += 500) { await net.drop(old.slice(i, i + 500)); for (const id of old.slice(i, i + 500)) online.ids.delete(id); }
      gone.clear();
      await note(online);
    },
    /** Forgets every photo in this browser. */
    async clear() { loose.clear(); addresses.clear(); held.clear(); gone.clear(); await note(null); await shelf?.clear(table); },
    /** Nothing is online any more, or this browser isn't signed in. */
    leave: () => note(null),
  };
}

/** A picture that shows up as soon as it is there. `missing` is said when it isn't. */
export function frame(photos, photo, { alt = '', missing = '' } = {}) {
  const [width, height] = [Number(photo.w) || 4, Number(photo.h) || 3];
  const img = h('img', { alt, width, height, decoding: 'async' });
  const el = h('span', { class: 'photo', style: `--shape:${width} / ${height}` }, img);
  const gone = () => { el.classList.add('gone'); el.replaceChildren(missing); };
  const load = () => photos.address(photo).then((address) => { if (!address) return gone(); el.classList.remove('gone'); el.replaceChildren(img); img.src = address; }, gone);
  img.addEventListener('error', gone);
  el.addEventListener('again', load);
  load();
  return el;
}
/** Photos that weren't here yet may be by now: another tab saved one, or this browser is online again. */
function lookAgain() { for (const el of globalThis.document?.querySelectorAll?.('.photo.gone') ?? []) el.dispatchEvent(new Event('again')); }
