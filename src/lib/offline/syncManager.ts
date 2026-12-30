import { renameCachedRecordId, putCachedRecord, deleteCachedRecord, markCachedRecordStatus } from './db';
import { countPending, getAllPending, removeEntry, reconcilePatientId } from './outbox';

const getToken = () => localStorage.getItem('neuro_token') || '';
const authHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${getToken()}`,
});

let draining = false;

/**
 * Vacía la cola en orden FIFO.
 *
 * Importante: un `fetch` que SÍ vuelve con una respuesta (no tira
 * excepción) puede igual significar "todavía no hay red de verdad" — un
 * 401/403 porque el token quedó vencido mientras estaba offline, o un 5xx
 * porque el servidor tuvo un problema pasajero. Descartar la entrada en
 * esos casos borraba el registro del paciente/pedido/etc. para siempre sin
 * avisar a nadie (bug real reportado por el Dr.: "agrego un paciente y no
 * se guarda"). Solo un 4xx que no sea 401/403 es un rechazo de verdad del
 * servidor sobre ESTE payload — ahí sí no tiene sentido reintentar, pero
 * en vez de borrar en silencio se marca `_syncStatus: 'error'` para que la
 * UI (SyncBadge) lo muestre. Para 401/403/5xx/sin red, se corta el drenado
 * entero: lo que falta se reintenta en el próximo ciclo, en el mismo orden.
 *
 * Se relee `getAllPending()` en CADA vuelta (no una foto única al
 * principio): un paciente creado offline junto con, por ej., un Pedido en
 * la misma sesión encola los dos — el Pedido todavía con el id temporal
 * del paciente en el body. Si se reconcilia el id real del paciente
 * (`reconcilePatientId`, al procesar esa primera entrada) pero el loop
 * sigue iterando sobre el array ya leído al principio, la entrada del
 * Pedido se manda igual con el id temporal viejo — el servidor la
 * rechaza (id de paciente inexistente) y, antes de este fix, quedaba
 * perdida. Confirmado en vivo: reproducía un 500 real al reconectar.
 */
export async function drainOutbox(onPatientsChanged?: () => void): Promise<void> {
  if (draining) return;
  draining = true;
  let patientsChanged = false;
  try {
    for (;;) {
      const pending = await getAllPending();
      if (!pending.length) break;
      const entry = pending[0];

      let res: Response;
      try {
        res = await fetch(entry.url, {
          method: entry.method,
          headers: authHeaders(),
          body: entry.method === 'DELETE' ? undefined : JSON.stringify(entry.body ?? {}),
        });
      } catch {
        break;
      }

      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status >= 500) break;
        await markCachedRecordStatus(entry.entity, entry.recordId, 'error');
        await removeEntry(entry.seq!);
        continue;
      }

      if (entry.method === 'POST' && entry.tempId) {
        const data = await res.json();
        await renameCachedRecordId(entry.entity, entry.tempId, data);
        if (entry.entity === 'patients') {
          await reconcilePatientId(entry.tempId, data.id);
        }
      } else if (entry.method === 'PUT') {
        const data = await res.json().catch(() => null);
        if (data) await putCachedRecord(entry.entity, data, 'synced');
      } else if (entry.method === 'DELETE') {
        await deleteCachedRecord(entry.entity, entry.recordId);
      }
      await removeEntry(entry.seq!);
      if (entry.entity === 'patients') patientsChanged = true;
    }
  } finally {
    draining = false;
    if (patientsChanged) onPatientsChanged?.();
  }
}

/**
 * `navigator.onLine`/el evento `online` solo reflejan que hay una interfaz
 * de red activa (ej. conectado a un wifi sin internet real) — por eso se
 * prueba contra un endpoint real (`/auth/me`, siempre disponible) antes de
 * asumir que ya se puede sincronizar.
 */
async function probeServerReachable(apiBase: string): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(`${apiBase}/auth/me`, {
      headers: authHeaders(),
      cache: 'no-store',
    });
    return res.status !== 0;
  } catch {
    return false;
  }
}

export function startSyncManager(apiBase: string, onSyncingChange?: (syncing: boolean) => void, onPatientsChanged?: () => void): () => void {
  let ticking = false;
  const tick = async () => {
    if (ticking || !getToken()) return;
    ticking = true;
    try {
      if (!await countPending() || !await probeServerReachable(apiBase)) return;
      onSyncingChange?.(true);
      try {
        await drainOutbox(onPatientsChanged);
      } finally {
        onSyncingChange?.(false);
      }
    } finally {
      ticking = false;
    }
  };

  window.addEventListener('online', tick);
  window.addEventListener('focus', tick);
  const intervalId = window.setInterval(tick, 30000);
  void tick();

  return () => {
    window.removeEventListener('online', tick);
    window.removeEventListener('focus', tick);
    window.clearInterval(intervalId);
  };
}
