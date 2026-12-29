import { DocumentSearchFilters, type DateSearchFilters } from './DocumentSearchFilters';
import { Button } from './ui/button';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Patient } from '../types';
import { hasIdentity, normalizeSearchText } from '../lib/utils';
import { PatientSearchField } from './PatientSearchField';

interface RecipePatientSearchProps {
  patients: Patient[];
  selected?: Patient;
  filters?: DateSearchFilters;
  listQuery?: { value: string; onChange: (value: string) => void };
  newDocumentLabel: string;
  onNewPatient: () => void;
  onSelect: (id: string) => void;
}

export function RecipePatientSearch({ patients, selected, filters, listQuery, newDocumentLabel, onNewPatient, onSelect }: RecipePatientSearchProps) {
  const { t } = useTranslation();
  const [localQuery, setLocalQuery] = useState('');
  const query = listQuery?.value ?? localQuery;
  const setQuery = listQuery?.onChange ?? setLocalQuery;
  const name = normalizeSearchText(query.trim());
  const cpf = name.replace(/[^a-z0-9]/g, '');
  const matches = name ? patients.filter(patient => {
    const identity = normalizeSearchText(patient.identityCard).replace(/[^a-z0-9]/g, '');
    return normalizeSearchText(patient.name).includes(name) || (cpf && identity.includes(cpf));
  }).slice(0, 20) : [];

  return (
    <DocumentSearchFilters
      {...(!selected && filters && {
        ...filters,
        onClear: () => { setQuery(''); filters.onClear(); },
      })}
      patientControl={
        <div className="min-w-0">
          <PatientSearchField id="recipe-patient-search" value={query} onChange={setQuery} />
          {matches.length > 0 && (
            <ul className="mt-2 max-h-64 divide-y overflow-auto rounded-lg border border-slate-200">
              {matches.map(patient => (
                <li key={patient.id}>
                  <button type="button" className="w-full rounded px-2 py-2 text-left text-sm hover:bg-slate-100"
                    onClick={() => { onSelect(patient.id); setQuery(''); }}>
                    {patient.name}{hasIdentity(patient.identityCard) && <span className="ml-2 text-slate-500">{patient.identityCard}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      }
    >
      {selected && (
        <div className="mt-3 grid gap-2 border-t border-slate-200 pt-3 sm:flex sm:flex-wrap">
          <Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal text-left text-primary"
            onClick={() => { setQuery(''); onSelect(''); }}>
            <ArrowLeft size={18} className="shrink-0" aria-hidden="true" />
            {t('recipe_back_to_patients')}
          </Button>
          <Button type="button" className="min-h-11 max-w-full whitespace-normal text-left" onClick={onNewPatient}>
            <UserPlus size={18} className="shrink-0" aria-hidden="true" />
            {t('recipe_new_patient_action', { action: newDocumentLabel })}
          </Button>
        </div>
      )}
    </DocumentSearchFilters>
  );
}
