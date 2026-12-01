import { currentAccountId } from "./accounts";
import { hasResearchAccess } from "./researchAccess";
import type { EvidenceRecord } from "./evidenceTypes";

// Older, unassigned imports remain in the administrator's local archive.
function databaseName() {
  if (hasResearchAccess()) return "autopsy-research";
  const account = currentAccountId();
  return account ? `autopsy-research-user-${account}` : "autopsy-research-guest";
}
const VERSION = 1;
const STORE = "evidence";

const connections = new Map<string, Promise<IDBDatabase>>();

function openDatabase(): Promise<IDBDatabase> {

  const name = databaseName();
  const existing = connections.get(name);
  if (existing) return existing;

  const connection = new Promise<IDBDatabase>(
    (resolve, reject) => {

      const request = indexedDB.open(
        name, VERSION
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
          connections.delete(name);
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
    connections.delete(name);
    throw error;
  });

  connections.set(name, connection);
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
