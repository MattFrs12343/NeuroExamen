import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PrintRecetaEspecialTemplate } from './PrintRecetaEspecialTemplate';
import type { RecetaEspecial } from '../types';

const mock = vi.hoisted(() => {
  const baseReceta: RecetaEspecial = {
    id: 'RCE-2026-0001',
    anvisaNumero: '2611.6-35.000032001',
    patientId: 'p1',
    patientName: 'JUAN PEREZ',
    patientIdentityCard: '123.456.789-00',
    patientAddress: 'Calle Falsa 123',
    medicationName: 'Ritalina',
    createdBy: 'Dr. Test',
  };
  return {
    receta: { ...baseReceta } as RecetaEspecial | null,
    copies: 1,
    baseReceta,
  };
});

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    selectedRecetaEspecialForPrint: mock.receta,
    recetaPrintCopies: mock.copies,
  }),
}));

const renderPrint = () => render(<PrintRecetaEspecialTemplate />);

describe('PrintRecetaEspecialTemplate — vías de impresión', () => {
  it('renderiza 1 hoja cuando recetaPrintCopies es 1', () => {
    mock.copies = 1;
    renderPrint();
    expect(screen.getAllByText('RECEITA DE CONTROLE ESPECIAL').length).toBe(1);
  });

  it('renderiza 2 hojas cuando recetaPrintCopies es 2', () => {
    mock.copies = 2;
    renderPrint();
    expect(screen.getAllByText('RECEITA DE CONTROLE ESPECIAL').length).toBe(2);
  });

  it('conserva el membrete y la dirección en las dos vías si el logo no está disponible', () => {
    mock.copies = 2;
    mock.receta = { ...mock.baseReceta, clinicName: 'Clínica de Teste', clinicAddress: 'Rua São José' };
    try {
      renderPrint();
      expect(screen.getAllByText('CLÍNICA DE TESTE')).toHaveLength(2);
      expect(screen.getAllByText('RUA SÃO JOSÉ')).toHaveLength(2);
      expect(screen.getAllByText('RITALINA')).toHaveLength(2);
    } finally {
      mock.receta = { ...mock.baseReceta };
    }
  });

  it('no renderiza nada si no hay receita seleccionada', () => {
    mock.receta = null;
    const { container } = renderPrint();
    expect(container).toBeEmptyDOMElement();
    mock.receta = { ...mock.baseReceta };
  });
});
