// The browser's bigger storage (IndexedDB). It has room for years of days, where the small one
// (localStorage) is full after about 5 MB. It works in the background, so a copy of each table that
// is in use is kept at hand, and every change says later whether it was really saved.

const NAME = 'araw';
const TABLES = ['kept', 'pages', 'photos', 'sample', 'sample-photos'];
const PATIENCE = 4000; // a browser that hasn't opened it by now is stuck

const connect = (indexedDB, name, tables) => new Promise((done, fail) => {
  const slow = setTimeout(() => fail(new Error('The storage of this browser does not answer.')), PATIENCE);
  const ask = indexedDB.open(name, 1);
  ask.onupgradeneeded = () => { for (const table of tables) if (!ask.result.objectStoreNames.contains(table)) ask.result.createObjectStore(table); };
  ask.onsuccess = () => { clearTimeout(slow); done(ask.result); };
  ask.onerror = () => { clearTimeout(slow); fail(ask.error); };
});
const answer = (ask) => new Promise((done, fail) => { ask.onsuccess = () => done(ask.result); ask.onerror = () => fail(ask.error); });

/**
 * Opens the storage. Fails where a browser doesn't have it or refuses it. The gym has one under a name of its own,
 * so this one never has to change its version, and an older Araw can always open it.
 */
export async function openShelf({ indexedDB = globalThis.indexedDB, Channel = globalThis.BroadcastChannel, name = NAME, tables: all = TABLES } = {}) {
  if (!indexedDB) throw new Error('This browser has no bigger storage.');
  let db = null;
  const open = async () => {
    db = await connect(indexedDB, name, all);
    db.onversionchange = () => { db.close(); db = null; }; // a newer Araw in another tab has to get in
    db.onclose = () => { db = null; };
  };
  await open();

  const tables = new Map(); // table -> its Map of key to value, for the ones in use
  const owed = new Map(); // what could not be saved yet: "table/key" -> [table, key]
  const listeners = new Set();
  const channel = Channel && new Channel(name);
  channel?.addEventListener('message', ({ data: { table, changes } }) => {
    const mine = tables.get(table);
    if (mine) for (const [key, value] of changes) if (value === undefined) mine.delete(key); else mine.set(key, value);
    for (const tell of listeners) tell(table, changes.map(([key]) => key));
  });

  /** Everything goes to the browser at once, so closing the page right after a change doesn't lose it. */
  function send(list) {
    const t = db.transaction([...new Set(list.map(([table]) => table))], 'readwrite');
    const over = new Promise((done, fail) => { t.oncomplete = done; t.onabort = () => fail(t.error ?? new Error('Not saved')); });
    over.catch(() => {}); // told below, also when a step throws first
    for (const [table, key, value] of list) if (value === undefined) t.objectStore(table).delete(key); else t.objectStore(table).put(value, key);
    t.commit?.();
    return over;
  }

  /** Saves [key, value] pairs, or deletes a key when its value is undefined. Fails if they could not be saved. */
  async function put(table, changes) {
    const mine = tables.get(table);
    if (mine) for (const [key, value] of changes) if (value === undefined) mine.delete(key); else mine.set(key, value);
    const list = changes.map(([key, value]) => [table, key, value]);
    // What failed before goes along, now that there may be room again.
    const again = [...owed.values()].filter(([t, key]) => !(t === table && changes.some(([k]) => k === key))).map(([t, key]) => [t, key, tables.get(t)?.get(key)]);
    try {
      try { await send([...list, ...again]); } catch (error) {
        if (error?.name !== 'InvalidStateError' && db) throw error;
        await open(); // it was closed in the meantime
        await send([...list, ...again]);
      }
    } catch (error) {
      if (mine) for (const [, key] of list) owed.set(`${table}/${key}`, [table, key]);
      throw error;
    }
    for (const [t, key] of [...list, ...again]) owed.delete(`${t}/${key}`);
    channel?.postMessage({ table, changes });
    for (const [t, key, value] of again) channel?.postMessage({ table: t, changes: [[key, value]] });
  }

  return {
    /** Reads a whole table and keeps it at hand. After that, table(name) has it without waiting. */
    async use(table) {
      if (tables.has(table)) return tables.get(table);
      if (!db) await open();
      const from = db.transaction(table).objectStore(table);
      const [keys, values] = await Promise.all([answer(from.getAllKeys()), answer(from.getAll())]);
      if (!tables.has(table)) tables.set(table, new Map(keys.map((key, i) => [key, values[i]])));
      return tables.get(table);
    },
    table: (name) => tables.get(name),
    put,
    /** Everything in a table as the storage has it, also what this page never heard of. */
    async saved(table) {
      if (!db) await open();
      return answer(db.transaction(table).objectStore(table).getAll());
    },
    /** One value, straight from the storage. For big things that aren't kept at hand. */
    async one(table, key) {
      if (!db) await open();
      return answer(db.transaction(table).objectStore(table).get(key));
    },
    async keys(table) {
      if (!db) await open();
      return answer(db.transaction(table).objectStore(table).getAllKeys());
    },
    /** Empties a table, also of what there was no room for. */
    async clear(table) { const all = [...new Set([...await this.keys(table), ...tables.get(table)?.keys() ?? []])]; if (all.length) await put(table, all.map((key) => [key, undefined])); },
    /** tell(table, keys): another tab saved something. */
    listen(tell) { listeners.add(tell); return () => listeners.delete(tell); },
    get owes() { return owed.size > 0; },
    /** Tries again to save what could not be saved. */
    retry: () => put('kept', []),
    close() { channel?.close(); db?.close(); },
  };
}
