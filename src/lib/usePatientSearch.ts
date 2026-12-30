import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { EncProfileKey } from '../data/encaminhamentoProfiles';
import type { Patient } from '../types';
import { normalizeSearchText } from './utils';
import { usePagedDocuments } from './usePagedDocuments';

const normalizeIdentity = (value?: string) => normalizeSearchText(value).replace(/[^a-z0-9]/g, '');
const sortPatients = (a: Patient, b: Patient) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id);

export function usePatientSearch(query: string, options: {
  page?: number;
  pageSize?: number;
  enabled?: boolean;
  origin?: EncProfileKey;
  revision?: number;
} = {}) {
  const { patients, isOnline, isSyncing, searchPatients } = useApp();
  const { page = 1, pageSize = 15, enabled = true, origin, revision = 0 } = options;
  const normalizedQuery = query.trim();
  const [debounced, setDebounced] = useState(normalizedQuery);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(normalizedQuery), 240);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery]);

  const waiting = isOnline && normalizedQuery !== debounced;
  const search = useCallback((_kind: string, params: URLSearchParams, signal: AbortSignal) =>
    searchPatients(params, signal), [searchPatients]);
  const name = normalizeSearchText(normalizedQuery);
  const identity = normalizeIdentity(name);
  const result = usePagedDocuments<Patient>({
    kind: 'patients',
    page, pageSize,
    online: isOnline,
    enabled: enabled && !waiting,
    params: { search: debounced, origin },
    localRecords: patients,
    normalize: rows => rows,
    filterLocal: patient => (!origin || (patient.origin ?? 'neuromobius') === origin)
      && (normalizeSearchText(patient.name).includes(name)
        || (!!identity && normalizeIdentity(patient.identityCard).includes(identity))),
    sortLocal: sortPatients,
    fetchDocumentPage: search,
    refreshKey: `${revision}:${isSyncing}`,
  });
  if (!enabled || waiting) return { ...result, items: [], loading: enabled && waiting, failed: false };
  return result;
}
