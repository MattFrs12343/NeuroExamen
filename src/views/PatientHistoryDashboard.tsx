import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, PlusCircle, Search, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DashboardGreeting } from '../components/DashboardGreeting';
import { Button } from '../components/ui/button';
import { PatientSearchField } from '../components/PatientSearchField';
import { usePatientSearch } from '../lib/usePatientSearch';

const PAGE_SIZE = 10;

export function PatientHistoryDashboard() {
  const { t, i18n } = useTranslation();
  const { openPatientHistory, setActiveOrderForEdit, setCurrentView } = useApp();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const language = i18n.resolvedLanguage || i18n.language || 'pt';
  const { items: visibleRows, total, page: currentPage, totalPages: pageCount, loading, failed, retry } =
    usePatientSearch(query, { page, pageSize: PAGE_SIZE });
  const numberFormat = new Intl.NumberFormat(language);

  return (
    <section className="patient-history mx-auto max-w-5xl space-y-4 sm:space-y-6">
      <div className="px-0 sm:px-5">
        <DashboardGreeting panel />
        <PatientSearchField id="panel-patient-search" type="search" compact
          placeholder={t('ord_filter_pat_placeholder')}
          value={query} onChange={value => { setQuery(value); setPage(1); }} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Users size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">{t('history_title')}</h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                {t('nav_patients')} <strong className="tabular-nums text-slate-900">{loading ? '…' : failed ? '—' : numberFormat.format(total)}</strong>
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" className="h-10 w-full justify-center rounded-xl text-sm text-primary sm:h-9 sm:w-auto sm:rounded-lg"
            onClick={() => { setActiveOrderForEdit(null); setCurrentView('new-order'); }}>
            <PlusCircle size={16} aria-hidden="true" />
            {t('dash_new_order')}
          </Button>
        </div>
        <div className="border-t border-slate-100 px-4 sm:px-6">
          <div aria-hidden="true" className="mt-3 rounded-lg border border-slate-200/70 bg-[#eff4fb] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-600 sm:px-4">
            {t('history_patient')}
          </div>
        </div>
        {loading ? (
          <p role="status" className="px-4 py-8 text-sm text-slate-600 sm:px-6">{t('loading')}</p>
        ) : failed ? (
          <div role="alert" className="px-4 py-8 text-sm text-slate-600 sm:px-6">
            {t('document_list_load_error')} <Button type="button" variant="ghost" onClick={retry}>{t('ord_page_retry')}</Button>
          </div>
        ) : visibleRows.length > 0 ? (
          <ul className="divide-y divide-slate-100 px-1 pb-2 pt-1 sm:px-2">
            {visibleRows.map(patient => (
              <li key={patient.id}>
                <button type="button" className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-4"
                  aria-label={`${t('history_view')} - ${patient.name}`} onClick={() => openPatientHistory(patient.id, 'dashboard')}>
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E4A5C]/10 text-xs font-bold text-[#1E4A5C]">
                    {patient.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase(language)}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-slate-900 sm:text-sm">{patient.name}</span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-slate-600 sm:px-6">
          <Search size={21} className="text-primary" aria-hidden="true" />
          <p>{t(query.trim() ? 'history_no_results' : 'history_empty')}</p>
        </div>}
      </div>
      {pageCount > 1 && (
        <nav aria-label={t('history_pagination')} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span aria-live="polite" className="text-sm tabular-nums text-slate-600">
            {t('history_page', { current: numberFormat.format(currentPage), total: numberFormat.format(pageCount) })}
          </span>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" className="h-10 sm:h-9" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{t('history_previous')}</Button>
            <Button variant="outline" className="h-10 sm:h-9" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{t('history_next')}</Button>
          </div>
        </nav>
      )}
    </section>
  );
}
