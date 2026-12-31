// The browser's bigger storage for the tests: as much of IndexedDB as Araw uses. Set `full` and nothing more fits.
export function pretendIndexedDB() {
  const tables = new Map();
  const later = (run) => queueMicrotask(run);
  const settle = (result) => { const ask = { result }; later(() => ask.onsuccess?.()); return ask; };
  const box = { full: false, refuses: false, tables, opened: 0 };
  function transaction() {
    const undo = [];
    const t = { error: null, commit() {}, abort() {} };
    const store = (name) => {
      const table = tables.get(name);
      const change = (key, run) => { const had = table.has(key); const old = table.get(key); undo.push(() => (had ? table.set(key, old) : table.delete(key))); run(); };
      return {
        put: (value, key) => change(key, () => table.set(key, structuredClone(value))),
        delete: (key) => change(key, () => table.delete(key)),
        get: (key) => settle(structuredClone(table.get(key))),
        getAll: () => settle(structuredClone([...table.values()])),
        getAllKeys: () => settle([...table.keys()]),
      };
    };
    t.objectStore = store;
    setImmediate(() => {
      if (box.full && undo.length) { for (const back of undo.reverse()) back(); t.error = new DOMException('full', 'QuotaExceededError'); t.onabort?.(); } else t.oncomplete?.();
    });
    return t;
  }
  box.open = () => {
    box.opened++;
    const ask = {};
    const db = { closed: false, objectStoreNames: { contains: (name) => tables.has(name) }, createObjectStore: (name) => tables.set(name, new Map()), close() { this.closed = true; }, transaction() { if (this.closed) throw new DOMException('closed', 'InvalidStateError'); return transaction(); } };
    later(() => {
      if (box.refuses) { ask.error = new DOMException('no', 'SecurityError'); return ask.onerror(); }
      ask.result = db;
      box.db = db;
      if (!tables.size) ask.onupgradeneeded();
      ask.onsuccess();
    });
    return ask;
  };
  return box;
}

/** The small storage. It is full after `room` characters. */
export function pretendLocalStorage(room = Infinity) {
  const kept = new Map();
  const size = () => [...kept].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  return {
    kept, room,
    get length() { return kept.size; },
    getItem: (key) => kept.get(key) ?? null,
    setItem(key, value) { if (size() - (kept.get(key)?.length ?? -key.length) + String(value).length > this.room) throw new DOMException('full', 'QuotaExceededError'); kept.set(key, String(value)); },
    removeItem: (key) => { kept.delete(key); },
  };
}

/** Puts things on globalThis for one test. */
export function given(t, things) {
  for (const [name, value] of Object.entries(things)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
}
