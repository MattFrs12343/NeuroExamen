import { useId } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from './ui/input';

interface PatientSearchFieldProps {
  id?: string;
  type?: 'text' | 'search';
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}

export function PatientSearchField({ id, type = 'text', placeholder, value, onChange }: PatientSearchFieldProps) {
  const { t } = useTranslation();
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-semibold text-slate-700">{t('history_search')}</label>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-primary" />
        <Input id={inputId} type={type} autoComplete="off"
          className="h-12 min-w-0 rounded-lg border-slate-300 bg-white pl-10"
          placeholder={placeholder ?? t('ord_filter_pat_placeholder')} value={value}
          onChange={event => onChange(event.target.value)} />
      </div>
    </div>
  );
}
