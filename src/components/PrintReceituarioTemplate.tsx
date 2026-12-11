import { ClinicWatermark } from './ClinicWatermark';
import React from 'react';
import { useApp } from '../context/AppContext';
import { QrCodeGrid } from './QrCodeGrid';
import { RichText } from './RichText';
import cerebroLogo from '../assets/cerebro.svg';

// Spec: dessing "Encaminhamento e Pedido de Exame.pdf" (sample) — Receita Médica
// Uses same visual system as NeuroIsbe Encaminhamento / new Pedido de Exame.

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
const SIGNER_LEGAL_NAME = 'Juan Marcelo Cabello Merida Ltda';

const MM = (mm: number) => `${mm}mm`;

const BrainLogo: React.FC<{ widthMm?: number; heightMm?: number }> = ({ widthMm = 16.4, heightMm = 14.8 }) => (
  <img
    src={cerebroLogo}
    alt=""
    style={{ width: MM(widthMm), height: MM(heightMm), objectFit: 'contain', display: 'block', flexShrink: 0 }}
  />
);

const SectionTitle: React.FC<{ children: React.ReactNode; right?: React.ReactNode }> = ({ children, right }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: MM(4) }}>
    <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.secondary, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>
      {children}
    </div>
    {right ? <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, flexShrink: 0 }}>{right}</div> : null}
  </div>
);

const Field: React.FC<{ label: string; value?: string | null; span?: number; secondary?: string | null }> = ({ label, value, span = 1, secondary }) => {
  const isEmpty = value == null || String(value).trim() === '';
  return (
    <div style={{ gridColumn: `span ${span}`, minWidth: 0 }}>
      <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.2 }}>{label}</div>
      <div style={{ height: MM(1.3) }} />
      <div style={{ fontSize: '11.25pt', fontWeight: 500, color: isEmpty ? COLORS.empty : COLORS.text, lineHeight: 1.2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {isEmpty ? '—' : value?.toUpperCase()}
      </div>
      {secondary && secondary.trim() ? (
        <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.3, marginTop: MM(0.8) }}>{secondary.toUpperCase()}</div>
      ) : null}
      <div style={{ height: MM(2.1) }} />
      <div style={{ borderBottom: `0.26mm solid ${COLORS.fieldLine}` }} />
    </div>
  );
};

const formatDateBR = (raw?: string | null) => {
  if (!raw) return '—';
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(raw);
};

export const PrintReceituarioTemplate: React.FC = () => {
  const { selectedReceituarioForPrint, captureTarget, verificationQr, verificationToken } = useApp();
  if (!selectedReceituarioForPrint) return null;

  const doc = selectedReceituarioForPrint;
  const isSigning = captureTarget === 'receituario' && !!verificationQr && !!verificationToken;
  const formattedDate = formatDateBR(doc.date);
  const code = doc.id || '—';
  const accessCode = doc.accessCode || '';
  const hasContent = !!(doc.content && doc.content.replace(/<[^>]*>/g, '').trim());

  return (
    <div className="print-area print-area-receituario" style={{ display: 'none', backgroundColor: COLORS.white }}>
      <div
        className="spec-a4-page print-clinic-page"
        style={{
          width: MM(210),
          height: MM(297),
          boxSizing: 'border-box',
          padding: `${MM(15)} ${MM(17)} ${MM(11.6)} ${MM(17)}`,
          backgroundColor: COLORS.white,
          color: COLORS.text,
          fontFamily: 'Inter, Arial, sans-serif',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <ClinicWatermark logo={doc.printWatermark} />
        {/* 1. Cabeçalho */}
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
        <div style={{ height: MM(5.3) }} />
        <div style={{ height: '0.5mm', backgroundColor: COLORS.accent, width: '100%' }} />

        {/* 2. Título */}
        <div style={{ height: MM(8.5) }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: MM(4) }}>
          <div>
            <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.accent, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>RECEITA MÉDICA</div>
            <div style={{ height: MM(1.6) }} />
            <div style={{ fontSize: '19.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2, letterSpacing: '-0.015em' }}>Receituário</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '9pt', lineHeight: 1.4, flexShrink: 0 }}>
            <div><span style={{ color: COLORS.secondary }}>Emitido em </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{formattedDate}</span></div>
            <div><span style={{ color: COLORS.secondary }}>Código </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{code}</span></div>
          </div>
        </div>

        {/* 3. Identificação do paciente */}
        <div style={{ height: MM(7.4) }} />
        <SectionTitle>Identificação do paciente</SectionTitle>
        <div style={{ height: MM(3.7) }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
          <Field label="Nome" value={doc.patientName} span={2} />
          <Field label="Idade" value={doc.patientAge} span={1} />
          <Field label="Endereço" value={doc.patientAddress} span={1} />
          <Field label="Clínica / Instituição" value={doc.clinicName} span={4} secondary={doc.clinicAddress} />
        </div>

        {/* 4. Prescrição */}
        <div style={{ height: MM(8.5) }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <SectionTitle>Prescrição</SectionTitle>
          <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.secondary, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Uso oral</div>
        </div>
        <div style={{ height: MM(3.2) }} />
        <div style={{ backgroundColor: doc.printWatermark ? 'rgba(244, 246, 248, 0.45)' : COLORS.highlightBg, border: `0.26mm solid ${COLORS.border}`, borderRadius: MM(2.6), padding: `${MM(5.3)} ${MM(6.3)}`, minHeight: MM(20) }}>
          {hasContent ? (
            <RichText uppercase
              tag="div"
              style={{ fontSize: '11.25pt', fontWeight: 400, color: COLORS.text, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}
              html={doc.content || ''}
            />
          ) : (
            <div style={{ fontSize: '11.25pt', fontWeight: 400, color: COLORS.empty, lineHeight: 1.65 }}>—</div>
          )}
        </div>

        {/* 5. Orientações */}
        <div style={{ height: MM(7.4) }} />
        <SectionTitle>Orientações</SectionTitle>
        <div style={{ height: MM(3.2) }} />
        <div style={{ fontSize: '11.25pt', fontWeight: 400, color: COLORS.empty, lineHeight: 1.65 }}>—</div>

        <div style={{ flex: 1, minHeight: 0 }} />

        {/* 6. Data e assinatura */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.2 }}>Data</div>
            <div style={{ height: MM(1.3) }} />
            <div style={{ fontSize: '11.25pt', fontWeight: 500, color: COLORS.text, lineHeight: 1.2 }}>{formattedDate}</div>
          </div>
          <div style={{ width: MM(77), textAlign: 'center' }}>
            <div style={{ borderBottom: `0.5mm solid ${COLORS.text}`, height: MM(6) }} />
            <div style={{ height: MM(2.6) }} />
            <div style={{ fontSize: '10.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2 }}>{DOCTOR_NAME_DISPLAY}</div>
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.4 }}>{DOCTOR_CRM_DISPLAY} · Assinatura e carimbo</div>
          </div>
        </div>

        {/* 7. Rodapé de assinatura digital */}
        <div style={{ height: MM(7.4) }} />
        <div style={{ borderTop: `0.26mm solid ${COLORS.fieldLine}` }} />
        <div style={{ height: MM(5.3) }} />
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          <div style={{ width: MM(22), height: MM(22), border: `0.26mm solid ${COLORS.fieldLine}`, borderRadius: MM(1.6), boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, backgroundColor: COLORS.white, overflow: 'hidden' }}>
            {isSigning && verificationQr ? (
              <QrCodeGrid value={verificationQr} size={Math.round((22 / 25.4) * 96) - 6} dark={COLORS.text} light={COLORS.white} />
            ) : (
              <span style={{ fontSize: '9pt', color: COLORS.empty }}>QR Code</span>
            )}
          </div>
          <div style={{ width: MM(5.3), flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '9.75pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.3 }}>Documento assinado digitalmente</div>
            <div style={{ height: MM(1.3) }} />
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.5 }}>
              Conforme ICP-Brasil (MP 2.200-2/2001) por {SIGNER_LEGAL_NAME}. Verifique a autenticidade e a integridade em <span style={{ fontWeight: 500, color: COLORS.text }}>validar.iti.gov.br</span>.
            </div>
            <div style={{ height: MM(1.3) }} />
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.5 }}>
              Código <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && verificationToken ? verificationToken : (code || '—')}</span>
              {' · '}Acesso <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && accessCode ? accessCode : (accessCode || '—')}</span>
            </div>
          </div>
        </div>
        <div style={{ height: MM(3), flexShrink: 0 }} />
      </div>
    </div>
  );
};
