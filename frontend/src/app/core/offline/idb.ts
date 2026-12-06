/**
 * Minimal promise wrapper around IndexedDB (the browser's built-in database).
 * We use it instead of localStorage because it survives reloads, holds megabytes, and can store
 * Blobs – so a queued report keeps its photos and signature until it is sent.
 */
const DB_NAME = 'fieldforce';
const DB_VERSION = 1;
export const OUTBOX_STORE = 'outbox';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const store = db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, mode);
    const req = fn(tx.objectStore(OUTBOX_STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export const idb = {
  put: <T>(value: T) => run('readwrite', (s) => s.put(value)),
  delete: (key: string) => run('readwrite', (s) => s.delete(key)),
  /** All items, oldest first (FIFO order matters: "start" must reach the server before "complete"). */
  all: <T>() => run<T[]>('readonly', (s) => s.index('createdAt').getAll() as IDBRequest<T[]>),
};
