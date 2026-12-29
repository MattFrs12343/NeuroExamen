import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { LaudoLetterhead } from './LaudoLetterhead';

describe('LaudoLetterhead', () => {
  it('muestra el logo y la dirección de la clínica', () => {
    const { container } = render(
      <LaudoLetterhead
        clinicName="CLINICA TESTE"
        clinicAddress="Rua Teste, 123"
        logo="data:image/png;base64,logo"
      />,
    );
    expect(container.querySelector('[data-laudo-clinic-logo]')).toHaveAttribute('src', 'data:image/png;base64,logo');
    expect(container.querySelector('[data-laudo-clinic-address]')?.textContent).toBe('RUA TESTE, 123');
  });

  it('sin logo usa el nombre de la clínica como membrete', () => {
    const { container } = render(<LaudoLetterhead clinicName="Clinica Teste" />);
    expect(container.querySelector('[data-laudo-clinic-logo]')).toBeNull();
    expect(container.textContent).toContain('CLINICA TESTE');
  });
});
