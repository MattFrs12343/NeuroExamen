import type { ReactNode } from 'react';
import Paper from '@mui/material/Paper';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { PatientSearchField } from './PatientSearchField';

interface FilterValue {
  value: string;
  onChange: (value: string) => void;
}

interface DocumentSearchFiltersProps {
  patient?: FilterValue;
  start: FilterValue;
  end: FilterValue;
  extra?: ReactNode;
  onApply: () => void;
  onClear: () => void;
}

export function DocumentSearchFilters({ patient, start, end, extra, onApply, onClear }: DocumentSearchFiltersProps) {
  const { t } = useTranslation();
  return (
    <Paper component="section" elevation={0} aria-label={t('ord_filter_title')}
      className="rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
        {patient && <PatientSearchField {...patient} />}
        {([{ label: 'ord_filter_start', field: start }, { label: 'ord_filter_end', field: end }] as const).map(({ label, field }) => (
          <label key={label} className="block min-w-0 space-y-1.5 text-sm font-semibold text-slate-700">
            <span className="block">{t(label)}</span>
            <Input type="date" className="block h-12 min-w-0 rounded-lg border-slate-300 bg-white font-normal"
              value={field.value} onChange={event => field.onChange(event.target.value)} />
          </label>
        ))}
        {extra}
        <div className={`flex flex-wrap items-center justify-end gap-2 ${patient && !extra ? '' : 'sm:col-span-2 xl:col-span-1'}`}>
          <Button type="button" variant="ghost" onClick={onClear} className="min-h-11">
            {t('ord_filter_clear')}
          </Button>
          <Button type="button" onClick={onApply} className="min-h-11">
            {t('ord_filter_btn')}
          </Button>
        </div>
      </div>
    </Paper>
  );
}
