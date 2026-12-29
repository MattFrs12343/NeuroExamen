import Paper from '@mui/material/Paper';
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
  newDocumentLabel: string;
  onNewPatient: () => void;
  onSelect: (id: string) => void;
}

export function RecipePatientSearch({ patients, selected, newDocumentLabel, onNewPatient, onSelect }: RecipePatientSearchProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const name = normalizeSearchText(query.trim());
  const cpf = name.replace(/[^a-z0-9]/g, '');
  const matches = name ? patients.filter(patient => {
    const identity = normalizeSearchText(patient.identityCard).replace(/[^a-z0-9]/g, '');
    return normalizeSearchText(patient.name).includes(name) || (cpf && identity.includes(cpf));
  }).slice(0, 20) : [];

  return (
    <Paper component="section" elevation={0} className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
      <PatientSearchField id="recipe-patient-search" value={query} onChange={setQuery} />
      {name && (matches.length ? (
        <ul className="max-h-64 divide-y overflow-auto">
          {matches.map(patient => (
            <li key={patient.id}>
              <button type="button" className="w-full rounded px-2 py-2 text-left text-sm hover:bg-slate-100"
                onClick={() => { onSelect(patient.id); setQuery(''); }}>
                {patient.name}{hasIdentity(patient.identityCard) && <span className="ml-2 text-slate-500">{patient.identityCard}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : null)}
      {selected && (
        <div className="grid gap-2 border-t border-slate-200 pt-3 sm:flex sm:flex-wrap">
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
    </Paper>
  );
}
