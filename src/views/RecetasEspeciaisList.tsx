import { PatientDocumentCards } from './PatientHistory';
import { RecipePatientSearch } from '../components/RecipePatientSearch';
import { useRecipeHistory } from '../lib/useRecipeHistory';
import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import type { RecetaEspecial } from '../types';
import {
  PlusCircle, Edit3, Printer, Pill, User, Copy,
  ChevronLeft, ChevronRight, Eye, Trash2, Activity, ShieldAlert, Download,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { WhatsAppIcon } from '../components/icons/WhatsAppIcon';
import { DetailDrawer } from '../components/DetailDrawer';
import { PrintOptionsModal } from '../components/PrintOptionsModal';
import { cn, getErrorMessage, hasIdentity } from '../lib/utils';
import { openWhatsApp, buildDocumentWhatsAppMessage, stripDoctorPrefix } from '../lib/whatsapp';
import { printSignedPdf } from '../lib/signedPdf';

const formatIssueDate = (date?: string | null) => {
  const [year, month, day] = date?.slice(0, 10).split('-') ?? [];
  return year && month && day ? `${day}/${month}/${year}` : '—';
};

const PAGE_SIZE = 15;

export const RecetasEspeciaisList: React.FC = () => {
  const { t } = useTranslation();
  const {
    recetasEspeciais, patients, recipeHistoryPatientId, setRecipeHistoryPatientId, fetchPatientRecetasEspeciais, isOnline, setCurrentView, triggerDirectPrintRecetaEspecial,
    deleteRecetaEspecial, setActiveRecetaEspecialForEdit, setRecetaEspecialTemplate,
    sncrPoolStatus, requestSncrNumeros,
  } = useApp();

  const [timeline, setTimeline] = useState(true);

  const [selected, setSelected] = useState<RecetaEspecial | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [requestingNumeros, setRequestingNumeros] = useState(false);

  const handleRequestNumeros = async () => {
    setRequestingNumeros(true);
    try {
      await requestSncrNumeros();
    } catch (e) {
      alert(t('save_error_msg', { message: getErrorMessage(e) }));
    } finally {
      setRequestingNumeros(false);
    }
  };


  const patient = patients.find(item => item.id === recipeHistoryPatientId);
  const history = useRecipeHistory(timeline ? undefined : patient?.id, recetasEspeciais, isOnline, fetchPatientRecetasEspeciais);
  const filtered = (patient ? history.rows : recetasEspeciais).filter(r => (!patient || r.patientId === patient.id))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id, undefined, { numeric: true }));

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(currentPage, totalPages);
  const paged      = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | '...')[] = [];
    const set = new Set([1, totalPages, safePage - 1, safePage, safePage + 1].filter(p => p >= 1 && p <= totalPages));
    let prev = 0;
    [...set].sort((a, b) => a - b).forEach(p => {
      if (p - prev > 1) pages.push('...');
      pages.push(p); prev = p;
    });
    return pages;
  }, [totalPages, safePage]);

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(t('confirm_delete', { name }))) return;
    try {
      await deleteRecetaEspecial(id);
      if (selected?.id === id) setSelected(null);
    } catch (err) { alert('Error: ' + getErrorMessage(err)); }
  };

  const [signingId, setSigningId] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<RecetaEspecial | null>(null);

  const handleSignPrint = async (receta: RecetaEspecial) => {
    setSigningId(receta.id);
    try {
      await printSignedPdf('recetas-especiais', receta.id, { vias: receta.via2 ? '2' : '1' });
    } catch (err) { alert(t('sign_pdf_error', { message: getErrorMessage(err) })); }
    finally { setSigningId(null); }
  };

  const handleSendWhatsApp = (receta: RecetaEspecial, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!receta.patientPhone?.trim()) { alert(t('whatsapp_phone_required')); return; }
    const message = buildDocumentWhatsAppMessage({
      patientName: receta.patientName,
      docTypeLabel: 'sua receita de controle especial',
      doctorName: stripDoctorPrefix(receta.createdBy),
      validationUrl: receta.validationUrl,
      token: receta.token,
      accessCode: receta.accessCode,
    });
    if (openWhatsApp(receta.patientPhone, message) === 'invalid-phone') { alert(t('whatsapp_phone_invalid')); return; }
  };

  const getInitials = (name: string) =>
    name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  // "Duplicar": precarga Nova Receita con esta receita como plantilla, SIN
  // activar modo edición — al guardar siempre crea una fila nueva (número
  // ANVISA real nuevo) y la receita original queda intacta en el historial.
  const handleDuplicate = (receta: RecetaEspecial) => {
    setActiveRecetaEspecialForEdit(null);
    setRecetaEspecialTemplate(receta);
    setCurrentView('new-receta-especial');
  };

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('recetas_especiais_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('recetas_especiais_subtitle')}</p>
        </div>
        <Button
          type="button"
          onClick={() => { setActiveRecetaEspecialForEdit(null); setRecetaEspecialTemplate(null); setCurrentView('new-receta-especial'); }}
          className="self-start sm:self-auto bg-[#1E4A5C] hover:bg-[#163848] shadow-sm hover:shadow-md transition-all"
        >
          <PlusCircle size={16} strokeWidth={2} />
          {t('recetas_especiais_new_btn')}
        </Button>
      </div>

      {/* ── SNCR / ANVISA — pool de numerações ───────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/95 ring-1 ring-white/40 px-5 py-3.5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <ShieldAlert size={16} className="text-[#1E4A5C] shrink-0" />
          <span className="font-semibold text-slate-900">
            {t('sncr_pool_available', { count: sncrPoolStatus?.available ?? 0 })}
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-500">
            {t('sncr_pool_requests_month', {
              used: sncrPoolStatus?.requestsThisMonth ?? 0,
              limit: sncrPoolStatus?.requestsLimit ?? 3,
            })}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={requestingNumeros}
          onClick={handleRequestNumeros}
          className="border-[#1E4A5C]/20 text-[#1E4A5C] hover:bg-[#1E4A5C]/8"
        >
          <Download size={14} />
          {t('sncr_request_btn')}
        </Button>
      </div>

      <RecipePatientSearch patients={patients} newDocumentLabel={t('recetas_especiais_new_btn')} compactSelected={timeline} selected={patient} onSelect={id => {
        setRecipeHistoryPatientId(id);
        setTimeline(true);
        setCurrentPage(1);
      }} />

      {patient && <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={() => setTimeline(value => !value)}>
          {t(timeline ? 'history_list_view' : 'history_timeline_view')}
        </Button>
      </div>}
      {patient && timeline ? (
        <PatientDocumentCards key={patient.id} patientId={patient.id} origin="recetas-especiais" embedded />
      ) : <>
      {history.loading && <p role="status" className="text-sm text-slate-600">{t('loading')}</p>}
      {history.failed && (
        <div role="alert" className="text-sm text-slate-600">
          {t('recipe_history_load_error')}
          <Button variant="ghost" size="sm" onClick={history.retry}>{t('ord_page_retry')}</Button>
        </div>
      )}
      {!history.loading && !history.failed && (
      <>
      {/* ── Table ──────────────────────────────────────────────────────── */}
      <div className="bg-white/95 rounded-2xl border border-white/70 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 overflow-hidden">
        <div className="hidden xl:block overflow-x-auto">
          <table className="w-full text-left data-table">
            <thead>
              <tr className="border-b border-slate-100">
                {[t('pat_col_name'), t('date'), t('receta_especial_med_name'), t('ord_col_doctor'), t('actions')].map((h, i) => (
                  <th key={i} className="px-6 py-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                        <Pill size={24} className="text-slate-400" />
                      </div>
                      <p className="text-sm font-semibold text-slate-600">{t(patient ? 'recipe_history_empty' : 'recipe_list_empty')}</p>
                    </div>
                  </td>
                </tr>
              ) : paged.map(receta => (
                <tr key={receta.id}
                  className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                  onClick={() => setSelected(receta)}
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#1E4A5C]/10 text-[#1E4A5C] text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(receta.patientName)}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{receta.patientName}</p>
                        <p className="text-xs text-slate-400">{hasIdentity(receta.patientIdentityCard) ? `CPF: ${receta.patientIdentityCard}` : ''}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600">{formatIssueDate(receta.createdAt)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Pill size={13} className="text-slate-300" />
                      <span className="text-sm font-medium text-slate-600 truncate max-w-[220px]">{receta.medicationName || '—'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Activity size={13} className="text-slate-300" />
                      <span className="text-xs text-slate-500 truncate max-w-[120px]">{receta.createdBy}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-0.5">
                      <button
                        title={t('ord_tooltip_view')}
                        onClick={e => { e.stopPropagation(); setSelected(receta); }}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#1E4A5C] hover:bg-[#1E4A5C]/8 transition-all">
                        <Eye size={15} />
                      </button>
                      <button
                        title={t('edit')}
                        onClick={e => { e.stopPropagation(); setActiveRecetaEspecialForEdit(receta); setCurrentView('new-receta-especial'); }}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all">
                        <Edit3 size={15} />
                      </button>
                      <button
                        title={t('receta_especial_duplicate_btn')}
                        onClick={e => { e.stopPropagation(); handleDuplicate(receta); }}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#1E4A5C] hover:bg-[#1E4A5C]/8 transition-all">
                        <Copy size={15} />
                      </button>
                      <button
                        title={t('print')}
                        onClick={e => { e.stopPropagation(); setPrintTarget(receta); }}
                        className="p-2 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-all">
                        <Printer size={15} />
                      </button>
                      <button
                        title={t('whatsapp_send_btn')}
                        onClick={e => handleSendWhatsApp(receta, e)}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#25D366] hover:bg-[#25D366]/8 transition-all">
                        <WhatsAppIcon size={15} />
                      </button>
                      <button
                        title={t('delete')}
                        onClick={e => { e.stopPropagation(); handleDelete(receta.id, receta.patientName); }}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Mobile cards ─────────────────────────────────────────────── */}
        <div className="xl:hidden divide-y divide-slate-100">
          {paged.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-semibold text-slate-600">{t(patient ? 'recipe_history_empty' : 'recipe_list_empty')}</p>
            </div>
          ) : paged.map(receta => (
            <div key={receta.id} className="p-4 active:bg-slate-50" onClick={() => setSelected(receta)}>
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#1E4A5C]/10 text-[#1E4A5C] text-sm font-bold flex items-center justify-center shrink-0">
                  {getInitials(receta.patientName)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 leading-snug">{receta.patientName}</p>
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5 text-xs text-slate-400">
                    {hasIdentity(receta.patientIdentityCard) && <span>CPF: {receta.patientIdentityCard}</span>}
                    <span>{formatIssueDate(receta.createdAt)}</span>
                    <span className="inline-flex items-center gap-1 truncate max-w-[180px]"><Pill size={11} />{receta.medicationName || '—'}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-stretch gap-1.5 mt-3 pt-3 border-t border-slate-100" onClick={e => e.stopPropagation()}>
                <button aria-label={t('ord_tooltip_view')} onClick={() => setSelected(receta)}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-[#1E4A5C]/10 active:text-[#1E4A5C] transition-colors">
                  <Eye size={18} />
                </button>
                <button aria-label={t('edit')} onClick={() => { setActiveRecetaEspecialForEdit(receta); setCurrentView('new-receta-especial'); }}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-slate-200 transition-colors">
                  <Edit3 size={18} />
                </button>
                <button aria-label={t('receta_especial_duplicate_btn')} onClick={() => handleDuplicate(receta)}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-[#1E4A5C]/10 active:text-[#1E4A5C] transition-colors">
                  <Copy size={18} />
                </button>
                <button aria-label={t('print')} onClick={() => setPrintTarget(receta)}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-emerald-100 active:text-emerald-600 transition-colors">
                  <Printer size={18} />
                </button>
                <button aria-label={t('whatsapp_send_btn')} onClick={() => handleSendWhatsApp(receta)}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-[#25D366]/15 active:text-[#25D366] transition-colors">
                  <WhatsAppIcon size={18} />
                </button>
                <button aria-label={t('delete')} onClick={() => handleDelete(receta.id, receta.patientName)}
                  className="flex-1 flex items-center justify-center py-2.5 rounded-xl text-slate-500 bg-slate-50 active:bg-red-100 active:text-red-500 transition-colors">
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-xs text-slate-500">
              Mostrando {paged.length === 0 ? 0 : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)}`} de {filtered.length}
            </span>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={safePage === 1}
                className="w-9 h-9 flex items-center justify-center rounded-xl border border-transparent text-slate-500 hover:bg-white hover:border-slate-200 disabled:opacity-30 transition-all">
                <ChevronLeft size={16} />
              </button>
              {pageNumbers.map((p, i) =>
                p === '...'
                  ? <span key={`e${i}`} className="w-9 h-9 flex items-center justify-center text-sm text-slate-300">…</span>
                  : <button key={p} onClick={() => setCurrentPage(p as number)}
                      className={cn('w-9 h-9 flex items-center justify-center rounded-xl text-sm font-semibold border transition-all',
                        safePage === p
                          ? 'bg-[#1E4A5C] text-white border-[#1E4A5C] shadow-sm'
                          : 'text-slate-600 border-transparent hover:bg-white hover:border-slate-200')}>
                      {p}
                    </button>
              )}
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages}
                className="w-9 h-9 flex items-center justify-center rounded-xl border border-transparent text-slate-500 hover:bg-white hover:border-slate-200 disabled:opacity-30 transition-all">
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      </>
      )}

      {/* ── Detail Drawer ───────────────────────────────────────────────── */}
      {selected && (
        <DetailDrawer
          open={true}
          onClose={() => setSelected(null)}
          icon={<Pill size={18} className="text-[#1E4A5C]" />}
          eyebrow={t('recetas_especiais_details_title')}
          title={`#${selected.id}`}
          footer={<>
            <Button variant="outline" size="sm" onClick={() => { setPrintTarget(selected); setSelected(null); }}>
              <Printer size={14} /> {t('print')}
            </Button>
            <Button variant="outline" size="sm" className="text-[#25D366] hover:bg-[#25D366]/8 hover:border-[#25D366]/30 border-[#25D366]/20"
              onClick={() => handleSendWhatsApp(selected)}>
              <WhatsAppIcon size={14} /> {t('whatsapp_send_btn')}
            </Button>
            <Button size="sm" className="bg-[#1E4A5C] hover:bg-[#163848]"
              onClick={() => { setActiveRecetaEspecialForEdit(selected); setCurrentView('new-receta-especial'); setSelected(null); }}>
              <Edit3 size={14} /> {t('edit')}
            </Button>
            <Button variant="outline" size="sm"
              onClick={() => { handleDuplicate(selected); setSelected(null); }}>
              <Copy size={14} /> {t('receta_especial_duplicate_btn')}
            </Button>
            <Button variant="outline" size="sm" className="text-red-500 hover:bg-red-50 hover:border-red-200 border-red-200"
              onClick={() => handleDelete(selected.id, selected.patientName)}>
              {t('delete')}
            </Button>
          </>}
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5">
            <div className="flex items-center gap-2 mb-4">
              <User size={14} className="text-[#1E4A5C]" />
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">{t('ord_details_patient')}</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#1E4A5C]/10 text-[#1E4A5C] flex items-center justify-center text-sm font-bold">
                {getInitials(selected.patientName)}
              </div>
              <div>
                <p className="text-base font-bold text-slate-900">{selected.patientName}</p>
                {hasIdentity(selected.patientIdentityCard) && (
                  <p className="text-xs text-slate-500 mt-1">CPF/Passaporte: <span className="font-semibold text-slate-700">{selected.patientIdentityCard}</span></p>
                )}
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">{t('receta_especial_sec_prescricao')}</p>
            <div className="space-y-2 text-sm text-slate-700">
              <p><span className="text-slate-400">{t('receta_especial_med_name')}:</span> {selected.medicationName || '—'}</p>
              <p><span className="text-slate-400">{t('receta_especial_med_concentration')}:</span> {selected.medicationConcentration || '—'}</p>
              <p><span className="text-slate-400">{t('receta_especial_med_form')}:</span> {selected.medicationForm || '—'}</p>
              <p><span className="text-slate-400">{t('receta_especial_med_quantity')}:</span> {selected.medicationQuantity || '—'}</p>
              <p><span className="text-slate-400">{t('receta_especial_med_posology')}:</span> {selected.medicationPosology || '—'}</p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-400">
            <Activity size={12} />
            {t('ord_details_creator')}: <span className="font-semibold text-slate-600">{selected.createdBy}</span>
          </div>
        </DetailDrawer>
      )}

      {/* Print Options Modal */}
      <PrintOptionsModal
        open={!!printTarget}
        title={printTarget ? `#${printTarget.id}` : ''}
        subtitle={printTarget ? printTarget.patientName : undefined}
        signing={!!printTarget && signingId === printTarget.id}
        onPrint={() => {
          if (!printTarget) return;
          const tgt = printTarget;
          setPrintTarget(null);
          triggerDirectPrintRecetaEspecial(tgt);
        }}
        onSignPrint={() => {
          if (!printTarget) return;
          handleSignPrint(printTarget);
        }}
        onClose={() => { if (!signingId) setPrintTarget(null); }}
      />
          </>}
    </div>
  );
};

