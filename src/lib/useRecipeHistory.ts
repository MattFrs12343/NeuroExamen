import { useEffect, useState } from 'react';

export function useRecipeHistory<T extends { id: string; patientId?: string | null; _syncStatus?: string }>(
  patientId: string | undefined,
  localRecords: T[],
  online: boolean,
  fetchHistory: (id: string, signal: AbortSignal) => Promise<T[]>,
  options?: { matches?: (record: T) => boolean; syncVersion?: number },
) {
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: T[]; failed: boolean } | null>(null);
  const key = `${patientId}:${request}:${options?.syncVersion ?? 0}`;
  const matches = options?.matches ?? ((item: T) => item.patientId === patientId);
  useEffect(() => {
    if (!patientId || !online) return;
    const controller = new AbortController();
    void fetchHistory(patientId, controller.signal).then(
      rows => { if (!controller.signal.aborted) setResult({ key, rows, failed: false }); },
      () => { if (!controller.signal.aborted) setResult({ key, rows: [], failed: true }); },
    );
    return () => controller.abort();
  }, [patientId, online, fetchHistory, key]);

  const current = result?.key === key ? result : null;
  const local = patientId ? localRecords.filter(matches) : [];
  const pending = local.filter(item => item._syncStatus === 'pending');
  const pendingIds = new Set(pending.map(item => item.id));
  // El servidor puede devolver el listado completo si ignora el filtro
  // ?patientId= (backend viejo). Se filtra también acá por seguridad para que
  // el historial nunca mezcle documentos de otros pacientes.
  const serverRows = (current?.rows ?? [])
    .filter(item => matches(item) && !pendingIds.has(item.id));
  return {
    rows: online && current && !current.failed ? [...serverRows, ...pending] : local,
    loading: !!patientId && online && !current,
    failed: !!patientId && online && current?.failed,
    retry: () => setRequest(value => value + 1),
  };
}
