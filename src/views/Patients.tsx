import { usePatientSearch } from '../lib/usePatientSearch';
import { DocumentSearchFilters } from '../components/DocumentSearchFilters';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { PlusCircle, X, User, Users, AlertCircle, Pencil } from 'lucide-react';
import { PatientSearchField } from '../components/PatientSearchField';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { SyncBadge } from '../components/ui/SyncBadge';
import { getErrorMessage, hasIdentity, formatPatientName } from '../lib/utils';

export const Patients: React.FC = () => {
  const { t } = useTranslation();
  const { patients, addPatient, updatePatient } = useApp();

  const [query,      setQuery]     = useState('');
  const [showModal,  setModal]     = useState(false);
  const [editingId,  setEditingId] = useState<string | null>(null);
  const [name,       setName]      = useState('');
  const [dni,        setDni]       = useState('');
  const [age,        setAge]       = useState('');
  const [error,      setError]     = useState('');

  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const { items: filtered, total, page: currentPage, totalPages, loading, failed, retry } =
    usePatientSearch(query, { page, revision });

  const initials = (n: string) => n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  const closeModal = () => {
    setModal(false);
    setEditingId(null);
    setName(''); setDni(''); setAge('');
    setError('');
  };

  const openAdd = () => {
    setEditingId(null);
    setName(''); setDni(''); setAge('');
    setError('');
    setModal(true);
  };

  const openEdit = (p: typeof patients[number]) => {
    setEditingId(p.id);
    setName(formatPatientName(p.name));
    setDni(p.identityCard || '');
    setAge(p.age != null ? String(p.age) : '');
    setError('');
    setModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // Al editar, el DNI puede quedar vacío (es opcional en la ficha); al
    // registrar uno nuevo se mantiene la exigencia de nombre + DNI.
    if (!name.trim() || (!editingId && !dni.trim())) { setError(t('pat_modal_error_req')); return; }
    const wasEditing = !!editingId;
    try {
      let queued = false;
      if (editingId) {
        const current = patients.find(p => p.id === editingId);
        if (!current) { setError('Paciente no encontrado.'); return; }
        // Preserva los campos que este modal no toca (address, origin) para no
        // borrarlos al guardar solo nombre/DNI/edad.
        const status = await updatePatient({
          ...current,
          name: name.trim(),
          identityCard: dni.trim() || undefined,
          age: age ? parseInt(age) : undefined,
        });
        queued = status === 'queued';
      } else {
        const created = await addPatient({ name: name.trim(), identityCard: dni.trim(), age: age ? parseInt(age) : undefined });
        queued = created._syncStatus === 'pending';
      }
      setName(''); setDni(''); setAge('');
      setEditingId(null);
      setModal(false);
      setRevision(value => value + 1);
      // Confirmación visible: sin esto el modal se cerraba en silencio y no
      // quedaba claro si el cambio se había guardado. Si quedó encolado por
      // falta de conexión, hay que decirlo explícito — antes decía "éxito"
      // igual, y si después la sincronización fallaba, el paciente quedaba
      // perdido sin que nadie se enterara.
      alert(t(queued ? 'pat_save_pending' : (wasEditing ? 'pat_edit_success' : 'pat_save_success')));
    } catch (err) {
      setError(getErrorMessage(err) || 'Error al registrar paciente.');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{t('pat_title')}</h1>
        </div>
        <Button
          onClick={openAdd}
          className="self-start sm:self-auto bg-[#1E4A5C] hover:bg-[#163848] shadow-sm hover:shadow-md transition-all"
        >
          <PlusCircle size={16} strokeWidth={2} />
          {t('pat_register')}
        </Button>
      </div>

      {/* ── Search + counter ──────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="w-full sm:max-w-sm sm:flex-1">
          <DocumentSearchFilters patientControl={<PatientSearchField value={query} onChange={value => { setQuery(value); setPage(1); }} placeholder={t('pat_search_placeholder')} />} />
        </div>
        <div className="flex w-fit items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-premium">
          <Users size={15} className="text-slate-400" />
          <span className="text-sm font-bold text-slate-700">{loading ? '…' : failed ? '—' : total}</span>
          <span className="text-xs text-slate-400">pacientes</span>
        </div>
      </div>

      {/* ── Table / Cards ───────────────────────────────────────────────── */}
      {loading ? <p role="status" className="py-10 text-center">{t('loading')}</p> : failed ? (
        <div role="alert" className="py-10 text-center">
          {t('document_list_load_error')} <Button type="button" variant="ghost" onClick={retry}>{t('ord_page_retry')}</Button>
        </div>
      ) : (
      <div className="bg-white/95 rounded-2xl border border-white/70 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left data-table">
            <thead>
              <tr className="border-b border-slate-100">
                {[t('pat_col_name'), t('pat_col_dni'), t('pat_col_age')].map(h => (
                  <th key={h} className="px-6 py-4 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                        <Users size={24} className="text-slate-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-600">{t('pat_no_found')}</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {query ? 'Ajusta el término de búsqueda' : 'Registra el primer paciente'}
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filtered.map(p => (
                <tr key={p.id} onClick={() => openEdit(p)}
                  className="hover:bg-[#1E4A5C]/5 transition-colors group cursor-pointer">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#1E4A5C]/10 text-[#1E4A5C] flex items-center justify-center text-xs font-bold shrink-0">
                        {initials(p.name)}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 whitespace-nowrap">{p.name}</p>
                      <SyncBadge status={p._syncStatus} />
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E4A5C] bg-[#1E4A5C]/8 border border-[#1E4A5C]/20 rounded-lg px-2 py-1 shrink-0">
                        <Pencil size={12} strokeWidth={2.5} />
                        {t('edit')}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
                      {hasIdentity(p.identityCard) ? p.identityCard : (
                        <span className="text-slate-300">{t('na')}</span>
                      )}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-500 whitespace-nowrap">
                    {p.age ? `${p.age} ${t('years')}` : (
                      <span className="text-slate-300">{t('na')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                  <Users size={24} className="text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-600">{t('pat_no_found')}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {query ? 'Ajusta el término de búsqueda' : 'Registra el primer paciente'}
                  </p>
                </div>
              </div>
            </div>
          ) : filtered.map(p => (
            <button key={p.id} type="button" onClick={() => openEdit(p)}
              className="w-full p-4 text-left active:bg-slate-50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-[#1E4A5C]/10 text-[#1E4A5C] flex items-center justify-center text-sm font-bold shrink-0">
                  {initials(p.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 leading-snug">{p.name}</p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E4A5C] bg-[#1E4A5C]/8 border border-[#1E4A5C]/20 rounded-lg px-2 py-1 shrink-0">
                      <Pencil size={12} strokeWidth={2.5} />
                      {t('edit')}
                    </span>
                  </div>
                  <SyncBadge status={p._syncStatus} />
                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-600">
                      {hasIdentity(p.identityCard) ? p.identityCard : t('na')}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span>{p.age ? `${p.age} ${t('years')}` : t('na')}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {filtered.length > 0 && (
          <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400" />
            <p className="text-xs text-slate-500 font-medium">
              {filtered.length} paciente{filtered.length !== 1 ? 's' : ''} registrado{filtered.length !== 1 ? 's' : ''}
            </p>
          </div>
        )}
      </div>

      )}
      {totalPages > 1 && (
        <nav aria-label={t('history_pagination')} className="flex flex-wrap items-center justify-between gap-3">
          <span aria-live="polite">{t('history_page', { current: currentPage, total: totalPages })}</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>{t('history_previous')}</Button>
            <Button type="button" variant="outline" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>{t('history_next')}</Button>
          </div>
        </nav>
      )}

      {/* ── Add patient modal ─────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm animate-fade-in"
            onClick={closeModal}
          />
          <div className="relative w-full max-w-md z-10 bg-white rounded-2xl shadow-premium-lg border border-slate-200/60 overflow-hidden animate-scale-in">

            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#1E4A5C]/8 border border-[#1E4A5C]/15">
                  <User size={16} className="text-[#1E4A5C]" />
                </div>
                <h3 className="text-base font-bold text-slate-900">{editingId ? t('pat_edit_title') : t('pat_modal_title')}</h3>
              </div>
              <button
                onClick={closeModal}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-6">
              {error && (
                <div className="mb-5 flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-600">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">{t('pat_modal_name')}</Label>
                  <Input
                    className="mt-1.5 h-11 border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#1E4A5C]/50"
                    placeholder="Ej: LAURA DANTAS"
                    value={name}
                    onChange={e => setName(formatPatientName(e.target.value))}
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold text-slate-700">{t('pat_modal_dni')}</Label>
                  <Input
                    className="mt-1.5 h-11 border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#1E4A5C]/50"
                    placeholder="Ej: 111.222.333-44"
                    value={dni}
                    onChange={e => setDni(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold text-slate-700">
                    {t('pat_modal_age')} <span className="text-slate-400 font-normal">({t('optional')})</span>
                  </Label>
                  <Input
                    type="number"
                    className="mt-1.5 h-11 border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#1E4A5C]/50"
                    placeholder="Ej: 34"
                    value={age}
                    onChange={e => setAge(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={closeModal}
                    className="hover:bg-slate-100"
                  >
                    {t('cancel')}
                  </Button>
                  <Button
                    type="submit"
                    className="bg-[#1E4A5C] hover:bg-[#163848] shadow-sm"
                  >
                    {t('save_patient')}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

