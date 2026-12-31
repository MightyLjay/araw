// The photos of the journal online. Each is made small in the browser first, and encrypted here before
// it is kept. A photo never changes, so there is nothing to put together: it is there or it isn't.
import { sealBytes, unsealBytes } from './vault.js';

const ID = /^[a-z0-9]{12,40}$/;
const MOST = {
  photo: 300000, // bytes. The browser aims for less than half of this
  all: 280e6, // written as text they take a third more: 375 of the 500 MB that the free database holds
};
const placeOf = (owner, id) => `${owner}/photo/${id}`;

export class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const idIn = (url) => {
  const id = url.searchParams.get('id') ?? '';
  if (!ID.test(id)) throw new Refused(400, "That isn't a photo.");
  return id;
};

/** Every photo there is, as [id, how long ago it came in]. */
export async function list({ DB, owner, now }) {
  const [{ results: [mine] }, { results }] = await DB.batch([
    DB.prepare('SELECT era FROM owners WHERE id = ?').bind(owner),
    DB.prepare('SELECT id, at FROM photos INDEXED BY photos_list WHERE owner = ?').bind(owner),
  ]);
  return { era: mine?.era, photos: results.map(({ id, at }) => [id, now - at]) };
}

export async function put({ DB, secret, owner, now, url, request }) {
  const id = idIn(url);
  if (Number(request.headers.get('content-length')) > MOST.photo) throw new Refused(413, 'That photo is too big to save online.');
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) throw new Refused(400, "That isn't a photo.");
  if (bytes.byteLength > MOST.photo) throw new Refused(413, 'That photo is too big to save online.');
  const { total } = await DB.prepare('SELECT coalesce(sum(size), 0) AS total FROM photos INDEXED BY photos_list WHERE owner = ?').bind(owner).first();
  if (total + bytes.byteLength > MOST.all) throw new Refused(507, 'The free space for photos online is full. This photo is only on this device.');
  await DB.prepare('INSERT INTO photos (owner, id, at, size, value) VALUES (?, ?, ?, ?, ?) ON CONFLICT (owner, id) DO NOTHING')
    .bind(owner, id, now, bytes.byteLength, await sealBytes(secret, placeOf(owner, id), bytes)).run();
  return { ok: true };
}

/** The picture itself, or null. */
export async function get({ DB, secret, owner, url }) {
  const id = idIn(url);
  const row = await DB.prepare('SELECT value FROM photos WHERE owner = ? AND id = ?').bind(owner, id).first();
  return row && unsealBytes(secret, placeOf(owner, id), row.value);
}

/** Deletes the photos that no page names any more. */
export async function drop({ DB, owner }, { ids } = {}) {
  if (!Array.isArray(ids) || ids.length > 500 || !ids.every((id) => typeof id === 'string' && ID.test(id))) throw new Refused(400, "That can't be deleted.");
  await DB.prepare('DELETE FROM photos WHERE owner = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(owner, JSON.stringify(ids)).run();
  return { ok: true };
}
