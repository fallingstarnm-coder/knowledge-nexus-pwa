/**
 * Knowledge Nexus — local persistence layer.
 *
 * IndexedDB is wrapped in a small, generic API so domain logic in store.js
 * never touches raw transactions. Every record has an `id` string; timestamps
 * are ISO strings and relationships use foreign-key fields such as projectId
 * and trackId, which keeps the schema ready for future sync or AI adapters.
 */

const DB_NAME = "knowledge-nexus";
const DB_VERSION = 1;

export const STORE_DEFS = {
  projects: {
    indexes: {
      status: { keyPath: "status" },
      updatedAt: { keyPath: "updatedAt" },
    },
  },
  objectives: {
    indexes: {
      projectId: { keyPath: "projectId" },
      done: { keyPath: "done" },
    },
  },
  milestones: {
    indexes: {
      projectId: { keyPath: "projectId" },
      dueDate: { keyPath: "dueDate" },
      status: { keyPath: "status" },
    },
  },
  notes: {
    indexes: {
      type: { keyPath: "type" },
      updatedAt: { keyPath: "updatedAt" },
      projectId: { keyPath: "projectId" },
      tags: { keyPath: "tags", options: { multiEntry: true } },
    },
  },
  tracks: {
    indexes: {
      status: { keyPath: "status" },
      updatedAt: { keyPath: "updatedAt" },
    },
  },
  sessions: {
    indexes: {
      trackId: { keyPath: "trackId" },
      date: { keyPath: "date" },
    },
  },
  lessons: {
    indexes: {
      trackId: { keyPath: "trackId" },
      createdAt: { keyPath: "createdAt" },
    },
  },
  journal: {
    indexes: {
      date: { keyPath: "date" },
      type: { keyPath: "type" },
      projectId: { keyPath: "projectId" },
    },
  },
  snippets: {
    indexes: {
      language: { keyPath: "language" },
      updatedAt: { keyPath: "updatedAt" },
      projectId: { keyPath: "projectId" },
      tags: { keyPath: "tags", options: { multiEntry: true } },
    },
  },
  activity: {
    indexes: {
      createdAt: { keyPath: "createdAt" },
      projectId: { keyPath: "projectId" },
    },
  },
};

export const STORE_NAMES = Object.keys(STORE_DEFS);

let dbPromise = null;

function openDB() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser does not support IndexedDB."));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      const transaction = request.transaction;

      for (const [name, def] of Object.entries(STORE_DEFS)) {
        let store;
        if (!db.objectStoreNames.contains(name)) {
          store = db.createObjectStore(name, { keyPath: "id" });
        } else {
          store = transaction.objectStore(name);
        }

        for (const [indexName, spec] of Object.entries(def.indexes || {})) {
          if (!store.indexNames.contains(indexName)) {
            store.createIndex(indexName, spec.keyPath, spec.options || {});
          }
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Could not open the local database."));
    };

    request.onblocked = () => {
      reject(new Error("The local database is blocked by another open tab. Close other Knowledge Nexus tabs and try again."));
    };
  });

  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Local database request failed."));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Local database transaction failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Local database transaction was aborted."));
  });
}

export async function getAll(storeName) {
  const db = await openDB();
  const transaction = db.transaction(storeName, "readonly");
  const result = await requestResult(transaction.objectStore(storeName).getAll());
  return result || [];
}

export async function get(storeName, id) {
  const db = await openDB();
  const transaction = db.transaction(storeName, "readonly");
  const result = await requestResult(transaction.objectStore(storeName).get(id));
  return result || null;
}

export async function put(storeName, record) {
  const db = await openDB();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(record);
  await transactionDone(transaction);
  return record;
}

export async function putMany(storeName, records) {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const db = await openDB();
  const transaction = db.transaction(storeName, "readwrite");
  const store = transaction.objectStore(storeName);
  for (const record of records) {
    store.put(record);
  }
  await transactionDone(transaction);
  return records.length;
}

export async function deleteRecord(storeName, id) {
  const db = await openDB();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).delete(id);
  await transactionDone(transaction);
}

export async function clearStore(storeName) {
  const db = await openDB();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).clear();
  await transactionDone(transaction);
}

export async function readAllStores() {
  const data = {};
  for (const name of STORE_NAMES) {
    data[name] = await getAll(name);
  }
  return data;
}

/**
 * Import records into every store in a single all-or-nothing transaction.
 * `replace` clears existing records first; otherwise records are upserted by id.
 * Activity records that duplicate an existing id are harmless because ids are
 * stable UUIDs generated at creation time.
 */
export async function writeAllStores(data, { replace = false } = {}) {
  const db = await openDB();
  const transaction = db.transaction(STORE_NAMES, "readwrite");

  for (const name of STORE_NAMES) {
    const store = transaction.objectStore(name);
    if (replace) store.clear();
    const records = Array.isArray(data[name]) ? data[name] : [];
    for (const record of records) {
      if (record && typeof record === "object" && typeof record.id === "string" && record.id) {
        store.put(record);
      }
    }
  }

  await transactionDone(transaction);
}

/**
 * Wipe every domain store. Settings in localStorage are handled separately by
 * the application layer.
 */
export async function clearAllStores() {
  const db = await openDB();
  const transaction = db.transaction(STORE_NAMES, "readwrite");
  for (const name of STORE_NAMES) {
    transaction.objectStore(name).clear();
  }
  await transactionDone(transaction);
}

export { openDB as _openDB };
