import { useEffect, useRef, useState } from 'react';

export type FetchDocumentPage = (kind: string, params: URLSearchParams, signal: AbortSignal) => Promise<unknown>;

export interface PagedDocumentsResult<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  loading: boolean;
  failed: boolean;
  retry: () => void;
}

interface Options<T> {
  /** Endpoint sin /api — ej. 'laudos', 'recetas', 'encaminhamentos'. */
  kind: string;
  page: number;
  pageSize?: number;
  /** Filtros aplicados que viajan como query string al backend. */
  params?: Record<string, string | undefined | null>;
  online: boolean;
  enabled?: boolean;
  /** Lista ya cacheada en AppContext (solo modo offline). */
  localRecords: T[];
  normalize: (rows: any[]) => T[];
  filterLocal: (row: T) => boolean;
  sortLocal?: (a: T, b: T) => number;
  fetchDocumentPage: FetchDocumentPage;
  /** Cambia para forzar recarga (ej. tras borrar o al terminar un sync). */
  refreshKey?: string | number | boolean;
}

/**
 * Listado con paginación en servidor (LIMIT/OFFSET) compatible con:
 *  - backend nuevo: `{ items, total, page, pageSize, totalPages }`.
 *  - backend viejo: array plano (se filtra/ordena/pagina en el cliente,
 *    igual que antes de la migración).
 *  - offline: usa `localRecords` (caché IndexedDB de AppContext).
 *
 * Online nunca muestra `localRecords` como si fueran la página actual: la
 * caché local puede estar desactualizada (nombres, creadores, claves viejas)
 * respecto del servidor y produciría un salto visible al llegar la respuesta.
 * Mientras carga una consulta nueva devuelve la lista vacía en estado
 * `loading`; si solo se refresca la misma consulta conserva la última página
 * del servidor para evitar parpadeos. Los handlers no se guardan en las
 * dependencias del efecto para evitar refetch infinito por closures nuevas.
 */
export function usePagedDocuments<T extends { id: string }>(options: Options<T>): PagedDocumentsResult<T> {
  const { kind, page, pageSize = 15, params, online, enabled = true, localRecords, fetchDocumentPage, refreshKey } = options;
  const handlers = useRef({
    normalize: options.normalize,
    filterLocal: options.filterLocal,
    sortLocal: options.sortLocal,
  });
  handlers.current = {
    normalize: options.normalize,
    filterLocal: options.filterLocal,
    sortLocal: options.sortLocal,
  };

  const search = new URLSearchParams();
  search.set('page', String(page));
  search.set('pageSize', String(pageSize));
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  }
  const query = search.toString();
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(value => value + 1);
  const queryKey = `${kind}?${query}`;
  const requestKey = `${queryKey}|${refreshKey ?? ''}|${attempt}`;

  const [result, setResult] = useState<{
    queryKey: string;
    key: string;
    items: T[];
    total: number;
    page: number;
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    if (!online || !enabled) return;
    const controller = new AbortController();
    void fetchDocumentPage(kind, new URLSearchParams(query), controller.signal).then(
      payload => {
        if (controller.signal.aborted) return;
        if (Array.isArray(payload)) {
          // Backend sin paginación: mismo filtrado/orden/paginado local.
          const rows = handlers.current.normalize(payload).filter(handlers.current.filterLocal);
          if (handlers.current.sortLocal) rows.sort(handlers.current.sortLocal);
          const total = rows.length;
          const totalPages = Math.max(1, Math.ceil(total / pageSize));
          const safePage = Math.min(page, totalPages);
          setResult({
            queryKey,
            key: requestKey,
            items: rows.slice((safePage - 1) * pageSize, safePage * pageSize),
            total,
            page: safePage,
            failed: false,
          });
          return;
        }
        const body = (payload ?? {}) as { items?: unknown[]; total?: number; page?: number };
        if (!Array.isArray(body.items)) throw new Error('Invalid document page');
        const rows = handlers.current.normalize(body.items);
        const total = typeof body.total === 'number' ? body.total : rows.length;
        const safePage = typeof body.page === 'number' && body.page > 0 ? body.page : page;
        setResult({ queryKey, key: requestKey, items: rows, total, page: safePage, failed: false });
      },
    ).catch(() => {
      if (!controller.signal.aborted) {
        setResult({ queryKey, key: requestKey, items: [], total: 0, page: 1, failed: true });
      }
    });
    return () => controller.abort();
  }, [online, enabled, fetchDocumentPage, kind, query, queryKey, requestKey, page, pageSize]);

  // La caché local se usa únicamente sin conexión.
  const localFiltered = localRecords.filter(options.filterLocal);
  if (options.sortLocal) localFiltered.sort(options.sortLocal);
  const localTotal = localFiltered.length;
  const localTotalPages = Math.max(1, Math.ceil(localTotal / pageSize));
  const localPage = Math.min(page, localTotalPages);
  const localItems = localFiltered.slice((localPage - 1) * pageSize, localPage * pageSize);

  if (!online) {
    return { items: localItems, total: localTotal, page: localPage, totalPages: localTotalPages, loading: false, failed: false, retry };
  }

  const current = result?.key === requestKey ? result : null;
  if (current?.failed) {
    return {
      items: [],
      total: 0,
      page: current.page,
      totalPages: 1,
      loading: false,
      failed: true,
      retry,
    };
  }
  if (current) {
    return {
      items: current.items,
      total: current.total,
      page: current.page,
      totalPages: Math.max(1, Math.ceil(current.total / pageSize)),
      loading: false,
      failed: false,
      retry,
    };
  }
  // Refresco de la misma consulta (sync, revisión, etc.): mantener la última
  // página del servidor mientras llega la nueva, sin volver a la caché local.
  const previous = result?.queryKey === queryKey && !result.failed ? result : null;
  if (previous) {
    return {
      items: previous.items,
      total: previous.total,
      page: previous.page,
      totalPages: Math.max(1, Math.ceil(previous.total / pageSize)),
      loading: false,
      failed: false,
      retry,
    };
  }
  return {
    items: [],
    total: 0,
    page,
    totalPages: 1,
    loading: true,
    failed: false,
    retry,
  };
}
