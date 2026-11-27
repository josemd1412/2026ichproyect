import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { QueueItem, QueueStorage } from './types';

export const OFFLINE_DB_NAME = 'safemine-offline';
export const OFFLINE_DB_VERSION = 1;
export const QUEUE_STORE = 'cola';

interface OfflineDb extends DBSchema {
  cola: { key: string; value: QueueItem };
}

/**
 * Cola en IndexedDB (con `idb`). Sobrevive a cerrar la app y a reiniciar el celular.
 * Si IndexedDB no se puede abrir (modo privado estricto), usa la memoria para no perder el
 * reporte mientras la app siga abierta.
 */
export function createIdbStorage(name = OFFLINE_DB_NAME): QueueStorage {
  let dbPromise: Promise<IDBPDatabase<OfflineDb> | null> | null = null;
  const fallback = createMemoryStorage();

  function db(): Promise<IDBPDatabase<OfflineDb> | null> {
    if (!dbPromise) {
      dbPromise =
        typeof indexedDB === 'undefined'
          ? Promise.resolve(null)
          : openDB<OfflineDb>(name, OFFLINE_DB_VERSION, {
              upgrade(database) {
                if (!database.objectStoreNames.contains(QUEUE_STORE)) {
                  database.createObjectStore(QUEUE_STORE, { keyPath: 'clientId' });
                }
              },
            }).catch(() => null);
    }
    return dbPromise;
  }

  return {
    async getAll() {
      const database = await db();
      return database ? database.getAll(QUEUE_STORE) : fallback.getAll();
    },
    async put(item) {
      const database = await db();
      if (database) await database.put(QUEUE_STORE, item);
      else await fallback.put(item);
    },
    async delete(clientId) {
      const database = await db();
      if (database) await database.delete(QUEUE_STORE, clientId);
      else await fallback.delete(clientId);
    },
  };
}

/** Cola en memoria (respaldo y pruebas). */
export function createMemoryStorage(initial: readonly QueueItem[] = []): QueueStorage {
  const items = new Map<string, QueueItem>(initial.map((i) => [i.clientId, { ...i }]));
  return {
    getAll: async () => [...items.values()].map((i) => ({ ...i })),
    put: async (item) => {
      items.set(item.clientId, { ...item });
    },
    delete: async (clientId) => {
      items.delete(clientId);
    },
  };
}
