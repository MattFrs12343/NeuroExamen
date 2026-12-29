import cerebroLogo from '../assets/cerebro.svg';
import { ClinicWatermark } from './ClinicWatermark';

export function ReceituarioLetterhead({ clinicName, clinicAddress, logo }: {
  clinicName?: string | null;
  clinicAddress?: string | null;
  logo?: string | null;
}) {
  const name = clinicName?.trim();
  return (
    <>
      <ClinicWatermark logo={logo} clinicName={name} />
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '14.8mm' }}>
        {logo ? (
          <img data-receituario-clinic-logo src={logo} alt={name || ''}
            style={{ maxWidth: 'min(55mm, 100%)', maxHeight: '20mm', objectFit: 'contain', display: 'block' }} />
        ) : name ? (
          <div style={{ fontSize: '12.75pt', fontWeight: 600, textAlign: 'center', overflowWrap: 'anywhere' }}>
            {name.toUpperCase()}
          </div>
        ) : (
          <img src={cerebroLogo} alt="" style={{ width: '16.4mm', height: '14.8mm', objectFit: 'contain' }} />
        )}
      </div>
      {clinicAddress?.trim() && (
        <p data-receituario-clinic-address style={{
          margin: '1.5mm 0 0', textAlign: 'center', fontSize: '9.5pt', lineHeight: 1.4,
          color: '#4F5A68', overflowWrap: 'anywhere', whiteSpace: 'pre-line',
        }}>
          {clinicAddress.trim().toUpperCase()}
        </p>
      )}
      <div style={{ flexShrink: 0, height: '0.5mm', marginTop: '5.3mm', backgroundColor: '#1E4A5C' }} />
    </>
  );
}
