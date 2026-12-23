// Everything stays on the phone, in IndexedDB.
const STORES = ['kv', 'sessions', 'photos'];
let opening;

function open() {
  return opening ||= new Promise((resolve, reject) => {
    // The app's first name. Renaming this would lose everyone's saved workouts.
    const req = indexedDB.open('lift-log', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kv');
      req.result.createObjectStore('sessions', { keyPath: 'id' });
      req.result.createObjectStore('photos', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(store, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const getKV = key => run('kv', 'readonly', s => s.get(key));
export const setKV = (key, value) => run('kv', 'readwrite', s => s.put(value, key));
export const getAll = store => run(store, 'readonly', s => s.getAll());
export const put = (store, value) => run(store, 'readwrite', s => s.put(value));
export const remove = (store, id) => run(store, 'readwrite', s => s.delete(id));

// One transaction, so a bad backup file leaves the old data untouched.
export async function replaceAll(data) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    STORES.forEach(n => tx.objectStore(n).clear());
    for (const [key, value] of Object.entries(data.kv)) tx.objectStore('kv').put(value, key);
    data.sessions.forEach(s => tx.objectStore('sessions').put(s));
    data.photos.forEach(p => tx.objectStore('photos').put(p));
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
