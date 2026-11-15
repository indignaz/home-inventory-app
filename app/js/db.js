// Everything is stored on the device in IndexedDB. No server.
//
// Stores:
//   items   {id, name, placeId, estimate, keep, value, bought, notes, thumb, checks[], createdAt, lastUsedAt}
//   places  {id, name, room, freq}
//   photos  {id (= item id), photo, receipt}   full-size images, kept apart so lists stay light
//   meta    {key, value}                       lastReviewAt, reviewDraft, lastBackupAt

const NAME = 'home-inventory';
const VERSION = 1;
let opening;

function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore('items', { keyPath: 'id' });
        d.createObjectStore('places', { keyPath: 'id' });
        d.createObjectStore('photos', { keyPath: 'id' });
        d.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return opening;
}

function run(store, mode, fn) {
  return open().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    let out;
    const req = fn(t.objectStore(store));
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => resolve(out);
    t.onerror = t.onabort = () => reject(t.error);
  }));
}

export const db = {
  all: (store) => run(store, 'readonly', (s) => s.getAll()),
  get: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  put: (store, value) => run(store, 'readwrite', (s) => s.put(value)),
  del: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
  clear: (store) => run(store, 'readwrite', (s) => s.clear()),
  bulkPut: (store, values) => run(store, 'readwrite', (s) => { values.forEach((v) => s.put(v)); }),
};

export async function getMeta(key) {
  const row = await db.get('meta', key);
  return row ? row.value : undefined;
}

export const setMeta = (key, value) => db.put('meta', { key, value });

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
