import { openDB, type IDBPDatabase } from 'idb';

export const OFFLINE_ENTITIES = [
  'patients', 'orders', 'recetas', 'encaminhamentos',
  'atestados', 'formulaLeites', 'receituarios', 'laudos',
] as const;

export type OfflineEntity = typeof OFFLINE_ENTITIES[number];

export type OutboxMethod = 'POST' | 'PUT' | 'DELETE';

export interface OutboxEntry {
  seq?: number;
  entity: OfflineEntity;
  method: OutboxMethod;
  url: string;
  body?: Record<string, unknown>;
  /** id usado para indexar la caché — real para update/delete, temp-<uuid> para un create todavía no sincronizado. */
  recordId: string;
  /** Solo en un create — permite reconciliar contra el id real que devuelva el servidor. */
  tempId?: string;
  createdAt: number;
}

export type SyncStatus = 'pending' | 'synced' | 'error';

export interface CachedRecord {
  id: string;
  _syncStatus: SyncStatus;
  [key: string]: unknown;
}

const DB_NAME = 'neuroexames-offline';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

export function getOfflineDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        for (const entity of OFFLINE_ENTITIES) {
          if (!db.objectStoreNames.contains(entity)) {
            db.createObjectStore(entity, { keyPath: 'id' });
          }
        }
        if (!db.objectStoreNames.contains('outbox')) {
          db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Reemplaza la lista cacheada de una entidad con la respuesta fresca del
 * servidor, PERO sin tocar los registros `pending` (creados/editados
 * offline y todavía no sincronizados) — si no, un refresh de fondo
 * pisaría la edición offline con la versión vieja que todavía tiene el
 * servidor.
 */
export async function cacheList<T extends { id: string }>(entity: OfflineEntity, records: T[]): Promise<T[]> {
  const db = await getOfflineDb();
  const tx = db.transaction(entity, 'readwrite');
  const existing = (await tx.store.getAll()) as CachedRecord[];
  const pending = existing.filter((r) => r._syncStatus === 'pending');
  const pendingIds = new Set(pending.map((r) => r.id));
  for (const row of existing) {
    if (!pendingIds.has(row.id)) await tx.store.delete(row.id);
  }
  for (const record of records) {
    if (!pendingIds.has(record.id)) {
      await tx.store.put({ ...record, _syncStatus: 'synced' } as CachedRecord);
    }
  }
  await tx.done;
  return [...records.filter((record) => !pendingIds.has(record.id)), ...(pending as unknown as T[])];
}

export async function getCachedList<T>(entity: OfflineEntity): Promise<T[]> {
  const db = await getOfflineDb();
  return db.getAll(entity) as Promise<T[]>;
}

export async function putCachedRecord<T extends { id: string }>(
  entity: OfflineEntity,
  record: T,
  syncStatus: SyncStatus,
): Promise<void> {
  const db = await getOfflineDb();
  await db.put(entity, { ...record, _syncStatus: syncStatus } as CachedRecord);
}

export async function deleteCachedRecord(entity: OfflineEntity, id: string): Promise<void> {
  const db = await getOfflineDb();
  await db.delete(entity, id);
}

/**
 * Marca un registro ya cacheado con un nuevo `_syncStatus` sin tocar el
 * resto de sus campos — usado cuando el servidor rechaza en forma
 * definitiva una mutación encolada (ver syncManager.ts): el registro queda
 * visible como `error` en vez de desaparecer en silencio.
 */
export async function markCachedRecordStatus(
  entity: OfflineEntity,
  id: string,
  status: SyncStatus,
): Promise<void> {
  const db = await getOfflineDb();
  const existing = (await db.get(entity, id)) as CachedRecord | undefined;
  if (existing) await db.put(entity, { ...existing, _syncStatus: status });
}

/** Tras sincronizar un create offline: sacar la fila con el id temporal y guardar la real que devolvió el servidor. */
export async function renameCachedRecordId<T extends { id: string }>(
  entity: OfflineEntity,
  oldId: string,
  newRecord: T,
): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction(entity, 'readwrite');
  await tx.store.delete(oldId);
  await tx.store.put({ ...newRecord, _syncStatus: 'synced' } as CachedRecord);
  await tx.done;
}

/**
 * Patients es la única entidad referenciada por id (`patientId`) desde las
 * otras 7 — al reconciliar un paciente creado offline, hay que reescribir
 * ese campo en cualquier registro cacheado que todavía apunte al id
 * temporal, para que la UI (y el payload que se vaya a mandar después) use
 * el id real.
 */
export async function reconcilePatientIdInCaches(tempId: string, realId: string): Promise<void> {
  const db = await getOfflineDb();
  for (const entity of OFFLINE_ENTITIES) {
    if (entity === 'patients') continue;
    const tx = db.transaction(entity, 'readwrite');
    const rows = (await tx.store.getAll()) as CachedRecord[];
    for (const row of rows) {
      if (row.patientId === tempId) {
        await tx.store.put({ ...row, patientId: realId });
      }
    }
    await tx.done;
  }
}

/** A page or patient history only updates the records it contains. */
export async function cacheDocumentRows<T extends { id: string }>(entity: OfflineEntity, rows: T[]): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction([entity, 'outbox'], 'readwrite');
  const store = tx.objectStore(entity);
  const outbox = (await tx.objectStore('outbox').getAll()) as OutboxEntry[];
  const pending = new Set(outbox.filter(entry => entry.entity === entity).map(entry => entry.recordId));
  for (const row of rows) {
    if (!row?.id || pending.has(row.id)) continue;
    const cached = await store.get(row.id) as CachedRecord | undefined;
    if (cached?._syncStatus === 'pending' || cached?._syncStatus === 'error') continue;
    await store.put({ ...row, _syncStatus: 'synced' });
  }
  await tx.done;
}
