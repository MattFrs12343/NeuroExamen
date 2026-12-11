import { ClinicWatermark } from './ClinicWatermark';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { QrCodeSvg } from './QrCodeSvg';
import { VerificationQrCard } from './VerificationQrCard';
import { RichText } from './RichText';
import { QrCodeGrid } from './QrCodeGrid';
import { DOCTOR_CRM } from '../lib/doctor';
import { getEncProfile } from '../data/encaminhamentoProfiles';
import cerebroLogo from '../assets/cerebro.svg';

// ── NeuroMobius (diseño original en producción) ─────────────────────────────
const WhatsAppIcon: React.FC<{ size?: number; color?: string }> = ({ size = 12, color = '#5146B8' }) => (
  <svg viewBox="0 0 448 512" width={size} height={size} fill={color}>
    <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
  </svg>
);

const EmailIcon: React.FC<{ size?: number; color?: string }> = ({ size = 12, color = '#6E6E85' }) => (
  <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
    <path d="M48 64C21.5 64 0 85.5 0 112c0 15.1 7.1 29.3 19.2 38.4L236.8 313.6c11.4 8.5 27 8.5 38.4 0L492.8 150.4c12.1-9.1 19.2-23.3 19.2-38.4 0-26.5-21.5-48-48-48H48zM0 176V384c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V176L294.4 339.2c-22.8 17.1-54 17.1-76.8 0L0 176z" />
  </svg>
);

// Línea de formulario médico: etiqueta + línea inferior fina donde se escribe el valor.
const FieldLine: React.FC<{ label: string; value?: string; flex?: number; lineColor?: string; secondary?: string; body?: string }> = ({ label, value, flex, lineColor, secondary, body }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flex: flex ?? 1, minWidth: 0 }}>
    <span style={{ fontSize: '10.5px', fontWeight: 600, color: secondary, whiteSpace: 'nowrap' }}>{label}</span>
    <span style={{
      flex: 1, minWidth: 0, borderBottom: `1px solid ${lineColor}`,
      fontSize: '11.5px', fontWeight: 600, color: body, lineHeight: '1.5', paddingBottom: '1px',
    }}>
      {value?.toUpperCase() || '\u00A0'}
    </span>
  </div>
);

const NeuromobiusOriginalTemplate: React.FC = () => {
  const { t } = useTranslation();
  const { selectedEncaminhamentoForPrint, specialistsCatalog, captureTarget, verificationQr, verificationToken } = useApp();

  if (!selectedEncaminhamentoForPrint) return null;
  const enc = selectedEncaminhamentoForPrint as any;

  const isSigning = captureTarget === 'encaminhamento' && !!verificationQr && !!verificationToken;

  const p = getEncProfile(enc.templateId);
  const DARK = p.printDark;
  const PRIMARY = p.printPrimary;
  const SURFACE = p.printSurface;
  const SURFACE_BORDER = p.printSurfaceBorder;
  const LINE = p.printLine;
  const BODY = p.printBody;
  const SECONDARY = p.printSecondary;
  const MUTED = p.printMuted;

  const formattedDate = (() => {
    if (!enc.date) return null;
    try {
      const [y, m, d] = String(enc.date).split('-');
      return `${d}/${m}/${y}`;
    } catch {
      return enc.date;
    }
  })();

  return (
    <div className="print-area print-area-encaminhamento" style={{ display: 'none', backgroundColor: '#fff' }}>
      <div className="print-clinic-page" style={{
        fontFamily: 'Arial, sans-serif',
        backgroundColor: '#fff',
        color: BODY,
        padding: '18mm 20mm 0 20mm',
        boxSizing: 'border-box',
        minHeight: '297mm',
        display: 'flex',
        flexDirection: 'column',
      }}>

        <ClinicWatermark logo={selectedEncaminhamentoForPrint.printWatermark} />
        {/* Header institucional */}
        {p.printHeaderVariant === 'gradient' ? (
          <div style={{
            backgroundImage: `linear-gradient(100deg, ${p.gradientFrom}, ${p.gradientTo})`,
            borderRadius: '12px', padding: '16px 22px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '46px', height: '46px', borderRadius: '50%', flexShrink: 0, overflow: 'hidden', backgroundColor: '#fff' }}>
                <img src={p.mainLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
              <div style={{ width: '1px', height: '38px', backgroundColor: 'rgba(255,255,255,0.45)' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {p.headerSpecialties.map(s => (
                  <span key={s} style={{ fontSize: '6.8px', fontWeight: 600, letterSpacing: '0.06em', color: '#fff', whiteSpace: 'nowrap' }}>{s}</span>
                ))}
              </div>
            </div>
            {p.headerRightLogo && <img src={p.logo} alt={p.logoAlt} style={{ height: '34px', width: 'auto', objectFit: 'contain', display: 'block' }} />}
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '50%', flexShrink: 0, overflow: 'hidden', backgroundColor: '#fff' }}>
                <img src={p.mainLogo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
              <div style={{ width: '1px', height: '42px', backgroundColor: SURFACE_BORDER }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {p.headerSpecialties.map(s => (
                  <span key={s} style={{ fontSize: '6.8px', fontWeight: 600, letterSpacing: '0.06em', color: SECONDARY, whiteSpace: 'nowrap' }}>{s}</span>
                ))}
              </div>
            </div>
            {p.headerRightLogo && (
              <div style={{ paddingTop: '4px' }}>
                <img src={p.logo} alt={p.logoAlt} style={{ height: '36px', width: 'auto', objectFit: 'contain', display: 'block' }} />
              </div>
            )}
          </div>
        )}

        {/* Título */}
        <div style={{ textAlign: 'center', marginTop: '36px', marginBottom: '30px' }}>
          <span style={{ fontSize: '16px', fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: DARK }}>
            {t('print_encaminhamento_title')}
          </span>
        </div>

        {/* Especialistas */}
        <div style={{ backgroundColor: SURFACE, border: `1px solid ${SURFACE_BORDER}`, borderRadius: '10px', padding: '18px 24px', marginBottom: '34px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '28px', rowGap: '12px', alignItems: 'start' }}>
            {specialistsCatalog.map((s: any) => {
              const checked = Array.isArray(enc.specialists) && enc.specialists.includes(s.id);
              return (
                <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', minWidth: 0 }}>
                  <div style={{
                    flexShrink: 0, width: '14px', height: '14px', borderRadius: '3px', marginTop: '1.5px',
                    border: `1.3px solid ${checked ? PRIMARY : SURFACE_BORDER}`,
                    backgroundColor: checked ? PRIMARY : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {checked && (
                      <svg viewBox="0 0 10 10" style={{ width: '8px', height: '8px' }} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="1.5,5.5 4,8 8.5,2" />
                      </svg>
                    )}
                  </div>
                  <span style={{ fontSize: '11px', color: BODY, fontWeight: 500, lineHeight: 1.35, overflowWrap: 'break-word' }}>{s.name.toUpperCase()}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Paciente + HD */}
        <div style={{ display: 'flex', gap: '30px' }}>
          <FieldLine label={t('print_encaminhamento_name_label')} value={enc.patientName} flex={3} lineColor={LINE} secondary={SECONDARY} body={BODY} />
          <FieldLine label={t('print_encaminhamento_age_label')} value={enc.patientAge} flex={1} lineColor={LINE} secondary={SECONDARY} body={BODY} />
        </div>
        {enc.clinicName && String(enc.clinicName).trim() && (
          <div style={{ marginTop: '16px' }}>
            <FieldLine label={t('print_clinic_label')} value={enc.clinicName} lineColor={LINE} secondary={SECONDARY} body={BODY} />
          </div>
        )}
        <div style={{ marginTop: '16px' }}>
          <FieldLine label={t('print_encaminhamento_hd_label')} value={enc.hd} lineColor={LINE} secondary={SECONDARY} body={BODY} />
        </div>

        <p style={{ margin: '30px 0 14px 0', fontSize: '11.5px', color: '#3B3B46', lineHeight: 1.6 }}>
          {t('print_encaminhamento_intro')}
        </p>

        <div style={{ border: `1px solid ${LINE}`, borderRadius: '8px', backgroundColor: selectedEncaminhamentoForPrint.printWatermark ? 'rgba(255, 255, 255, 0.3)' : '#fff', minHeight: '170px', padding: '14px 16px', marginBottom: '30px' }}>
          <RichText uppercase tag="p" style={{ margin: 0, fontSize: '11.5px', color: BODY, lineHeight: 1.7, whiteSpace: 'pre-wrap' }} html={enc.motivo || ''} />
        </div>

        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '12px', color: BODY }}>{formattedDate || '___/___/___'}</span>
            <div style={{ borderBottom: `1px solid ${LINE}`, width: '112px', marginTop: '6px' }} />
          </div>
          <div style={{ textAlign: 'center', width: '320px' }}>
            <div style={{ borderBottom: `1.5px solid ${BODY}`, marginBottom: '8px', height: '22px' }} />
            <p style={{ margin: 0, fontSize: '9.5px', color: SECONDARY, letterSpacing: '0.04em' }}>{t('print_encaminhamento_signature')}</p>
            {!isSigning && <p style={{ margin: '4px 0 0 0', fontSize: '9.5px', fontWeight: 700, color: SECONDARY }}>{DOCTOR_CRM}</p>}
          </div>
        </div>

        <div style={{ marginTop: '34px' }}>
          {p.footerContacts && !isSigning && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '18px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0, border: `1px solid ${SURFACE_BORDER}`, backgroundColor: SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <WhatsAppIcon size={15} color={PRIMARY} />
                  </div>
                  <span style={{ fontSize: '15px', fontWeight: 800, color: BODY, letterSpacing: '0.02em' }}>{p.phone}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0, border: `1px solid ${SURFACE_BORDER}`, backgroundColor: SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <EmailIcon size={15} color={SECONDARY} />
                  </div>
                  <span style={{ fontSize: '12.5px', color: SECONDARY }}>{p.email}</span>
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ border: `1px solid ${SURFACE_BORDER}`, borderRadius: '8px', padding: '8px', backgroundColor: SURFACE, display: 'inline-block' }}>
                  <QrCodeSvg value={p.whatsappUrl} size={62} dark={p.printQrDark} light={SURFACE} />
                </div>
                <p style={{ margin: '6px 0 0 0', fontSize: '7.5px', color: MUTED, maxWidth: '118px', lineHeight: 1.35 }}>{t('print_encaminhamento_qr_caption')}</p>
              </div>
            </div>
          )}

          {isSigning && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingBottom: '18px' }}>
              <VerificationQrCard qrContent={verificationQr!} token={verificationToken!} accessCode={enc?.accessCode} size="compact" dark={p.printQrDark} surface={SURFACE} surfaceBorder={SURFACE_BORDER} accent={PRIMARY} />
            </div>
          )}

          <div style={{ margin: '0 -20mm' }}>
            <svg viewBox="0 0 500 44" preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: '64px' }}>
              <defs>
                <linearGradient id="onda-enc-neuromobius" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={p.gradientFrom} />
                  <stop offset="60%" stopColor={p.gradientMid} />
                  <stop offset="100%" stopColor={p.gradientTo} />
                </linearGradient>
              </defs>
              <path d="M0,14 C70,36 170,4 270,18 C360,30 430,6 500,16 L500,44 L0,44 Z" fill="url(#onda-enc-neuromobius)" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── NeuroIsbe (nuevo diseño, especificación documentación) ─────────────────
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
  <img src={cerebroLogo} alt="" style={{ width: MM(widthMm), height: MM(heightMm), objectFit: 'contain', display: 'block', flexShrink: 0 }} />
);

const SectionTitle: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.secondary, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2, ...style }}>
    {children}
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

const NeuroisbeSpecTemplate: React.FC = () => {
  const { selectedEncaminhamentoForPrint, specialistsCatalog, captureTarget, verificationQr, verificationToken } = useApp();

  if (!selectedEncaminhamentoForPrint) return null;
  const enc = selectedEncaminhamentoForPrint as any;
  const catalog = Array.isArray(specialistsCatalog) ? specialistsCatalog : [];
  const isSigning = captureTarget === 'encaminhamento' && !!verificationQr && !!verificationToken;

  const formattedDate = (() => {
    if (!enc.date) return '—';
    const m = String(enc.date).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return String(enc.date);
  })();

  const specialtyNames = (() => {
    const ids: string[] = Array.isArray(enc.specialists) ? enc.specialists : [];
    if (!ids.length) return [] as string[];
    return ids
      .map((id) => {
        const found = catalog.find((s: any) => s.id === id);
        return found?.name || id;
      })
      .filter(Boolean) as string[];
  })();

  const motivoText = (enc.motivo || '').toString().trim();
  const clinicValue = (enc.clinicName || '').toString().trim();
  const clinicAddressValue = (enc.clinicAddress || '').toString().trim();
  const hdValue = (enc.hd || '').toString().trim();
  const accessCode = enc.accessCode || '';

  return (
    <div className="print-area print-area-encaminhamento" style={{ display: 'none', backgroundColor: COLORS.white }}>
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
        <ClinicWatermark logo={selectedEncaminhamentoForPrint.printWatermark} />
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
            <div style={{ fontSize: '9pt', fontWeight: 600, color: COLORS.accent, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.2 }}>ENCAMINHAMENTO</div>
            <div style={{ height: MM(1.6) }} />
            <div style={{ fontSize: '19.5pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.2, letterSpacing: '-0.015em' }}>Encaminhamento para especialista</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '9pt', lineHeight: 1.4, flexShrink: 0 }}>
            <div><span style={{ color: COLORS.secondary, fontWeight: 400 }}>Emitido em </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{formattedDate}</span></div>
            <div><span style={{ color: COLORS.secondary, fontWeight: 400 }}>Código </span><span style={{ color: COLORS.text, fontWeight: 500 }}>{enc.code || '—'}</span></div>
          </div>
        </div>

        {/* 3. Identificação do paciente */}
        <div style={{ height: MM(7.4) }} />
        <SectionTitle>Identificação do paciente</SectionTitle>
        <div style={{ height: MM(3.7) }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', columnGap: MM(6.3), rowGap: MM(4.2) }}>
          <Field label="Nome" value={enc.patientName} span={3} />
          <Field label="Idade" value={enc.patientAge} span={1} />
          <Field label="Clínica / Instituição" value={clinicValue || '—'} span={2} secondary={clinicAddressValue} />
          <Field label="Hipótese diagnóstica (HD)" value={hdValue || '—'} span={2} />
        </div>

        {/* 4. Especialidade(s) solicitada(s) */}
        <div style={{ height: MM(8.5) }} />
        <div style={{ backgroundColor: selectedEncaminhamentoForPrint.printWatermark ? 'rgba(244, 246, 248, 0.45)' : COLORS.highlightBg, border: `0.26mm solid ${COLORS.border}`, borderRadius: MM(2.6), padding: `${MM(5.3)} ${MM(6.3)}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: MM(4) }}>
            <SectionTitle>Especialidade solicitada</SectionTitle>
            <div style={{ fontSize: '9pt', fontWeight: 400, color: COLORS.secondary, flexShrink: 0 }}>Avaliação com laudo</div>
          </div>
          <div style={{ height: MM(1.6) }} />
          {specialtyNames.length ? (
            <div>
              {specialtyNames.map((name, idx) => (
                // Fila sin flex: badge absoluto + texto en flujo normal. Así el
                // navegador (Imprimir) y html2canvas (firma) calculan la misma
                // alineación; el badge queda centrado con la PRIMERA línea del
                // texto aunque el nombre ocupe dos líneas.
                <div
                  key={`${name}-${idx}`}
                  style={{ position: 'relative', paddingLeft: MM(11.6), marginBottom: idx < specialtyNames.length - 1 ? MM(2.2) : 0 }}
                >
                  <div style={{ position: 'absolute', left: 0, top: '-0.26mm', width: MM(7.4), height: MM(7.4) }}>
                    <svg width="100%" height="100%" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block' }} aria-hidden="true">
                      <rect x="0" y="0" width="28" height="28" rx="6" ry="6" fill={COLORS.accent} />
                      <text x="14" y="14" textAnchor="middle" dominantBaseline="central" fill={COLORS.white} fontSize="13" fontWeight="600" fontFamily="Inter, Arial, sans-serif">{idx + 1}</text>
                    </svg>
                  </div>
                  <div className="ni-spec-name" style={{ fontSize: '15pt', fontWeight: 600, color: COLORS.text, lineHeight: 1.3 }}>{name.toUpperCase()}</div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '15pt', fontWeight: 600, color: COLORS.empty, lineHeight: 1.3 }}>—</div>
          )}
        </div>

        {/* 5. Motivo */}
        <div style={{ height: MM(8.5) }} />
        <SectionTitle>Motivo do encaminhamento</SectionTitle>
        <div style={{ height: MM(3.2) }} />
        <div style={{ fontSize: '11.25pt', fontWeight: 400, color: COLORS.text, lineHeight: 1.65 }}>
          <p style={{ margin: 0 }}>Encaminho o(a) paciente para avaliação e emissão de laudo pelo(a) profissional da especialidade indicada acima.</p>
          {motivoText ? <RichText uppercase tag="div" style={{ marginTop: MM(2.5), whiteSpace: 'pre-wrap' }} html={enc.motivo || ''} /> : null}
        </div>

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
              Código <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && verificationToken ? verificationToken : (enc.code || '—')}</span>
              {' · '}Acesso <span style={{ fontWeight: 500, color: COLORS.text }}>{isSigning && accessCode ? accessCode : (accessCode || '—')}</span>
            </div>
          </div>
        </div>
        <div style={{ height: MM(3), flexShrink: 0 }} />
      </div>
    </div>
  );
};

export const PrintEncaminhamentoTemplate: React.FC = () => {
  const { selectedEncaminhamentoForPrint } = useApp();
  if (!selectedEncaminhamentoForPrint) return null;
  const templateId = (selectedEncaminhamentoForPrint as any).templateId;
  if (templateId === 'neuroisbe') return <NeuroisbeSpecTemplate />;
  return <NeuromobiusOriginalTemplate />;
};
