import { useId } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from './ui/input';

interface PatientSearchFieldProps {
  id?: string;
  compact?: boolean;
  type?: 'text' | 'search';
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}

export function PatientSearchField({ id, type = 'text', placeholder, value, onChange, compact = false }: PatientSearchFieldProps) {
  const { t } = useTranslation();
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={inputId} className={compact ? 'sr-only' : 'block text-sm font-semibold text-slate-700'}>{t('history_search')}</label>
      <div className="relative">
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-primary" />
        <Input id={inputId} type={type} autoComplete="off"
          className={compact
            ? 'h-12 min-w-0 rounded-xl border-[#c8d9ed] bg-white/95 pl-11 shadow-[0_8px_20px_-12px_rgba(42,96,156,0.4)]'
            : 'h-12 min-w-0 rounded-lg border-slate-300 bg-white pl-10'}
          placeholder={placeholder ?? t('ord_filter_pat_placeholder')} value={value}
          onChange={event => onChange(event.target.value)} />
      </div>
    </div>
  );
}
