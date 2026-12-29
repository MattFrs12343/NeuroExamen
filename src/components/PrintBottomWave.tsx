import React from 'react';

/** Configuración estándar de la onda al pie de documentos A4 (misma que Receituário). */
export const PRINT_WAVE_VIEWBOX = '0 0 500 44';
export const PRINT_WAVE_PATH = 'M0,14 C70,36 170,4 270,18 C360,30 430,6 500,16 L500,44 L0,44 Z';
export const PRINT_WAVE_HEIGHT = '80px';
/** Espaciado estándar sobre la onda (contenedor previo con marginBottom). */
export const PRINT_WAVE_TOP_SPACING = '40px';

export type PrintWaveStop = { offset: string; color: string };

export interface PrintBottomWaveProps {
  /** ID único del gradiente SVG en el documento. */
  gradientId: string;
  /** Paradas del degradado (mínimo 2). */
  stops: PrintWaveStop[];
  /**
   * Sangrado horizontal para cancelar el padding lateral del contenedor de página.
   * Ej.: receituário (padding 18mm) → '0 -18mm', encaminhamento (padding 20mm) → '0 -20mm'.
   */
  bleedMargin?: string;
  /** Altura renderizada de la onda (por defecto 80px). */
  height?: string;
}

/** Degradado estándar del receituário (paleta de documentación). */
export const RECEITUARIO_WAVE_STOPS: PrintWaveStop[] = [
  { offset: '0%', color: '#4F5A68' },
  { offset: '55%', color: '#1E4A5C' },
  { offset: '100%', color: '#163848' },
];

/**
 * Onda decorativa estándar al pie de una hoja A4.
 * Colocar como ÚLTIMO elemento del contenedor flex de la página (minHeight:297mm, padding-bottom:0)
 * y precederla de un bloque con marginBottom: 40px para que quede anclada al borde inferior,
 * igual que en la vista previa de impresión del receituário.
 */
export const PrintBottomWave: React.FC<PrintBottomWaveProps> = ({
  gradientId,
  stops,
  bleedMargin = '0 -20mm',
  height = PRINT_WAVE_HEIGHT,
}) => (
  <div style={{ margin: bleedMargin }}>
    <svg viewBox={PRINT_WAVE_VIEWBOX} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height }}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
          {stops.map((s, i) => (
            <stop key={i} offset={s.offset} stopColor={s.color} />
          ))}
        </linearGradient>
      </defs>
      <path d={PRINT_WAVE_PATH} fill={`url(#${gradientId})`} />
    </svg>
  </div>
);

