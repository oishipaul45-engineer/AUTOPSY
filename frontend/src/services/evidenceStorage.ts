import type { EvidenceRecord } from "./evidenceTypes";

const DATABASE = "autopsy-research";
const VERSION = 1;
const STORE = "evidence";

let connection: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {

  if (connection) return connection;

  connection = new Promise<IDBDatabase>(
    (resolve, reject) => {

      const request = indexedDB.open(
        DATABASE, VERSION
      );

      request.onupgradeneeded = () => {

        const db = request.result;

        if (!db.objectStoreNames.contains(STORE)) {

          const store = db.createObjectStore(
            STORE,
            { keyPath: "id" }
          );

          store.createIndex(
            "fingerprint",
            "fingerprint",
            { unique: true }
          );

          store.createIndex(
            "type", "type"
          );

          store.createIndex(
            "importedAt", "importedAt"
          );
        }
      };

      request.onsuccess = () => {

        const db = request.result;

        db.onversionchange = () => {
          db.close();
          connection = null;
        };

        resolve(db);
      };

      request.onerror = () => {
        reject(request.error);
      };

      request.onblocked = () => {
        reject(new Error(
          "Database upgrade blocked by another tab."
        ));
      };

    }
  ).catch(error => {
    connection = null;
    throw error;
  });

  return connection;
}

export async function readEvidence():
  Promise<EvidenceRecord[]> {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const tx = db.transaction(
      STORE, "readonly"
    );

    const request = tx
      .objectStore(STORE)
      .getAll();

    request.onsuccess = () => {
      resolve(request.result as EvidenceRecord[]);
    };

    request.onerror = () => {
      reject(request.error);
    };

    tx.onabort = () => reject(tx.error);
  });
}

export async function saveEvidence(
  record: EvidenceRecord
): Promise<void> {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const tx = db.transaction(
      STORE, "readwrite"
    );

    tx.objectStore(STORE).add(record);

    tx.oncomplete = () => resolve();

    tx.onerror = () => reject(tx.error);

    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteEvidence(
  id: string
): Promise<void> {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const tx = db.transaction(
      STORE, "readwrite"
    );

    tx.objectStore(STORE).delete(id);

    tx.oncomplete = () => resolve();

    tx.onerror = () => reject(tx.error);

    tx.onabort = () => reject(tx.error);
  });
}

export async function clearEvidence():
  Promise<void> {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const tx = db.transaction(
      STORE, "readwrite"
    );

    tx.objectStore(STORE).clear();

    tx.oncomplete = () => resolve();

    tx.onerror = () => reject(tx.error);

    tx.onabort = () => reject(tx.error);
  });
}
