import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Paper from '@mui/material/Paper';
import IconButton from '@mui/material/IconButton';
import ListItemButton from '@mui/material/ListItemButton';
import Tooltip from '@mui/material/Tooltip';
import {
  ArrowLeft, FileCheck, FileText, Files, FolderOpen, Milk, NotebookPen, Pill, Plus, Printer,
  Scale, ShieldAlert, Stethoscope, UserRound, type LucideIcon,
} from 'lucide-react';
import { useApp, type PatientHistoryOrigin } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { useRecipeHistory } from '../lib/useRecipeHistory';
import { richTextToPlain } from '../lib/richText';
import { normalizeSearchText } from '../lib/utils';
import type { ViewType } from '../types';

const categories = [
  ['recetas', 'nav_recetas_no_controladas'],
  ['recetas-especiais', 'nav_recetas_controladas'],
  ['receituarios', 'nav_receituario'],
  ['orders', 'nav_orders'],
  ['laudos', 'nav_laudos'],
  ['atestados', 'nav_atestados'],
  ['encaminhamentos', 'nav_encaminhamentos'],
  ['formula-leite', 'nav_formula_leite'],
] as const;

type Category = typeof categories[number][0];

const categoryIcons: Record<Category, LucideIcon> = {
  recetas: Pill,
  'recetas-especiais': ShieldAlert,
  receituarios: NotebookPen,
  orders: FileText,
  laudos: Scale,
  atestados: FileCheck,
  encaminhamentos: Stethoscope,
  'formula-leite': Milk,
};
type DocumentFields = { id: string; createdBy: string; clinicName?: string };
type Card = DocumentFields & {
  category: Category;
  date?: string | null;
  summary: string;
  open: () => void;
  print: () => void | Promise<void>;
};

const PAGE_SIZE = 15;
const normalizeIdentity = (value?: string) => normalizeSearchText(value).replace(/[^a-z0-9]/g, '');
const sortDate = (value?: string | null) => {
  if (!value) return 0;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value);
  return Date.parse(br ? `${br[3]}-${br[2]}-${br[1]}` : value) || 0;
};

export function PatientHistory() {
  const app = useApp();
  const { t } = useTranslation();
  const patient = app.patients.find(row => row.id === app.patientHistory?.id);
  const origin = app.patientHistory?.origin ?? 'dashboard';
  if (!patient) return <Button type="button" variant="outline" onClick={() => app.setCurrentView(origin)}>{t('history_back')}</Button>;
  return <PatientDocumentCards key={patient.id + ':' + origin} patientId={patient.id} origin={origin} />;
}

export function PatientDocumentCards({ patientId, origin, embedded = false }: {
  patientId: string;
  origin: PatientHistoryOrigin;
  embedded?: boolean;
}) {
  const app = useApp();
  const { t, i18n } = useTranslation();
  const patient = app.patients.find(row => row.id === patientId)!;
  const [category, setCategory] = useState<Category | 'all'>(origin === 'dashboard' ? 'all' : origin);
  const [page, setPage] = useState(1);
  const [printError, setPrintError] = useState(false);
  const records: Card[] = [];
  const matches = (item: { patientId?: string | null; patientIdentityCard?: string }) => {
    if (item.patientId) return item.patientId === patientId;
    const identity = normalizeIdentity(item.patientIdentityCard);
    return identity !== '' && identity === normalizeIdentity(patient.identityCard)
      && app.patients.filter(row => normalizeIdentity(row.identityCard) === identity).length === 1;
  };
  const { fetchDocumentPage } = app;
  const requests = useMemo(() => {
    const forPatient = <T,>(kind: string, includeLegacy = false) => async (id: string, signal: AbortSignal) => {
      const params = new URLSearchParams({ patientId: id });
      if (includeLegacy) params.set('includeLegacy', '1');
      const result = await fetchDocumentPage(kind, params, signal);
      if (!Array.isArray(result)) throw new Error('Invalid history response');
      return result as T[];
    };
    return {
      orders: forPatient<(typeof app.orders)[number]>('orders'),
      receituarios: forPatient<(typeof app.receituarios)[number]>('receituarios'),
      laudos: forPatient<(typeof app.laudos)[number]>('laudos', true),
      atestados: forPatient<(typeof app.atestados)[number]>('atestados'),
      encaminhamentos: forPatient<(typeof app.encaminhamentos)[number]>('encaminhamentos'),
      formulaLeite: forPatient<(typeof app.formulaLeites)[number]>('formula-leite'),
    };
  }, [fetchDocumentPage]);
  const enabled = (kind: Category) => !embedded || origin === kind ? patientId : undefined;
  const historyOptions = { matches, syncVersion: app.pendingSyncCount };
  const normal = useRecipeHistory(enabled('recetas'), app.recetas, app.isOnline, app.fetchPatientRecetas, historyOptions);
  const controlled = useRecipeHistory(enabled('recetas-especiais'), app.recetasEspeciais, app.isOnline, app.fetchPatientRecetasEspeciais, historyOptions);
  const orders = useRecipeHistory(enabled('orders'), app.orders, app.isOnline, requests.orders, historyOptions);
  const receituarios = useRecipeHistory(enabled('receituarios'), app.receituarios, app.isOnline, requests.receituarios, historyOptions);
  const laudos = useRecipeHistory(enabled('laudos'), app.laudos, app.isOnline, requests.laudos, historyOptions);
  const atestados = useRecipeHistory(enabled('atestados'), app.atestados, app.isOnline, requests.atestados, historyOptions);
  const encaminhamentos = useRecipeHistory(enabled('encaminhamentos'), app.encaminhamentos, app.isOnline, requests.encaminhamentos, historyOptions);
  const formulaLeite = useRecipeHistory(enabled('formula-leite'), app.formulaLeites, app.isOnline, requests.formulaLeite, historyOptions);
  const add = <T extends DocumentFields,>(
    rows: T[], kind: Category, editView: ViewType, select: (item: T) => void,
    print: (item: T) => void | Promise<void>, date: (item: T) => string | null | undefined, summary: (item: T) => string,
  ) => {
    for (const item of rows) {
      records.push({
        ...item, category: kind, date: date(item), summary: summary(item),
        open: () => { select(item); app.setCurrentView(editView); },
        print: () => print(item),
      });
    }
  };

  add(normal.rows, 'recetas', 'new-receta', app.setActiveRecetaForEdit, app.triggerDirectPrintReceta,
    row => row.date, row => row.medications.map(item => richTextToPlain(item.text)).join('\n'));
  add(controlled.rows, 'recetas-especiais', 'new-receta-especial', app.setActiveRecetaEspecialForEdit, app.triggerDirectPrintRecetaEspecial,
    row => row.printDate || row.createdAt,
    row => [row.medicationName, row.medicationConcentration, row.medicationQuantity, row.medicationPosology].filter(Boolean).map(richTextToPlain).join('\n'));
  add(receituarios.rows, 'receituarios', 'new-receituario', app.setActiveReceituarioForEdit, app.triggerDirectPrintReceituario,
    row => row.date, row => richTextToPlain(row.content));
  add(orders.rows, 'orders', 'new-order', app.setActiveOrderForEdit, app.triggerDirectPrint,
    row => row.date, row => row.exams.map(id => row.customExams?.[id]?.name || t(app.exams.find(exam => exam.id === id)?.name ?? id)).join('\n'));
  add(laudos.rows, 'laudos', 'new-laudo', app.setActiveLaudoForEdit, app.triggerDirectPrintLaudo,
    row => row.date, row => richTextToPlain(row.narrative));
  add(atestados.rows, 'atestados', 'new-atestado', app.setActiveAtestadoForEdit, app.triggerDirectPrintAtestado,
    row => row.careDate || row.issuedAt, row => richTextToPlain(row.observation));
  add(encaminhamentos.rows, 'encaminhamentos', 'new-encaminhamento', app.setActiveEncaminhamentoForEdit, app.triggerDirectPrintEncaminhamento,
    row => row.date, row => richTextToPlain(row.motivo));
  add(formulaLeite.rows, 'formula-leite', 'new-formula-leite', app.setActiveFormulaLeiteForEdit, app.triggerDirectPrintFormulaLeite,
    row => row.footerDate || row.firstConsultDate, row => richTextToPlain(row.solicitation));

  // Solo se listan los tipos de documento que el paciente realmente tiene:
  // el panel queda limpio y sin categorías vacías.
  const categoryCounts = new Map<Category, number>();
  for (const record of records) categoryCounts.set(record.category, (categoryCounts.get(record.category) ?? 0) + 1);
  const options = [
    { value: 'all' as const, label: t('history_documents'), count: records.length, icon: Files },
    ...categories
      .filter(([value]) => (categoryCounts.get(value) ?? 0) > 0)
      .map(([value, label]) => ({
        value, label: t(label), count: categoryCounts.get(value) ?? 0, icon: categoryIcons[value],
      })),
  ];
  const activeCategory = options.some(option => option.value === category) ? category : 'all';
  const filtered = records.filter(record => activeCategory === 'all' || record.category === activeCategory);
  const currentCategory = options.find(option => option.value === activeCategory)!;
  filtered.sort((a, b) => sortDate(b.date) - sortDate(a.date) || b.id.localeCompare(a.id, undefined, { numeric: true }));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const checks = [normal, controlled, orders, receituarios, laudos, atestados, encaminhamentos, formulaLeite];
  const loading = checks.some(item => item.loading);
  const failed = checks.filter(item => item.failed);
  const selectCategory = (next: Category | 'all') => { setCategory(next); setPage(1); };
  const addNew = activeCategory === 'recetas'
    ? { label: t('recetas_new_btn'), view: 'new-receta' as const, clear: () => app.setActiveRecetaForEdit(null) }
    : activeCategory === 'recetas-especiais'
      ? { label: t('new_receta_especial_title'), view: 'new-receta-especial' as const, clear: () => app.setActiveRecetaEspecialForEdit(null) }
      : activeCategory === 'receituarios'
        ? { label: t('receituarios_new_btn'), view: 'new-receituario' as const, clear: () => app.setActiveReceituarioForEdit(null) }
        : null;

  return (
    <section className="mx-auto max-w-6xl space-y-4" aria-labelledby="patient-history-name">
      {!embedded && <Button type="button" variant="ghost" onClick={() => app.setCurrentView(origin)}><ArrowLeft size={16} />{t('history_back')}</Button>}
      <div className="flex min-w-0 items-center gap-3 border-b border-slate-200 pb-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UserRound size={20} /></span>
        <div className="min-w-0">
          <h1 id="patient-history-name" className="break-words text-2xl font-bold">{patient.name}</h1>
          <p className="flex flex-wrap gap-x-3 text-sm text-slate-600">
            {patient.identityCard && <span>{t('laudo_doc_label')} {patient.identityCard}</span>}
            {patient.age != null && <span>{t('pat_col_age')} {patient.age}</span>}
            {patient.address && <span>{patient.address}</span>}
          </p>
        </div>
      </div>

      <div className={embedded ? 'grid gap-5' : 'grid items-start gap-5 md:grid-cols-[12rem_minmax(0,1fr)]'}>
        {!embedded && <nav className="hidden space-y-1 rounded-xl border border-slate-200 bg-white p-2 md:block" aria-label={t('history_documents')}>
          {options.map(({ value, label, count, icon: Icon }) => (
            <ListItemButton key={value} component="button" type="button" selected={activeCategory === value}
              aria-pressed={activeCategory === value} onClick={() => selectCategory(value)}
              className="min-h-10 w-full gap-2 rounded-md border-l-2 border-transparent px-2.5 py-1.5 text-left text-[13px] font-medium text-slate-700 aria-pressed:border-l-[#1e4a5c]">
              <Icon size={15} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1 break-words leading-tight">{label}</span>
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums text-slate-600">{count}</span>
            </ListItemButton>
          ))}
        </nav>}
        <div className="min-w-0 space-y-4">
          {!embedded && <label className="block space-y-1 md:hidden">
            <span className="text-xs font-semibold text-slate-600">{t('history_documents')}</span>
            <select value={activeCategory} onChange={event => selectCategory(event.target.value as Category | 'all')}
              className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800">
              {options.map(option => <option key={option.value} value={option.value}>{option.label} ({option.count})</option>)}
            </select>
          </label>}
          {!embedded && <Paper elevation={0} className={`${addNew ? 'flex' : 'hidden md:flex'} flex-wrap items-center justify-between gap-3 border border-slate-200 px-4 py-3 sm:px-5`}>
            <h2 className="hidden md:block text-base font-semibold text-slate-900">{currentCategory.label}</h2>
            {addNew && <Button type="button" size="sm" onClick={() => {
              addNew.clear();
              app.setRecipeHistoryPatientId(patientId);
              if (addNew.view === 'new-receituario') app.setDraftReceituarioPatientId(patientId);
              app.setCurrentView(addNew.view);
            }}><Plus size={15} />{addNew.label}</Button>}
          </Paper>}
          {loading && <p role="status" className="text-sm text-slate-600">{t('loading')}</p>}
          {failed.length > 0 && <div role="alert" className="text-sm text-red-700">{t('recipe_history_load_error')}{' '}
            <Button type="button" variant="ghost" onClick={() => failed.forEach(item => item.retry())}>{t('ord_page_retry')}</Button>
          </div>}
          {printError && <p role="alert" className="text-sm text-red-700">{t('order_header_logo_error')}</p>}
          {!loading && failed.length === 0 && filtered.length === 0 &&
            <Paper elevation={0} className="border border-slate-200 p-6 text-sm text-slate-600">{t('history_empty')}</Paper>}
          <ol className="relative ml-2 space-y-3 border-l-2 border-slate-200 pl-5 sm:ml-3 sm:pl-6" aria-label={t('history_documents')}>
            {filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map(record => {
              const kind = categories.find(([key]) => key === record.category)!;
              const KindIcon = categoryIcons[record.category];
              const date = sortDate(record.date);
              return (
                <li key={record.category + ':' + record.id} className="relative min-w-0">
                  <span aria-hidden="true" className="absolute -left-[2.1rem] top-3 grid h-6 w-6 place-items-center rounded-full bg-[#dbeaf1] text-primary sm:-left-[2.35rem]">
                    <KindIcon size={13} strokeWidth={1.8} />
                  </span>
                  <Paper elevation={0} className="overflow-hidden border border-slate-200">
                    <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-3 py-2.5 sm:px-4">
                      <div className="min-w-0 flex-1 basis-36">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h3 className="break-words text-sm font-semibold text-slate-900">{record.createdBy || t(kind[1])}</h3>
                          {record.createdBy && <span className="inline-flex items-center gap-1 rounded-md bg-[#eaf3f7] px-1.5 py-0.5 text-xs font-medium text-primary"><KindIcon size={12} strokeWidth={1.8} aria-hidden="true" />{t(kind[1])}</span>}
                        </div>
                        {record.clinicName && <p className="mt-1 break-words text-xs text-slate-600">{record.clinicName}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="mr-1 text-xs tabular-nums text-slate-600">{date ? new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC' }).format(date) : record.date || t('history_no_date')}</span>
                        <Tooltip title={t('history_open')}>
                          <IconButton aria-label={t('history_open')} size="small" color="primary" onClick={record.open}><FolderOpen size={17} /></IconButton>
                        </Tooltip>
                        <Tooltip title={t('print')}>
                          <IconButton aria-label={t('print')} size="small" color="primary" onClick={async () => {
                            setPrintError(false);
                            try { await record.print(); } catch { setPrintError(true); }
                          }}><Printer size={17} /></IconButton>
                        </Tooltip>
                      </div>
                    </header>
                    {record.summary && <div className="whitespace-pre-wrap break-words px-3 py-3 text-sm leading-relaxed text-slate-800 sm:px-4">{record.summary}</div>}
                  </Paper>
                </li>
              );
            })}
          </ol>
          {totalPages > 1 && <nav aria-label={t('history_pagination')} className="flex flex-wrap items-center justify-between gap-2">
            <span aria-live="polite" className="text-sm text-slate-600">{t('history_page', { current: currentPage, total: totalPages })}</span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{t('history_previous')}</Button>
              <Button type="button" variant="outline" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>{t('history_next')}</Button>
            </div>
          </nav>}
        </div>
      </div>
    </section>
  );
}
