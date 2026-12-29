export const normalizeClinicKey = (s?: string | null): string =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

export const isClinicaDaCidade = (name?: string | null): boolean => {
  const key = normalizeClinicKey(name);
  return key === 'clinicadacidade' || key === 'clinidadacidade';
};

export const findClinicProfile = <T extends { name: string }>(
  profiles: T[],
  name?: string | null
): T | undefined => {
  const key = normalizeClinicKey(name);
  if (!key) return undefined;
  return profiles.find(p => normalizeClinicKey(p.name) === key);
};

export async function fetchClinicLogo(clinicName: string, signal = AbortSignal.timeout(4000)): Promise<string | null> {
  const api = (import.meta.env.VITE_API_URL as string) || 'http://localhost/neuro-api/api';
  const token = localStorage.getItem('neuro_token');
  const res = await fetch(`${api}/clinic-logo?name=${encodeURIComponent(clinicName)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal,
  });
  if (!res.ok) throw new Error('Clinic logo request failed');
  const { logo } = await res.json();
  return typeof logo === 'string' && logo.trim() ? logo : null;
}
