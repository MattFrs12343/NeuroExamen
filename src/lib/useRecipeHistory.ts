import { useEffect, useState } from 'react';

export function useRecipeHistory<T extends { id: string; patientId: string; _syncStatus?: string }>(
  patientId: string | undefined,
  localRecords: T[],
  online: boolean,
  fetchHistory: (id: string, signal: AbortSignal) => Promise<T[]>,
) {
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ id: string; rows: T[]; failed: boolean } | null>(null);
  useEffect(() => {
    if (!patientId || !online) return;
    const controller = new AbortController();
    void fetchHistory(patientId, controller.signal).then(
      rows => { if (!controller.signal.aborted) setResult({ id: patientId, rows, failed: false }); },
      () => { if (!controller.signal.aborted) setResult({ id: patientId, rows: [], failed: true }); },
    );
    return () => controller.abort();
  }, [patientId, online, fetchHistory, request, localRecords]);

  const current = result?.id === patientId ? result : null;
  const local = patientId ? localRecords.filter(item => item.patientId === patientId) : [];
  const pending = local.filter(item => item._syncStatus === 'pending');
  const pendingIds = new Set(pending.map(item => item.id));
  // El servidor puede devolver el listado completo si ignora el filtro
  // ?patientId= (backend viejo). Se filtra también acá por seguridad para que
  // el historial nunca mezcle documentos de otros pacientes.
  const serverRows = (current?.rows ?? [])
    .filter(item => item.patientId === patientId && !pendingIds.has(item.id));
  return {
    rows: online ? [...serverRows, ...pending] : local,
    loading: !!patientId && online && !current,
    failed: !!patientId && online && current?.failed,
    retry: () => setRequest(value => value + 1),
  };
}
