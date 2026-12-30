import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePagedDocuments, type FetchDocumentPage } from './usePagedDocuments';

type Row = { id: string; name: string };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('usePagedDocuments', () => {
  it('no muestra la caché local como página online mientras carga', async () => {
    const pending = deferred<unknown>();
    const fetchDocumentPage = vi.fn<FetchDocumentPage>(() => pending.promise);
    const local: Row[] = [{ id: 'old', name: 'Nombre viejo' }];
    const { result } = renderHook(() => usePagedDocuments<Row>({
      kind: 'recetas', page: 1, online: true, localRecords: local,
      normalize: rows => rows, filterLocal: () => true, fetchDocumentPage,
    }));

    expect(result.current.loading).toBe(true);
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(0);

    await act(async () => {
      pending.resolve({ items: [{ id: 'new', name: 'Nombre nuevo' }], total: 1, page: 1 });
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([{ id: 'new', name: 'Nombre nuevo' }]);
  });

  it('usa la caché local sin conexión', () => {
    const fetchDocumentPage = vi.fn<FetchDocumentPage>();
    const local: Row[] = [{ id: 'cached', name: 'Sin conexión' }];
    const { result } = renderHook(() => usePagedDocuments<Row>({
      kind: 'recetas', page: 1, online: false, localRecords: local,
      normalize: rows => rows, filterLocal: () => true, fetchDocumentPage,
    }));

    expect(result.current.loading).toBe(false);
    expect(result.current.items).toEqual(local);
    expect(result.current.total).toBe(1);
    expect(fetchDocumentPage).not.toHaveBeenCalled();
  });

  it('al refrescar la misma consulta conserva la página del servidor vigente', async () => {
    const second = deferred<unknown>();
    const fetchDocumentPage = vi.fn<FetchDocumentPage>()
      .mockResolvedValueOnce({ items: [{ id: 'a', name: 'Primera' }], total: 1, page: 1 })
      .mockImplementationOnce(() => second.promise);
    const local: Row[] = [{ id: 'old', name: 'Vieja' }];
    const { result, rerender } = renderHook(
      ({ refreshKey }) => usePagedDocuments<Row>({
        kind: 'recetas', page: 1, online: true, localRecords: local, refreshKey,
        normalize: rows => rows, filterLocal: () => true, fetchDocumentPage,
      }),
      { initialProps: { refreshKey: 1 } },
    );

    await waitFor(() => expect(result.current.items[0]?.id).toBe('a'));
    rerender({ refreshKey: 2 });
    expect(result.current.loading).toBe(false);
    expect(result.current.items).toEqual([{ id: 'a', name: 'Primera' }]);

    await act(async () => {
      second.resolve({ items: [{ id: 'b', name: 'Segunda' }], total: 1, page: 1 });
    });
    await waitFor(() => expect(result.current.items[0]?.id).toBe('b'));
  });

  it('si falla online no expone caché local desactualizada', async () => {
    const fetchDocumentPage = vi.fn<FetchDocumentPage>().mockRejectedValue(new Error('red'));
    const local: Row[] = [{ id: 'old', name: 'Vieja' }];
    const { result } = renderHook(() => usePagedDocuments<Row>({
      kind: 'recetas', page: 1, online: true, localRecords: local,
      normalize: rows => rows, filterLocal: () => true, fetchDocumentPage,
    }));

    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.loading).toBe(false);
    expect(result.current.items).toEqual([]);
  });
});
