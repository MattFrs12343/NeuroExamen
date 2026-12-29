import { isClinicaDaCidade } from '../lib/clinic';

export function ClinicWatermark({ logo, clinicName }: { logo?: string | null; clinicName?: string | null }) {
  if (!logo) return null;
  return (
    <div className="print-clinic-watermark" aria-hidden="true">
      <img src={logo} alt="" style={isClinicaDaCidade(clinicName) ? { opacity: 0.16 } : undefined} />
    </div>
  );
}
