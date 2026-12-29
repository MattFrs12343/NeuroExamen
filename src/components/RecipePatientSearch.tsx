import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Patient } from '../types';
import { hasIdentity, normalizeSearchText } from '../lib/utils';
import { Input } from './ui/input';

interface RecipePatientSearchProps {
  patients: Patient[];
  selected?: Patient;
  compactSelected?: boolean;
  newDocumentLabel: string;
  onSelect: (id: string) => void;
}

export function RecipePatientSearch({ patients, selected, compactSelected, newDocumentLabel, onSelect }: RecipePatientSearchProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const name = normalizeSearchText(query.trim());
  const cpf = name.replace(/[^a-z0-9]/g, '');
  const matches = name ? patients.filter(patient => {
    const identity = normalizeSearchText(patient.identityCard).replace(/[^a-z0-9]/g, '');
    return normalizeSearchText(patient.name).includes(name) || (cpf && identity.includes(cpf));
  }).slice(0, 20) : [];

  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
      <label htmlFor="recipe-patient-search" className="block text-sm font-semibold">{t('history_search')}</label>
      <Input id="recipe-patient-search" autoComplete="off" placeholder={t('ord_filter_pat_placeholder')} value={query}
        onChange={e => setQuery(e.target.value)} />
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
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          {!compactSelected && <div className="text-sm">
            <strong className="block">{selected.name}</strong>
            {hasIdentity(selected.identityCard) && <span className="block text-slate-600">CPF {selected.identityCard}</span>}
            {selected.age != null && <span className="block text-slate-600">{t('pat_col_age')} {selected.age}</span>}
          </div>}
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#1e4a5c]/25 bg-white px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            onClick={() => { setQuery(''); onSelect(''); }}>
            <ArrowLeft size={18} className="shrink-0" aria-hidden="true" />
            {t('recipe_back_to_patients')}
          </button>
          <p className="text-sm leading-relaxed text-slate-700">{t('recipe_new_patient_hint', { action: newDocumentLabel })}</p>
        </div>
      )}
    </section>
  );
}
