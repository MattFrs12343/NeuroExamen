import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { useApp } from '../context/AppContext';

const API = (import.meta.env.VITE_API_URL as string) || 'http://localhost/neuro-api/api';
type Field = 'phone' | 'address' | 'cpf';
type Setters = Partial<Record<Field, Dispatch<SetStateAction<string>>>>;

export function usePatientContact(patientId: string, { phone, address, cpf }: Setters) {
  const { isOnline } = useApp();
  useEffect(() => {
    if (!patientId || patientId.startsWith('temp-') || !isOnline) return;
    const controller = new AbortController();
    const token = localStorage.getItem('neuro_token');
    if (!token) return;

    void fetch(`${API}/patients/${encodeURIComponent(patientId)}?resource=contact`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return;
      const data = await response.json() as Partial<Record<Field, string>>;
      if (controller.signal.aborted || token !== localStorage.getItem('neuro_token')) return;
      if (data.phone) phone?.(current => current || data.phone!);
      if (data.address) address?.(current => current || data.address!);
      if (data.cpf) cpf?.(current => current || data.cpf!);
    }).catch(() => { /* The form remains usable with cached or manually entered details. */ });
    return () => controller.abort();
  }, [patientId, isOnline, phone, address, cpf]);
}
