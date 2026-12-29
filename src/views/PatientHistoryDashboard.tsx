import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, Search, Users, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ViewType } from '../types';

import { DashboardGreeting } from '../components/DashboardGreeting';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { normalizeSearchText } from '../lib/utils';

const PAGE_SIZE = 10;

// Sin esto, buscar "jose" no encontraba a un paciente guardado como "José"
// en la pantalla principal (mismo bug ya corregido en las demás listas —
// ver normalizeSearchText en lib/utils.ts).
const normalizeName = (value: string) => normalizeSearchText(value).trim().replace(/\s+/g, ' ');
const normalizeIdentity = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

type HistoryDocument = {
  key: string;
  label: string;
  patientName?: string;
  date?: string | null;
  open: () => void;
};

type HistoryEntry = {
  name: string;
  documents: HistoryDocument[];
};

export function PatientHistoryDashboard() {
  const { t, i18n } = useTranslation();
  const app = useApp();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const language = i18n.resolvedLanguage || i18n.language || 'pt';
  const view = t('history_view');
  const documents = t('history_documents');
  const unlinked = t('history_unlinked');
  const history = new Map<string, HistoryEntry>();
  const unmatched: HistoryDocument[] = [];

  function add<T extends { id: string; patientName?: string; patientId?: string | null; patientIdentityCard?: string }>(
    items: T[],
    label: string,
    viewType: ViewType,
    edit: (item: T) => void,
    date: (item: T) => string | null | undefined,
  ) {
    for (const item of items) {
      const record = {
        key: `${viewType}:${item.id}`,
        label: t(label),
        patientName: item.patientName,
        date: date(item),
        open: () => {
          edit(item);
          app.setCurrentView(viewType);
        },
      };
      const identity = normalizeIdentity(item.patientIdentityCard ?? '');
      const matches = !item.patientId && identity
        ? app.patients.filter(patient => normalizeIdentity(patient.identityCard ?? '') === identity)
        : [];
      const id = item.patientId || (matches.length === 1 ? matches[0].id : undefined);
      if (!id) {
        unmatched.push(record);
        continue;
      }

      const entry = history.get(id) ?? {
        name: app.patients.find(patient => patient.id === id)?.name || item.patientName || id,
        documents: [],
      };
      entry.documents.push(record);
      history.set(id, entry);
    }
  }

  add(app.orders, 'nav_orders', 'new-order', app.setActiveOrderForEdit, item => item.date);
  add(app.recetas, 'nav_recetas', 'new-receta', app.setActiveRecetaForEdit, item => item.date);
  add(app.recetasEspeciais, 'nav_recetas_controladas', 'new-receta-especial', app.setActiveRecetaEspecialForEdit, item => item.printDate);
  add(app.receituarios, 'nav_receituario', 'new-receituario', app.setActiveReceituarioForEdit, item => item.date);
  add(app.laudos, 'nav_laudos', 'new-laudo', app.setActiveLaudoForEdit, item => item.date);
  add(app.atestados, 'nav_atestados', 'new-atestado', app.setActiveAtestadoForEdit, item => item.careDate);
  add(app.encaminhamentos, 'nav_encaminhamentos', 'new-encaminhamento', app.setActiveEncaminhamentoForEdit, item => item.date);
  add(app.formulaLeites, 'nav_formula_leite', 'new-formula-leite', app.setActiveFormulaLeiteForEdit, item => item.footerDate || item.firstConsultDate);

  for (const patient of app.patients) {
    if (!history.has(patient.id)) history.set(patient.id, { name: patient.name, documents: [] });
  }

  const byDate = (a?: HistoryDocument, b?: HistoryDocument) => (b?.date ?? '').localeCompare(a?.date ?? '');
  for (const entry of history.values()) entry.documents.sort(byDate);
  unmatched.sort(byDate);

  const rows = [...history]
    .filter(([, entry]) => normalizeName(entry.name).includes(normalizeName(query)))
    .sort(([, a], [, b]) => byDate(a.documents[0], b.documents[0]) || a.name.localeCompare(b.name, language));
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(start, start + PAGE_SIZE);
  const documentCount = [...history.values()].reduce((total, entry) => total + entry.documents.length, 0);
  const numberFormat = new Intl.NumberFormat(language);
  const detail = selected === 'unlinked' ? { name: unlinked, documents: unmatched } : history.get(selected ?? '');
  const formatDate = (value?: string | null) => {
    if (!value) return t('history_no_date');
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(language, { timeZone: 'UTC' });
  };

  return (
    <section className="patient-history mx-auto max-w-5xl space-y-6">
      <DashboardGreeting />
      {detail && (
        <Button variant="ghost" className="rounded-full text-primary" onClick={() => setSelected(null)}>
          <ArrowLeft size={16} aria-hidden="true" /> {t('history_back')}
        </Button>
      )}
      {!detail && (
        <div className="space-y-2 rounded-xl border border-[#1e4a5c]/30 bg-white px-4 py-4 shadow-sm sm:px-5">
          <label htmlFor="panel-patient-search" className="block text-base font-semibold text-primary">
            {t('history_search')}
          </label>
          <div className="relative">
            <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-primary" aria-hidden="true" />
            <Input id="panel-patient-search" type="search" autoComplete="off" placeholder={t('new_order_pat_search')}
              className="h-12 rounded-lg border-slate-400 bg-white pl-11 text-base focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          {detail ? <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><FileText size={18} aria-hidden="true" /></span>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{detail.name}</h2>
              <p className="text-xs text-slate-600">{documents} <strong className="tabular-nums">{numberFormat.format(detail.documents.length)}</strong></p>
            </div>
          </div> : (
            <>
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900">{t('history_title')}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5"><Users size={14} className="text-primary" aria-hidden="true" />{t('nav_patients')} <strong className="tabular-nums text-slate-900">{numberFormat.format(history.size)}</strong></span>
                  <span className="inline-flex items-center gap-1.5"><FileText size={14} className="text-primary" aria-hidden="true" />{documents} <strong className="tabular-nums text-slate-900">{numberFormat.format(documentCount)}</strong></span>
                </div>
              </div>

            </>
          )}
        </div>
        <div>
          {detail ? (
            <ul className="divide-y divide-slate-100">
              {detail.documents.map(record => (
                <li key={record.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-slate-900"><FileText size={15} className="text-primary" aria-hidden="true" />{record.label}</div>
                    <div className="text-sm text-slate-600">{formatDate(record.date)}</div>
                    {selected === 'unlinked' && record.patientName && (
                      <div className="text-sm text-slate-600">{record.patientName}</div>
                    )}
                  </div>
                  <Button variant="ghost" className="rounded-full text-primary" onClick={record.open}>{t('history_open')}</Button>
                </li>
              ))}
            </ul>
          ) : rows.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {visibleRows.map(([id, entry]) => (
                <li key={id}>
                  <button type="button" className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-slate-100 motion-reduce:transition-none sm:gap-4 sm:px-6"
                    aria-label={view + " - " + entry.name} onClick={() => app.openPatientHistory(id, 'dashboard')}>
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {entry.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase(language)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-slate-900">{entry.name}</span>
                      <span className="mt-0.5 block text-xs tabular-nums text-slate-600">
                        {t('history_latest')} {formatDate(entry.documents[0]?.date)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs tabular-nums text-slate-700">
                      {numberFormat.format(entry.documents.length)} <span className="sr-only sm:not-sr-only">{documents}</span>
                    </span>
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
      </div>
      {!detail && pageCount > 1 && (
        <nav aria-label={t("history_pagination")} className="flex flex-wrap items-center justify-between gap-3">
          <span aria-live="polite" className="text-sm tabular-nums text-slate-600">
            {t("history_page", { current: numberFormat.format(currentPage), total: numberFormat.format(pageCount) })}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{t("history_previous")}</Button>
            <Button variant="outline" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>{t("history_next")}</Button>
          </div>
        </nav>
      )}
      {!detail && unmatched.length > 0 && (
        <Button variant="outline" onClick={() => setSelected('unlinked')}>
          {unlinked} ({unmatched.length})
        </Button>
      )}
    </section>
  );
}