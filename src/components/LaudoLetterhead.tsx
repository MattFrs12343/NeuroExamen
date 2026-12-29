import cerebroLogo from '../assets/cerebro.svg';
import { ClinicWatermark } from './ClinicWatermark';

/**
 * Membrete de la hoja del laudo — mismo criterio visual que el recetario
 * (ReceituarioLetterhead): logo de la clínica (o su nombre si no tiene logo),
 * dirección debajo y la línea de acento. La marca de agua es opcional porque
 * la plantilla impresa ya pinta su propia marca en cada hoja.
 */
export function LaudoLetterhead({
  clinicName,
  clinicAddress,
  logo,
  showWatermark = false,
}: {
  clinicName?: string | null;
  clinicAddress?: string | null;
  logo?: string | null;
  showWatermark?: boolean;
}) {
  const name = clinicName?.trim();
  return (
    <>
      {showWatermark && <ClinicWatermark logo={logo} clinicName={name} />}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '14.8mm' }}>
        {logo ? (
          <img data-laudo-clinic-logo src={logo} alt={name || ''}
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
        <p data-laudo-clinic-address style={{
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
