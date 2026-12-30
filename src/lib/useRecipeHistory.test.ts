import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRecipeHistory } from './useRecipeHistory';

type Row = { id: string; patientId: string; _syncStatus?: string };

describe('useRecipeHistory', () => {
  it('descarta las filas del servidor que pertenecen a otro paciente', async () => {
    const fetchHistory = vi.fn(async () => [
      { id: 'r1', patientId: 'p1' },
      { id: 'r2', patientId: 'p2' },
    ] as Row[]);
    const { result } = renderHook(() => useRecipeHistory('p1', [], true, fetchHistory));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map(row => row.id)).toEqual(['r1']);
  });

  it('retoma los documentos guardados al perder la conexión y conserva los pendientes', async () => {
    const fetchHistory = vi.fn(async () => [{ id: 'server', patientId: 'p1' }] as Row[]);
    const cached: Row[] = [
      { id: 'server', patientId: 'p1' },
      { id: 'pending', patientId: 'p1', _syncStatus: 'pending' },
      { id: 'other', patientId: 'p2' },
    ];
    const { result, rerender } = renderHook(({ online }) => useRecipeHistory('p1', cached, online, fetchHistory), {
      initialProps: { online: true },
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map(row => row.id)).toEqual(['server', 'pending']);
    rerender({ online: false });
    expect(result.current.rows.map(row => row.id)).toEqual(['server', 'pending']);
    expect(fetchHistory).toHaveBeenCalledTimes(1);
  });


  it('no muestra la caché local como historial online mientras carga', async () => {
    let resolve!: (rows: Row[]) => void;
    const fetchHistory = vi.fn(() => new Promise<Row[]>(res => { resolve = res; }));
    const cached: Row[] = [{ id: 'cached', patientId: 'p1' }];
    const { result } = renderHook(() => useRecipeHistory('p1', cached, true, fetchHistory));

    expect(result.current.loading).toBe(true);
    expect(result.current.rows).toEqual([]);

    resolve([{ id: 'server', patientId: 'p1' }]);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map(row => row.id)).toEqual(['server']);
  });

  it('si falla online no muestra documentos cacheados como respuesta vigente', async () => {
    const fetchHistory = vi.fn(async () => { throw new Error('red'); });
    const cached: Row[] = [{ id: 'cached', patientId: 'p1' }];
    const { result } = renderHook(() => useRecipeHistory('p1', cached, true, fetchHistory));

    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.rows).toEqual([]);
  });

  it('no solicita un historial hasta que se selecciona un paciente', async () => {
    const fetchHistory = vi.fn(async () => [{ id: 'r1', patientId: 'p1' }] as Row[]);
    const { result, rerender } = renderHook(
      ({ id }: { id?: string }) => useRecipeHistory(id, [], true, fetchHistory),
      { initialProps: { id: undefined } as { id?: string } },
    );
    expect(fetchHistory).not.toHaveBeenCalled();
    rerender({ id: 'p1' });
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(fetchHistory).toHaveBeenCalledTimes(1);
  });
});
