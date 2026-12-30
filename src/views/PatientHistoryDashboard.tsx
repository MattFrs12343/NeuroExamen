import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Search, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DashboardGreeting } from '../components/DashboardGreeting';
import { DocumentSearchFilters } from '../components/DocumentSearchFilters';
import { Button } from '../components/ui/button';
import { PatientSearchField } from '../components/PatientSearchField';
import { normalizeSearchText } from '../lib/utils';

const PAGE_SIZE = 10;

export function PatientHistoryDashboard() {
  const { t, i18n } = useTranslation();
  const { patients, openPatientHistory } = useApp();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const language = i18n.resolvedLanguage || i18n.language || 'pt';
  const nameQuery = normalizeSearchText(query).trim().replace(/\s+/g, ' ');
  const identityQuery = nameQuery.replace(/[^a-z0-9]/g, '');
  const rows = patients.filter(patient =>
    normalizeSearchText(patient.name).includes(nameQuery) ||
    (identityQuery && normalizeSearchText(patient.identityCard).replace(/[^a-z0-9]/g, '').includes(identityQuery)),
  ).sort((a, b) => a.name.localeCompare(b.name, language));
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(start, start + PAGE_SIZE);
  const numberFormat = new Intl.NumberFormat(language);

  return (
    <section className="patient-history mx-auto max-w-5xl space-y-6">
      <DashboardGreeting />
      <DocumentSearchFilters patientControl={
        <PatientSearchField id="panel-patient-search" type="search" placeholder={t('new_order_pat_search')}
          value={query} onChange={value => { setQuery(value); setPage(1); }} />
      } />
      <div className="overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-white">
        <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">{t('history_title')}</h2>
          <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Users size={14} className="text-primary" aria-hidden="true" />
            {t('nav_patients')} <strong className="tabular-nums text-slate-900">{numberFormat.format(patients.length)}</strong>
          </span>
        </div>
        {rows.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {visibleRows.map(patient => (
              <li key={patient.id}>
                <button type="button" className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-6"
                  aria-label={`${t('history_view')} - ${patient.name}`} onClick={() => openPatientHistory(patient.id, 'dashboard')}>
                  <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {patient.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase(language)}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">{patient.name}</span>
                  <ChevronRight size={17} className="shrink-0 text-slate-500" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-slate-600">
          <Search size={21} className="text-primary" aria-hidden="true" />
          <p>{t(query.trim() ? 'history_no_results' : 'history_empty')}</p>
        </div>}
      </div>
      {pageCount > 1 && (
        <nav aria-label={t('history_pagination')} className="flex flex-wrap items-center justify-between gap-3">
          <span aria-live="polite" className="text-sm tabular-nums text-slate-600">
            {t('history_page', { current: numberFormat.format(currentPage), total: numberFormat.format(pageCount) })}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{t('history_previous')}</Button>
            <Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{t('history_next')}</Button>
          </div>
        </nav>
      )}
    </section>
  );
}
