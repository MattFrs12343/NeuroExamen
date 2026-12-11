export function ClinicWatermark({ logo }: { logo?: string | null }) {
  if (!logo) return null;
  return (
    <div className="print-clinic-watermark" aria-hidden="true">
      <img src={logo} alt="" />
    </div>
  );
}
