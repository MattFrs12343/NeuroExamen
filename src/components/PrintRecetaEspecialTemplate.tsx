import { isClinicaDaCidade } from '../lib/clinic';
import React from 'react';
import { useApp } from '../context/AppContext';
import cerebroLogo from '../assets/cerebro.svg';
import { DOCTOR_CPF } from '../lib/doctor';

// Spec visual system (same base as NeuroIsbe Encaminhamento / Receituário spec):
// A4, Inter, accent #1E4A5C, clean header, structured sections.

const COLORS = {
  accent: '#1E4A5C',
  text: '#141A22',
  secondary: '#4F5A68',
  empty: '#767676',
  fieldLine: '#D5DAE1',
  border: '#E3E7EC',
  highlightBg: '#F4F6F8',
  white: '#FFFFFF',
} as const;

const DOCTOR_NAME_DISPLAY = 'Dr. Juan Marcelo Cabello Merida';
const DOCTOR_SPECIALTIES_LINE = 'Neurologia · Psiquiatria · Neuropediatria · Psiquiatria da Infância e Adolescência';
const DOCTOR_CRM_DISPLAY = 'CRM-SP 161792';
const DOCTOR_CNPJ_DISPLAY = 'CNPJ 23.420.313/0001-02';
const DOCTOR_ADDRESS_DISPLAY = 'Rua Ferreira Penteado, 709, Sala 51 · Cambuí, Campinas - SP · CEP 13010-041';

const MM = (mm: number) => `${mm}mm`;

const BrainLogo: React.FC = () => (
  <img
    src={cerebroLogo}
    alt=""
    style={{ width: MM(16.4), height: MM(14.8), objectFit: 'contain', display: 'block', flexShrink: 0 }}
  />
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: '9pt', fontWeight: 700, color: COLORS.accent, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2, textAlign: 'center' }}>
    {children}
  </div>
);

const Field: React.FC<{ label: string; value?: string | null; span?: number; strong?: boolean }> = ({ label, value, span = 1, strong }) => {
  const isEmpty = value == null || String(value).trim() === '';
  return (
    <div style={{ gridColumn: `span ${span}`, minWidth: 0 }}>
      <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.2 }}>{label}</div>
      <div style={{ height: MM(1.3) }} />
      <div style={{ fontSize: strong ? '11.5pt' : '11.25pt', fontWeight: strong ? 600 : 500, color: isEmpty ? COLORS.empty : COLORS.text, lineHeight: 1.25, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {isEmpty ? '—' : value?.toUpperCase()}
      </div>
      <div style={{ height: MM(2.1) }} />
      <div style={{ borderBottom: `0.26mm solid ${COLORS.fieldLine}` }} />
    </div>
  );
};

const formatPrintDate = (value?: string | null): string | undefined => {
  if (!value) return undefined;
  const [y, m, d] = value.split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
};

export const PrintRecetaEspecialTemplate: React.FC = () => {
  const { selectedRecetaEspecialForPrint, recetaPrintCopies } = useApp();
  if (!selectedRecetaEspecialForPrint) return null;
  const r = selectedRecetaEspecialForPrint;

  const numero = r.anvisaNumero ?? r.id ?? '—';
  const dataFormatada = formatPrintDate(r.printDate);

  return (
    <div className="print-area print-area-receta-especial" style={{ display: 'none', backgroundColor: COLORS.white }}>
      {Array.from({ length: recetaPrintCopies }).map((_, pageIdx) => (
      <div
        key={pageIdx}
        style={{
          // El salto de página vive en este contenedor simple (sin
          // display:flex ni altura forzada) — Chrome a veces ignora
          // break-after cuando se lo pone directo en un elemento flex con
          // altura exacta de página (mismo bug ya documentado en
          // PrintRecetaTemplate.tsx), así que se separa del div de abajo,
          // que mantiene el diseño visual intacto.
          breakAfter: pageIdx < recetaPrintCopies - 1 ? 'page' : 'auto',
          pageBreakAfter: pageIdx < recetaPrintCopies - 1 ? 'always' : 'auto',
        }}
      >
      <div
        style={{
          width: MM(210),
          minHeight: MM(297),
          boxSizing: 'border-box',
          padding: `${MM(15)} ${MM(17)} ${MM(18)} ${MM(17)}`,
          backgroundColor: COLORS.white,
          color: COLORS.text,
          fontFamily: 'Inter, Arial, sans-serif',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Marca de agua: logo de la clínica centrado al fondo de la hoja
            (mismo criterio que los laudos). Solo si la clínica tiene logo. */}
        {r.clinicLogo && (
          <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 0, pointerEvents: 'none' }}>
            <img src={r.clinicLogo} alt="" style={{ width: MM(140), height: 'auto', opacity: isClinicaDaCidade(r.clinicName) ? 0.16 : 0.06 }} />
          </div>
        )}

        {/* Contenido por encima de la marca de agua (zIndex > marca). */}
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0 }}>

        {/* 1. Cabeçalho — membrete de la clínica (logo centrado + dirección)
            cuando la receta tiene una clínica con logo; si no, el bloque del
            médico. En ambos casos los datos del médico van en EMITENTE abajo. */}
        {r.clinicName || r.clinicLogo ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            {r.clinicLogo ? (
              <img src={r.clinicLogo} alt={r.clinicName || ''} style={{ maxWidth: MM(55), maxHeight: MM(20), width: 'auto', height: 'auto', objectFit: 'contain', display: 'block' }} />
            ) : (
              <div style={{ fontSize: '12.75pt', fontWeight: 600, lineHeight: 1.2 }}>{r.clinicName?.toUpperCase()}</div>
            )}
            {r.clinicAddress ? (
              <>
                <div style={{ height: MM(1.8) }} />
                <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.3 }}>{r.clinicAddress.toUpperCase()}</div>
              </>
            ) : null}
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
              <BrainLogo />
              <div style={{ width: MM(3.7), flexShrink: 0 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: MM(1), minWidth: 0 }}>
                <div style={{ fontSize: '12.75pt', fontWeight: 600, color: COLORS.text, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{DOCTOR_NAME_DISPLAY}</div>
                <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.3 }}>{DOCTOR_SPECIALTIES_LINE}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: MM(4) }}>
              <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.3 }}>{DOCTOR_CRM_DISPLAY}</div>
              <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.3 }}>{DOCTOR_CNPJ_DISPLAY}</div>
            </div>
          </div>
        )}
        <div style={{ height: MM(5.3) }} />
        <div style={{ height: '0.5mm', backgroundColor: COLORS.accent, width: '100%' }} />

        {/* 2. Título */}
        <div style={{ height: MM(8) }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: MM(4) }}>
          <div>
            <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.accent, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>RECEITA DE CONTROLE ESPECIAL</div>
            <div style={{ height: MM(1.6) }} />
            <div style={{ fontSize: '19pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2, letterSpacing: '-0.015em', textTransform: 'uppercase' }}>ELETRÔNICA</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '9pt', lineHeight: 1.4, flexShrink: 0 }}>
            <div><span style={{ color: COLORS.secondary }}>Nº </span><span style={{ color: COLORS.text, fontWeight: 600 }}>{numero}</span></div>
            {dataFormatada && (
              <div><span style={{ color: COLORS.secondary }}>Data </span><span style={{ color: COLORS.text, fontWeight: 600 }}>{dataFormatada}</span></div>
            )}
          </div>
        </div>

        {/* 3. Emitente */}
        <div style={{ height: MM(7.4) }} />
        <SectionTitle>EMITENTE</SectionTitle>
        <div style={{ height: MM(3.7) }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
          <Field label="Médico" value={DOCTOR_NAME_DISPLAY} span={2} strong />
          <Field label="CPF" value={DOCTOR_CPF} span={1} />
          <Field label="CRM" value={DOCTOR_CRM_DISPLAY.replace(/^CRM-?/i, '')} span={1} />
          <Field label="Endereço" value={DOCTOR_ADDRESS_DISPLAY} span={4} />
        </div>

        {/* 4. Paciente */}
        <div style={{ height: MM(7.4) }} />
        <SectionTitle>PACIENTE</SectionTitle>
        <div style={{ height: MM(3.7) }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
          <Field label="Nome" value={(r.patientName || '').toUpperCase()} span={2} strong />
          <Field label="CPF/Passaporte" value={r.patientIdentityCard} span={2} />
          <Field label="Endereço" value={r.patientAddress} span={4} />
        </div>

        {/* 5. Prescrição */}
        <div style={{ height: MM(8) }} />
        <SectionTitle>PRESCRIÇÃO</SectionTitle>
        <div style={{ height: MM(3.2) }} />
        <div style={{ backgroundColor: COLORS.highlightBg, border: `0.26mm solid ${COLORS.border}`, borderRadius: MM(2.6), padding: `${MM(5.3)} ${MM(6.3)}` }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
            <Field label="Nome do medicamento ou substância" value={r.medicationName} span={2} />
            <Field label="Concentração" value={r.medicationConcentration} span={1} />
            <Field label="Forma farmacêutica" value={r.medicationForm} span={1} />
            <Field label="Quantidade" value={r.medicationQuantity} span={1} />
            <Field label="Posologia" value={r.medicationPosology} span={1} />
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0 }} />

        {/* Assinatura (visual) */}
        <div style={{ height: MM(10) }} />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: MM(82), textAlign: 'center' }}>
            <div style={{ borderBottom: `0.5mm solid ${COLORS.text}`, height: MM(7) }} />
            <div style={{ height: MM(2.6) }} />
            <div style={{ fontSize: '10.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2 }}>{DOCTOR_NAME_DISPLAY}</div>
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.4 }}>{DOCTOR_CRM_DISPLAY} · Assinatura e carimbo</div>
          </div>
        </div>
        </div>
      </div>
      </div>
      ))}
    </div>
  );
};
