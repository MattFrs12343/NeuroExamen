import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getOfflineDb } from './db';
import { enqueueCreate, enqueueUpdate, enqueueDelete, getAllPending, reconcilePatientId } from './outbox';

beforeEach(async () => {
  const db = await getOfflineDb();
  await db.clear('outbox');
  await db.clear('patients');
  await db.clear('orders');
});

describe('enqueueCreate', () => {
  it('encola un create con el tempId como recordId', async () => {
    await enqueueCreate('patients', 'http://api/patients', { name: 'Ana' }, 'temp-1');
    const pending = await getAllPending();
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ entity: 'patients', method: 'POST', recordId: 'temp-1', tempId: 'temp-1' });
  });
});

describe('enqueueUpdate', () => {
  it('mezcla la edición en el create pendiente en vez de agregar un PUT aparte', async () => {
    await enqueueCreate('patients', 'http://api/patients', { name: 'Ana', age: 30 }, 'temp-1');
    await enqueueUpdate('patients', 'http://api/patients/temp-1', { name: 'Ana Maria' }, 'temp-1');

    const pending = await getAllPending();
    expect(pending).toHaveLength(1);
    expect(pending[0].method).toBe('POST');
    expect(pending[0].body).toEqual({ name: 'Ana Maria', age: 30 });
  });

  it('encola un PUT nuevo cuando el registro ya existe en el servidor', async () => {
    await enqueueUpdate('patients', 'http://api/patients/real-1', { name: 'Beto' }, 'real-1');
    const pending = await getAllPending();
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ entity: 'patients', method: 'PUT', recordId: 'real-1' });
  });
});

describe('enqueueDelete', () => {
  it('si el create todavía no se sincronizó, borrar vacía la cola sin mandar nada al servidor', async () => {
    await enqueueCreate('orders', 'http://api/orders', { patientId: 'p1' }, 'temp-2');
    await enqueueDelete('orders', 'http://api/orders/temp-2', 'temp-2');

    expect(await getAllPending()).toHaveLength(0);
  });

  it('si el registro ya existe, descarta el PUT pendiente y encola el DELETE real', async () => {
    await enqueueUpdate('orders', 'http://api/orders/real-2', { status: 'Concluido' }, 'real-2');
    await enqueueDelete('orders', 'http://api/orders/real-2', 'real-2');

    const pending = await getAllPending();
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ method: 'DELETE', recordId: 'real-2' });
  });
});

describe('getAllPending', () => {
  it('devuelve las mutaciones en orden FIFO (orden de inserción)', async () => {
    await enqueueCreate('patients', 'http://api/patients', { name: 'Uno' }, 'temp-a');
    await enqueueCreate('orders', 'http://api/orders', { patientId: 'temp-a' }, 'temp-b');
    await enqueueUpdate('patients', 'http://api/patients/real-x', { name: 'Tres' }, 'real-x');

    const pending = await getAllPending();
    expect(pending.map((e) => e.recordId)).toEqual(['temp-a', 'temp-b', 'real-x']);
  });
});

describe('reconcilePatientId', () => {
  it('reescribe el patientId temporal en las mutaciones ya encoladas que lo referencian', async () => {
    await enqueueCreate('patients', 'http://api/patients', { name: 'Ana' }, 'temp-p1');
    await enqueueCreate('orders', 'http://api/orders', { patientId: 'temp-p1', date: '2026-01-01' }, 'temp-o1');

    await reconcilePatientId('temp-p1', 'real-p1');

    const pending = await getAllPending();
    const orderEntry = pending.find((e) => e.entity === 'orders');
    expect(orderEntry?.body?.patientId).toBe('real-p1');
  });

  it('no toca mutaciones de otras entidades que no referencian ese patientId', async () => {
    await enqueueCreate('orders', 'http://api/orders', { patientId: 'temp-other' }, 'temp-o2');
    await reconcilePatientId('temp-p1', 'real-p1');

    const pending = await getAllPending();
    expect(pending[0].body?.patientId).toBe('temp-other');
  });
});
