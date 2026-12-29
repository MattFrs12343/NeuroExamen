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
});
