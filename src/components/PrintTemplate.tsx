import { ClinicWatermark } from './ClinicWatermark';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { RichText } from './RichText';
import { QrCodeGrid } from './QrCodeGrid';
import type { Order, Exam } from '../types';
import { SpecializedExamDocPages } from './PrintSpecializedExamTemplate';
import { SPECIALIZED_EXAM_IDS, SPECIALIZED_EXAM_DOCS, MOTOR_SELECTION_LABELS } from '../data/specializedExamDocs';
import cerebroLogo from '../assets/cerebro.svg';

const MOTOR_ORDER_REPORTS: Partial<Record<string, string>> = {
  "motor-finger-tapping": "Solicito avaliação neurofuncional da velocidade motora digital, coordenação fina e investigação de bradicinesia, decremento motor e assimetrias extrapiramidais.",
  "motor-mingazzini": "Solicito avaliação neurofuncional da sustentação motora antigravitacional, força muscular proximal e investigação de déficits motores piramidais.",
};

// Spec: dessing/Especificação visual — Encaminhamento e Pedido de Exame.pdf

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

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.secondary, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>
    {children}
  </div>
);

const Field: React.FC<{ label: string; value?: string | null; span?: number; rightMeta?: React.ReactNode }> = ({ label, value, span = 1, rightMeta }) => {
  const isEmpty = value == null || String(value).trim() === '';
  return (
    <div style={{ gridColumn: `span ${span}`, minWidth: 0 }}>
      <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.2 }}>{label}</div>
      <div style={{ height: MM(1.3) }} />
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: MM(2), minWidth: 0 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: '11.25pt', fontWeight: 500, color: isEmpty ? COLORS.empty : COLORS.text, lineHeight: 1.2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {isEmpty ? '—' : value?.toUpperCase()}
        </div>
        {rightMeta ? <div style={{ flexShrink: 0 }}>{rightMeta}</div> : null}
      </div>
      <div style={{ height: MM(2.1) }} />
      <div style={{ borderBottom: `0.26mm solid ${COLORS.fieldLine}` }} />
    </div>
  );
};

interface PrintExamEntry {
  id: string;
  name: string;
  category: string;
  categoryObs?: string;
}

interface PrintPageProps {
  order: Order & { printWatermark?: string };
  formattedDate: string;
  entry: PrintExamEntry;
  examIndex: number;
  examTotal: number;
  isLast: boolean;
  isSigning: boolean;
  verificationQr?: string | null;
  verificationToken?: string | null;
  printMode: string;
}

const formatDateBR = (raw?: string | null) => {
  if (!raw) return '—';
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(raw);
};

const PrintPage: React.FC<PrintPageProps> = ({ order, formattedDate, entry, examIndex, examTotal, isLast, isSigning, verificationQr, verificationToken, printMode }) => {
  const { t } = useTranslation();
  const clinicValue = (order.clinicName || '').toString().trim();
  const clinicAddress = (order.clinicAddress || '').toString().trim();
  const clinicPhone = (order.clinicPhone || '').toString().trim();
  const clinicMeta = [
    clinicAddress.toUpperCase() || null,
    clinicPhone ? `Tel. ${clinicPhone}` : null,
  ].filter(Boolean);

  const cid = (order.codeCID || '').toString().trim();
  // Spec: "Indicação clínica" (campo). Usamos observações do pedido/categoria como conteúdo disponível.
  const indication = (order.observations || entry.categoryObs || '').toString().trim();
  const accessCode = (order as any).accessCode || '';

  return (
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
        pageBreakAfter: isLast ? 'auto' : 'always',
        breakAfter: isLast ? 'auto' : 'page',
      }}
    >
      <ClinicWatermark logo={order.printWatermark} />
      {/* 1. Cabeçalho */}
      {order.printClinicLogo ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: MM(1.5), textAlign: 'center' }}>
          <img src={order.printClinicLogo} alt={clinicValue} style={{ width: 'auto', height: 'auto', maxWidth: MM(44), maxHeight: MM(19) }} />
          <div style={{ fontSize: '9pt', color: COLORS.secondary, lineHeight: 1.3, whiteSpace: 'pre-line' }}>{clinicAddress.toUpperCase()}</div>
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
      <div style={{ height: MM(8.5) }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: MM(4) }}>
        <div>
          <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.accent, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>PEDIDO DE EXAME</div>
          <div style={{ height: MM(1.6) }} />
          <div style={{ fontSize: '19.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2, letterSpacing: '-0.015em' }}>Solicitação de exame neurológico</div>
        </div>
        <div style={{ textAlign: 'right', fontSize: '9pt', lineHeight: 1.4, flexShrink: 0 }}>
          <div><span style={{ color: COLORS.secondary }}>Emitido em </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{formattedDate}</span></div>
          <div><span style={{ color: COLORS.secondary }}>Pedido </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{(order as any).orderNumber || (order as any).displayNumber || order.id || '—'}</span></div>
        </div>
      </div>

      {/* 3. Identificação do paciente */}
      <div style={{ height: MM(7.4) }} />
      <SectionTitle>Identificação do paciente</SectionTitle>
      <div style={{ height: MM(3.7) }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
        <Field label="Nome" value={order.patientName} span={3} />
        <Field label="Data de emissão" value={formattedDate} span={1} />
        <Field
          label="Clínica / Instituição"
          value={clinicValue || '—'}
          span={4}
          rightMeta={clinicMeta.length ? (
            <div style={{ textAlign: 'right', fontSize: '9pt', color: COLORS.secondary, lineHeight: 1.5 }}>
              {clinicMeta.map((line, i) => <div key={i}>{line}</div>)}
            </div>
          ) : null}
        />
      </div>

      {/* 4. Caixa de destaque (exame) */}
      <div style={{ height: MM(8.5) }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <SectionTitle>Exame solicitado</SectionTitle>
        <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary }}>{examIndex} de {examTotal}</div>
      </div>
      <div style={{ height: MM(3.2) }} />
      <div style={{ backgroundColor: order.printWatermark ? 'rgba(244, 246, 248, 0.45)' : COLORS.highlightBg, border: `0.26mm solid ${COLORS.border}`, borderRadius: MM(2.6), padding: `${MM(5.8)} ${MM(6.3)}`, display: 'flex', alignItems: 'center', gap: MM(4.2) }}>
        <svg width={MM(7.4)} height={MM(7.4)} viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', flexShrink: 0 }} aria-hidden="true">
          <rect x="0" y="0" width="28" height="28" rx="6" ry="6" fill={COLORS.accent} />
          <text x="14" y="14" textAnchor="middle" dominantBaseline="central" fill={COLORS.white} fontSize="13" fontWeight="600" fontFamily="Inter, Arial, sans-serif">{examIndex}</text>
        </svg>
        <div style={{ fontSize: '13.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.45 }}>
          {(MOTOR_SELECTION_LABELS[entry.id] ?? t(entry.name)).toUpperCase()}
        </div>
      </div>

      {/* 5. Informações complementares */}
      <div style={{ height: MM(7.4) }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
        <Field label="CID-10" value={cid || '—'} span={1} />
        <div style={{ gridColumn: 'span 3', minWidth: 0 }}>
          <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.2 }}>Indicação clínica</div>
          <div style={{ height: MM(1.3) }} />
          <div style={{ fontSize: '11.25pt', fontWeight: 500, color: indication ? COLORS.text : COLORS.empty, lineHeight: 1.4, minHeight: MM(5) }}>
            {indication ? <RichText uppercase tag="div" style={{ whiteSpace: 'pre-wrap' }} html={indication} /> : '—'}
          </div>
          <div style={{ height: MM(2.1) }} />
          <div style={{ borderBottom: `0.26mm solid ${COLORS.fieldLine}` }} />
        </div>
      </div>

      {MOTOR_ORDER_REPORTS[entry.id] && (
        <div style={{ marginTop: MM(5.3), fontSize: "9.75pt", lineHeight: 1.45, color: COLORS.text }}>
          <SectionTitle>Relatório médico</SectionTitle>
          <p style={{ marginTop: MM(1.3) }}>{MOTOR_ORDER_REPORTS[entry.id]}</p>
          <p style={{ marginTop: MM(1.3) }}>
            <strong>FAIXA ETÁRIA DO PROTOCOLO ADULTO:</strong> A partir de 18 anos, sem limite máximo, conforme condições clínicas.
          </p>
        </div>
      )}
      {/* Índice do Relatório Médico — solo para los exámenes que además
          imprimen el documento legal completo (ver SpecializedExamDocPages
          más abajo): lista los TÍTULOS de sus secciones (no el texto
          entero, que ya va en las hojas siguientes), para que quien lea
          solo esta hoja del pedido sepa qué trae adjunto. */}
      {!MOTOR_ORDER_REPORTS[entry.id] && SPECIALIZED_EXAM_IDS.has(entry.id) && printMode !== 'order' && (() => {
        const sectionTitles = SPECIALIZED_EXAM_DOCS[entry.id].body
          .filter((b) => b.k === 'h')
          .map((b) => b.t);
        if (!sectionTitles.length) return null;
        return (
          <>
            <div style={{ height: MM(5.3) }} />
            <div>
              <div style={{ fontSize: '9.75pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.3 }}>
                Relatório Médico — este exame inclui:
              </div>
              <div style={{ height: MM(1.3) }} />
              {sectionTitles.map((title, i) => (
                <div key={i} style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.5 }}>
                  {title}
                </div>
              ))}
            </div>
          </>
        );
      })()}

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
            Conforme ICP-Brasil (MP 2.200-2/2001) por {SIGNER_LEGAL_NAME}{isSigning ? ' em [assinatura] às [HH:MM:SS]' : ''}. Verifique a autenticidade e a integridade em <span style={{ fontWeight: 500, color: COLORS.text }}>validar.iti.gov.br</span>.
          </div>
          <div style={{ height: MM(1.3) }} />
          <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, lineHeight: 1.5 }}>
            Código <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && verificationToken ? verificationToken : '—'}</span> · Acesso <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && accessCode ? accessCode : (accessCode || '—')}</span>
          </div>
        </div>
        <div style={{ height: MM(3), flexShrink: 0 }} />
      </div>
    </div>
  );
};



export const PrintTemplate: React.FC = () => {
  const { selectedOrderForPrint, exams, captureTarget, verificationQr, verificationToken } = useApp();

  if (!selectedOrderForPrint) return null;

  const order = selectedOrderForPrint;
  const formattedDate = formatDateBR(order.date);
  const isSigning = captureTarget === 'order' && !!verificationQr && !!verificationToken;

  const customExamsMap = (order.customExams as Record<string, { id: string; name: string; category: string; categoryTitle?: string }>) || {};
  const requestedPrintMode = (order as any).printMode ?? 'both';
  const hasSpecializedInOrder = order.exams.some(id => SPECIALIZED_EXAM_IDS.has(id));
  const printMode = requestedPrintMode === 'justification' && !hasSpecializedInOrder ? 'both' : requestedPrintMode;

  type RenderUnit =
    | { kind: 'generic'; examId: string; exam: Exam }
    | { kind: 'specialized'; examId: string };

  const units: RenderUnit[] = [];

  order.exams.forEach((examId) => {
    let exam = exams.find(e => e.id === examId);

    if (!exam && customExamsMap[examId]) {
      const customInfo = customExamsMap[examId];
      exam = { id: examId, name: customInfo.name, category: customInfo.category } as Exam;
    }

    if (!exam) return;

    const isSpecialized = SPECIALIZED_EXAM_IDS.has(examId);

    if (printMode === 'justification') {
      if (isSpecialized && captureTarget !== 'order') {
        units.push({ kind: 'specialized', examId });
      }
      return;
    }

    units.push({ kind: 'generic', examId, exam });

    if (isSpecialized && printMode === 'both' && captureTarget !== 'order') {
      units.push({ kind: 'specialized', examId });
    }
  });

  const genericUnits = units.filter((u): u is { kind: 'generic'; examId: string; exam: Exam } => u.kind === 'generic');
  const examTotal = genericUnits.length || 1;

  let genericIndex = 0;

  return (
    <div className="print-area print-area-order" style={{ display: 'none', backgroundColor: '#fff' }}>
      {units.map((u, idx) => {
        const isLast = idx === units.length - 1;

        if (u.kind === 'specialized') {
          return (
            <SpecializedExamDocPages
              key={`spec-${u.examId}-${idx}`}
              examId={u.examId}
              order={order}
              isLastExam={isLast}
            />
          );
        }

        genericIndex += 1;
        const exam = u.exam;
        const entry: PrintExamEntry = {
          id: exam.id,
          name: exam.name,
          category: exam.category,
          categoryObs: (order as any).examDescriptions?.[exam.category],
        };

        return (
          <PrintPage
            key={`${exam.id}-${idx}`}
            order={order}
            formattedDate={formattedDate}
            entry={entry}
            examIndex={genericIndex}
            examTotal={examTotal}
            isLast={isLast}
            isSigning={isSigning}
            verificationQr={verificationQr}
            verificationToken={verificationToken}
            printMode={printMode}
          />
        );
      })}
    </div>
  );
};
