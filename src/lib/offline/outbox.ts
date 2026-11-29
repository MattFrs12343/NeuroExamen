import { getOfflineDb, reconcilePatientIdInCaches, type OfflineEntity, type OutboxEntry } from './db';

export async function enqueueCreate(
  entity: OfflineEntity,
  url: string,
  body: Record<string, unknown>,
  tempId: string,
): Promise<void> {
  const db = await getOfflineDb();
  const entry: OutboxEntry = { entity, method: 'POST', url, body, recordId: tempId, tempId, createdAt: Date.now() };
  await db.add('outbox', entry);
}

/**
 * Si el registro todavía tiene un `create` pendiente sin sincronizar, la
 * edición se mezcla en el body de ESE create en vez de encolar un PUT
 * aparte — el servidor jamás vio este registro, así que no hay nada que
 * actualizar ahí todavía; cuando el create finalmente se mande, ya va con
 * los últimos cambios.
 */
export async function enqueueUpdate(
  entity: OfflineEntity,
  url: string,
  body: Record<string, unknown>,
  recordId: string,
): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction('outbox', 'readwrite');
  const all = (await tx.store.getAll()) as OutboxEntry[];
  const pendingCreate = all.find((e) => e.entity === entity && e.recordId === recordId && e.method === 'POST');
  if (pendingCreate) {
    pendingCreate.body = { ...(pendingCreate.body ?? {}), ...body };
    await tx.store.put(pendingCreate);
  } else {
    const entry: OutboxEntry = { entity, method: 'PUT', url, body, recordId, createdAt: Date.now() };
    await tx.store.put(entry);
  }
  await tx.done;
}

/**
 * Si el registro todavía no existe en el servidor (create pendiente), la
 * baja simplemente vacía la cola para ese id — nunca hubo nada que borrar
 * del lado del servidor. Si ya existe, descarta cualquier update encolado
 * (quedaría sin sentido) y encola el delete real.
 */
export async function enqueueDelete(entity: OfflineEntity, url: string, recordId: string): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction('outbox', 'readwrite');
  const all = (await tx.store.getAll()) as OutboxEntry[];
  const relevant = all.filter((e) => e.entity === entity && e.recordId === recordId);
  const pendingCreate = relevant.find((e) => e.method === 'POST');
  if (pendingCreate) {
    for (const e of relevant) await tx.store.delete(e.seq!);
  } else {
    for (const e of relevant.filter((e) => e.method === 'PUT')) await tx.store.delete(e.seq!);
    const entry: OutboxEntry = { entity, method: 'DELETE', url, recordId, createdAt: Date.now() };
    await tx.store.put(entry);
  }
  await tx.done;
}

export async function getAllPending(): Promise<OutboxEntry[]> {
  const db = await getOfflineDb();
  const all = (await db.getAll('outbox')) as OutboxEntry[];
  return all.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

export async function removeEntry(seq: number): Promise<void> {
  const db = await getOfflineDb();
  await db.delete('outbox', seq);
}

export async function countPending(): Promise<number> {
  const db = await getOfflineDb();
  return db.count('outbox');
}

/** Reescribe en la cola cualquier mutación que todavía apunte al id temporal de un paciente creado offline. */
export async function reconcilePatientId(tempId: string, realId: string): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction('outbox', 'readwrite');
  const all = (await tx.store.getAll()) as OutboxEntry[];
  for (const entry of all) {
    if (entry.body && entry.body.patientId === tempId) {
      await tx.store.put({ ...entry, body: { ...entry.body, patientId: realId } });
    }
  }
  await tx.done;
  await reconcilePatientIdInCaches(tempId, realId);
}
