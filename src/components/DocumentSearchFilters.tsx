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

export interface DateSearchFilters {
  start: FilterValue;
  end: FilterValue;
  onApply: () => void;
  onClear: () => void;
}

interface DocumentSearchFiltersProps extends Partial<DateSearchFilters> {
  patient?: FilterValue;
  patientControl?: ReactNode;
  extra?: ReactNode;
  children?: ReactNode;
}

export function DocumentSearchFilters({ patient, patientControl, start, end, extra, children, onApply, onClear }: DocumentSearchFiltersProps) {
  const { t } = useTranslation();
  const dates = start && end ? [{ label: 'ord_filter_start', field: start }, { label: 'ord_filter_end', field: end }] : [];
  const singleField = dates.length === 0 && !extra;
  return (
    <Paper component="section" elevation={0} aria-label={onApply ? t('ord_filter_title') : undefined}
      className="rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className={singleField ? "" : "grid min-w-0 items-start gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]"}>
        {patientControl ?? (patient && <PatientSearchField {...patient} />)}
        {dates.map(({ label, field }) => (
          <label key={label} className="block min-w-0 space-y-1.5 text-sm font-semibold text-slate-700">
            <span className="block">{t(label)}</span>
            <Input type="date" className="block h-12 min-w-0 rounded-lg border-slate-300 bg-white font-normal"
              value={field.value} onChange={event => field.onChange(event.target.value)} />
          </label>
        ))}
        {extra}
        {onClear && onApply && <div className={`flex flex-wrap items-center justify-end gap-2 sm:pt-7 ${(patient || patientControl) && !extra ? '' : 'sm:col-span-2 xl:col-span-1'}`}>
          <Button type="button" variant="ghost" onClick={onClear} className="min-h-11">
            {t('ord_filter_clear')}
          </Button>
          <Button type="button" onClick={onApply} className="min-h-11">
            {t('ord_filter_btn')}
          </Button>
        </div>}
      </div>
      {children}
    </Paper>
  );
}
