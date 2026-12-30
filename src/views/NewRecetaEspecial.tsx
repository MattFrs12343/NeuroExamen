import { usePatientContact } from '../lib/usePatientContact';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import type { Patient, RecetaEspecial } from '../types';
import {
  User, Search, Check, ArrowLeft, X, Calendar, Copy,
  ClipboardList, CheckCircle2, Pill, Save, FileSignature, Building2,
} from 'lucide-react';
import { Input } from '../components/ui/input';
import { ExpandablePlainTextField } from '../components/ExpandablePlainTextField';
import { ClinicProfileField } from '../components/ClinicProfileField';
import { EditPatientNameButton } from '../components/EditPatientNameButton';
import { cn, findPatientsByExactName, getErrorMessage, hasIdentity, normalizeTitleCaseText, normalizeMixedCaseText } from '../lib/utils';
import { findClinicProfile, normalizeClinicKey } from '../lib/clinic';
import { printSignedPdf } from '../lib/signedPdf';

// Normaliza (sin acentos/espacios/símbolos) para comparar nombres de
// pacientes tolerando cómo se tipeen — mismo criterio que NewReceta.tsx y
// que findClinicProfile(). Sin esto, buscar "jose" no encontraba a un
// paciente guardado como "José" (comparación de texto literal).
const normName = (s?: string | null): string => normalizeClinicKey(s);

const PanelCard = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('bg-white/95 rounded-2xl border border-white/70 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40', className)}>
    {children}
  </div>
);

const PanelCardHead = ({
  icon: Icon, title,
}: {
  icon: React.FC<{ size?: number; className?: string; strokeWidth?: number }>;
  title: string;
}) => (
  <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100">
    <div className="p-2 rounded-xl bg-[#1E4A5C]/8 border border-[#1E4A5C]/15">
      <Icon size={16} className="text-[#1E4A5C]" strokeWidth={2} />
    </div>
    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
  </div>
);

export const NewRecetaEspecial: React.FC = () => {
  const { t } = useTranslation();
  const {
    patients, recipeHistoryPatientId, addPatient, updatePatient, clinicProfiles,
    setCurrentView, activeRecetaEspecialForEdit, setActiveRecetaEspecialForEdit,
    recetaEspecialTemplate, setRecetaEspecialTemplate,
    triggerDirectPrintRecetaEspecial, addRecetaEspecial, updateRecetaEspecial,
    getLastKnownPatientPhone, getLastKnownPatientAddress,
    lastClinicName, setLastClinicName,
  } = useApp();

  const initialPatient = patients.find(p => p.id === recipeHistoryPatientId);
  const isEdit = !!activeRecetaEspecialForEdit;

  const [clinicName,  setClinicName]  = useState(lastClinicName); // global shared

  const [patientId,   setPatientId]   = useState(initialPatient?.id || '');
  const [patQuery,    setPatQuery]    = useState(initialPatient?.name || '');
  const [showPatDrop, setShowPatDrop] = useState(false);
  const [ambiguousMatches, setAmbiguousMatches] = useState<Patient[]>([]);
  const [patCpf,      setPatCpf]      = useState(initialPatient && hasIdentity(initialPatient.identityCard) ? initialPatient.identityCard ?? '' : '');
  const [patAddress,  setPatAddress]  = useState(initialPatient ? initialPatient.address || getLastKnownPatientAddress(initialPatient.id) : '');
  const [patPhone,    setPatPhone]    = useState(initialPatient ? getLastKnownPatientPhone(initialPatient.id) : '');
  usePatientContact(patientId, { phone: setPatPhone, address: setPatAddress });

  // ── Opções de impressão (transitório — não persiste, só afeta a vista
  //    prévia local; o PDF oficial assinado pela ANVISA não é tocado). ──────
  const [printDate,      setPrintDate]      = useState('');
  const [noDate,          setNoDate]         = useState(false);
  const [printTwoCopies, setPrintTwoCopies] = useState(!!activeRecetaEspecialForEdit?.via2);

  const [medName,          setMedName]          = useState('');
  const [medConcentration, setMedConcentration] = useState('');
  const [medForm,          setMedForm]          = useState('');
  const [medQuantity,      setMedQuantity]      = useState('');
  const [medPosology,      setMedPosology]      = useState('');

  // Vademecum (autocompletado de "Nome do medicamento") — mismo catálogo y
  // criterio que NewReceta.tsx, pero acá se muestra como un desplegable
  // simple anclado al campo (no un modal: este campo es de una sola línea
  // directo en el formulario), limitado a ~3 ítems visibles con scroll.
  const [vademecum,   setVademecum]   = useState<string[]>([]);
  const [showMedDrop, setShowMedDrop] = useState(false);
  const vademecumLoaded = useRef(false);

  const loadVademecum = () => {
    if (vademecumLoaded.current) return;
    vademecumLoaded.current = true;
    fetch('/vademecum.json').then(r => r.json()).then(d => setVademecum(d)).catch(() => {});
  };

  const medSuggestions = useMemo(() => {
    const q = medName.trim().toLowerCase();
    if (q.length < 2 || !vademecum.length) return [];
    const starts: string[] = [];
    const contains: string[] = [];
    for (const name of vademecum) {
      const low = name.toLowerCase();
      if (low.startsWith(q)) { if (starts.length < 30) starts.push(name); }
      else if (contains.length < 30 && low.includes(q)) { contains.push(name); }
      if (starts.length >= 30 && contains.length >= 30) break;
    }
    return [...starts, ...contains].slice(0, 30);
  }, [medName, vademecum]);

  // Aviso "duplicando a partir de..." — local, no en AppContext: el valor
  // del contexto (recetaEspecialTemplate) se limpia apenas se consume, así
  // que esto es lo único que sigue mostrando de dónde vino esta receita
  // mientras el médico la edita antes de guardar.
  const [duplicatedFromLabel, setDuplicatedFromLabel] = useState<string | null>(null);

  const filteredPatients = useMemo(() => {
    if (!patQuery.trim()) return [];
    const q = normName(patQuery);
    return patients.filter(p => normName(p.name).includes(q) || normName(p.identityCard).includes(q));
  }, [patients, patQuery]);

  // Perfil en vivo de la clínica elegida — igual criterio que NewReceta.tsx.
  const selectedClinicProfile = useMemo(
    () => findClinicProfile(clinicProfiles, clinicName),
    [clinicName, clinicProfiles]
  );

  // La clínica pegajosa recordada podría haber sido eliminada del catálogo
  // desde la última vez. Para una receta NUEVA, si no hay perfil que respalde
  // ese nombre, la descartamos (y olvidamos la memoria) — mismo ajuste en
  // render que NewReceta.tsx, sin riesgo de loop (clinicName solo cambia por
  // acciones puntuales, nunca tecla a tecla).
  if (!isEdit && clinicProfiles.length && clinicName && !selectedClinicProfile) {
    setClinicName('');
    setLastClinicName('');
  }

  const handleSelectClinic = (name: string) => {
    setClinicName(name);
    setLastClinicName(name); // global shared — queda para las demás secciones
  };

  // Fecha de impresión por defecto (hoy) — transitorio, no depende de si es
  // edición o receta nueva, porque nunca se persiste ni se carga del backend.
  useEffect(() => {
    const now = new Date();
    setPrintDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  }, []);

  useEffect(() => {
    if (activeRecetaEspecialForEdit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- prefills the whole form from the edit target
      setClinicName(activeRecetaEspecialForEdit.clinicName || '');
      setPatientId(activeRecetaEspecialForEdit.patientId);
      const p = patients.find(p => p.id === activeRecetaEspecialForEdit.patientId);
      if (p) setPatQuery(p.name);
      setPatCpf(activeRecetaEspecialForEdit.patientIdentityCard || p?.identityCard || '');
      setPatAddress(activeRecetaEspecialForEdit.patientAddress || p?.address || getLastKnownPatientAddress(activeRecetaEspecialForEdit.patientId));
      setPatPhone(activeRecetaEspecialForEdit.patientPhone || getLastKnownPatientPhone(activeRecetaEspecialForEdit.patientId));
      setMedName(activeRecetaEspecialForEdit.medicationName || '');
      setMedConcentration(activeRecetaEspecialForEdit.medicationConcentration || '');
      setMedForm(activeRecetaEspecialForEdit.medicationForm || '');
      setMedQuantity(activeRecetaEspecialForEdit.medicationQuantity || '');
      setMedPosology(activeRecetaEspecialForEdit.medicationPosology || '');
    }
  }, [activeRecetaEspecialForEdit, patients, getLastKnownPatientAddress, getLastKnownPatientPhone]);

  const selectedPatient = patients.find(p => p.id === patientId);

  const handleSelectPatient = (id: string, name: string) => {
    setPatientId(id); setPatQuery(name); setShowPatDrop(false); setAmbiguousMatches([]);
    const p = patients.find(p => p.id === id);
    setPatAddress(p?.address || getLastKnownPatientAddress(id));
    setPatCpf(hasIdentity(p?.identityCard) ? p!.identityCard! : '');
    setPatPhone(getLastKnownPatientPhone(id));
  };

  // "Duplicar" (ver RecetasEspeciaisList.tsx) — precarga desde una receita
  // anterior del mismo paciente SIN activar modo edición: handleSave sigue
  // yendo por la rama de addRecetaEspecial (fila nueva, número ANVISA real
  // nuevo), la receita usada como plantilla nunca se toca. Reusa
  // handleSelectClinic/handleSelectPatient para resolver CPF/dirección/
  // telefone exactamente igual que una selección real.
  useEffect(() => {
    if (isEdit || !recetaEspecialTemplate) return;
    const tpl = recetaEspecialTemplate;
    handleSelectClinic(tpl.clinicName || '');
    handleSelectPatient(tpl.patientId, tpl.patientName);
    setMedName(tpl.medicationName || '');
    setMedConcentration(tpl.medicationConcentration || '');
    setMedForm(tpl.medicationForm || '');
    setMedQuantity(tpl.medicationQuantity || '');
    setMedPosology(tpl.medicationPosology || '');
    setDuplicatedFromLabel(tpl.anvisaNumero || tpl.id);
    setRecetaEspecialTemplate(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSelectClinic/handleSelectPatient se recrean cada render, incluirlas reejecutaría esto en cada tecla
  }, [recetaEspecialTemplate, isEdit]);

  const handleToggleNoDate = (checked: boolean) => {
    setNoDate(checked);
    if (!checked && !printDate) {
      const now = new Date();
      setPrintDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
    }
  };

  const [signing, setSigning] = useState(false);

  const handleSave = async (action: 'save' | 'print' | 'sign-print') => {
    if (!patQuery.trim()) { alert(t('new_order_validation_pat')); return; }

    let fPid = patientId;
    let fPatient = selectedPatient;
    const trimmedAddress = patAddress.trim();
    const trimmedCpf = patCpf.trim();
    if (!fPid) {
      const matches = findPatientsByExactName(patients, patQuery, normName);
      if (matches.length > 1) { setAmbiguousMatches(matches); setShowPatDrop(false); return; }
      if (matches.length === 1) { fPid = matches[0].id; fPatient = matches[0]; }
      else {
        try {
          const created = await addPatient({
            name: patQuery.trim(),
            address: trimmedAddress || undefined,
            identityCard: trimmedCpf || undefined,
          });
          fPid = created.id; fPatient = created;
        } catch (e) { alert(t('save_error_msg', { message: getErrorMessage(e) })); return; }
      }
    }

    // Sincroniza CPF/dirección con el registro maestro del paciente para que
    // la próxima vez que se lo busque (acá o en cualquier otra sección)
    // aparezcan precargados — mismo criterio que NewReceta.tsx. El teléfono
    // NO se sincroniza acá a propósito: se comparte cross-módulo solo vía
    // getLastKnownPatientPhone (ver comentario en AppContext.tsx).
    if (fPatient) {
      const next: Patient = { ...fPatient };
      const addressChanged = trimmedAddress && trimmedAddress !== (fPatient.address || '');
      const cpfChanged = trimmedCpf && trimmedCpf !== (fPatient.identityCard || '');
      if (addressChanged) next.address = trimmedAddress;
      if (cpfChanged) next.identityCard = trimmedCpf;
      if (addressChanged || cpfChanged) {
        try { await updatePatient(next); } catch { /* no bloquea el guardado de la receita */ }
      }
    }

    const clinicProfile = selectedClinicProfile;

    const payload: Omit<RecetaEspecial, 'id' | 'createdBy'> = {
      patientId: fPid, via2: printTwoCopies,
      patientName: patQuery.trim(),
      patientIdentityCard: trimmedCpf || undefined,
      patientAddress: trimmedAddress || undefined,
      patientPhone: patPhone.trim() || undefined,
      clinicName: clinicName || undefined,
      clinicAddress: clinicProfile?.address || undefined,
      clinicPhone: clinicProfile?.phone || undefined,
      clinicCnpj: clinicProfile?.cnpj || undefined,
      medicationName: normalizeTitleCaseText(medName) || undefined,
      medicationConcentration: normalizeTitleCaseText(medConcentration) || undefined,
      medicationForm: normalizeTitleCaseText(medForm) || undefined,
      medicationQuantity: normalizeTitleCaseText(medQuantity) || undefined,
      medicationPosology: normalizeMixedCaseText(medPosology) || undefined,
    };

    try {
      let saved: RecetaEspecial;
      if (isEdit && activeRecetaEspecialForEdit) {
        const upd: RecetaEspecial = { ...activeRecetaEspecialForEdit, ...payload, createdBy: activeRecetaEspecialForEdit.createdBy };
        await updateRecetaEspecial(upd); saved = upd; setActiveRecetaEspecialForEdit(null);
      } else {
        saved = await addRecetaEspecial(payload);
      }

      if (action === 'sign-print') {
        // El PDF oficial firmado por ANVISA se genera aparte en el servidor
        // (no es una captura de esta vista previa) — "sem data" queda
        // cosmético solo de la vista local (este documento nunca mostró
        // fecha), pero "2 vias" sí se reenvía como query param: el médico
        // necesita las 2 copias legales (paciente + farmácia) también en el
        // documento oficial, no solo en la vista previa.
        setSigning(true);
        try {
          await printSignedPdf('recetas-especiais', saved.id, { vias: printTwoCopies ? '2' : '1' });
        } catch (e) {
          alert(t('sign_pdf_error', { message: getErrorMessage(e) }));
        } finally {
          setSigning(false);
        }
      } else if (action === 'print') {
        triggerDirectPrintRecetaEspecial({ ...saved, printDate: noDate ? null : (printDate || null) });
      } else {
        alert(isEdit ? t('receta_especial_success_edit') : t('receta_especial_success'));
      }
      setCurrentView('recetas-especiais');
    } catch (e) { alert(t('save_error_msg', { message: getErrorMessage(e) })); }
  };

  const handleCancel = () => { if (isEdit) setActiveRecetaEspecialForEdit(null); setCurrentView('recetas-especiais'); };

  const handleClear = () => {
    setClinicName('');
    setPatientId(''); setPatQuery(''); setPatCpf(''); setPatAddress(''); setPatPhone('');
    setMedName(''); setMedConcentration(''); setMedForm(''); setMedQuantity(''); setMedPosology('');
    setNoDate(false);
    setDuplicatedFromLabel(null);
  };

  const fieldCls = 'h-11 border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#1E4A5C]/50';

  return (
    <div className="space-y-4 animate-fade-in">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleCancel}
          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 transition-all"
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {isEdit ? t('new_receta_especial_edit_title') : t('new_receta_especial_title')}
          </h1>
        </div>
      </div>

      {duplicatedFromLabel && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#1E4A5C]/20 bg-[#1E4A5C]/5 px-4 py-3 text-sm text-[#1E4A5C]">
          <Copy size={15} className="shrink-0" />
          <span className="font-medium">{t('receta_especial_duplicated_from', { numero: duplicatedFromLabel })}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

        {/* ── Columna izquierda (2/3) ──────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-5">

          {/* ── Bloque 0: Clínica (membrete) ───────────────────────────── */}
          <PanelCard>
            <PanelCardHead icon={Building2} title={t('receta_especial_sec_clinic')} />
            <div className="p-6">
              <ClinicProfileField
                options={clinicProfiles}
                value={clinicName}
                onValueChange={handleSelectClinic}
              />
            </div>
          </PanelCard>

          {/* ── Bloque 1: Datos del Paciente ───────────────────────────── */}
          <PanelCard>
            <PanelCardHead icon={User} title={t('receta_sec_patient')} />
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-2">{t('pat_col_name')} *</label>
                  <div className="relative">
                    <Search size={16} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <Input
                      className={`pl-10 pr-8 ${fieldCls} ${isEdit ? 'cursor-not-allowed text-slate-500' : ''}`}
                      placeholder={t('new_order_pat_search')}
                      value={patQuery}
                      readOnly={isEdit}
                      onChange={e => { setPatQuery(e.target.value.toLocaleUpperCase()); setPatientId(''); setShowPatDrop(true); setAmbiguousMatches([]); }}
                      onFocus={() => { if (!isEdit && patQuery.trim()) setShowPatDrop(true); }}
                      onBlur={() => setTimeout(() => setShowPatDrop(false), 150)}
                      autoComplete="off"
                    />
                    {patQuery && !isEdit && (
                      <button type="button"
                        onMouseDown={e => { e.preventDefault(); setPatQuery(''); setPatientId(''); setShowPatDrop(false); setAmbiguousMatches([]); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {showPatDrop && patQuery.trim() && filteredPatients.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-premium-lg z-50 overflow-hidden">
                      <p className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50 border-b border-slate-100">
                        {t('new_order_smart_search_title')}
                      </p>
                      {filteredPatients.map(p => (
                        <button key={p.id} type="button"
                          onMouseDown={e => { e.preventDefault(); handleSelectPatient(p.id, p.name); }}
                          className="flex items-center gap-3 text-left w-full px-4 py-3 hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0">
                          <div className="w-8 h-8 rounded-full bg-[#1E4A5C]/10 text-[#1E4A5C] flex items-center justify-center text-xs font-semibold shrink-0">
                            {p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                            <p className="text-xs text-slate-400">{hasIdentity(p.identityCard) ? `CPF: ${p.identityCard}` : ''}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {ambiguousMatches.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 bg-amber-50 border border-amber-300 rounded-xl shadow-premium-lg z-50 overflow-hidden">
                      <p className="px-4 py-2 text-xs font-semibold text-amber-800 bg-amber-100 border-b border-amber-200">
                        {t('patient_ambiguous_match')}
                      </p>
                      {ambiguousMatches.map(p => (
                        <button key={p.id} type="button"
                          onMouseDown={e => { e.preventDefault(); handleSelectPatient(p.id, p.name); }}
                          className="flex items-center gap-3 text-left w-full px-4 py-3 hover:bg-amber-100/60 transition-colors border-b border-amber-100 last:border-0">
                          <div className="w-8 h-8 rounded-full bg-amber-200/60 text-amber-800 flex items-center justify-center text-xs font-semibold shrink-0">
                            {p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                            <p className="text-xs text-slate-400">{hasIdentity(p.identityCard) ? `CPF: ${p.identityCard}` : ''}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {patientId && selectedPatient && (
                    <>
                      <div className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                        <CheckCircle2 size={13} strokeWidth={2.5} />
                        {selectedPatient.name}{hasIdentity(selectedPatient.identityCard) ? ` — CPF: ${selectedPatient.identityCard}` : ''}
                      </div>
                      <EditPatientNameButton patientId={patientId} onRenamed={setPatQuery} />
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    {t('new_order_date_label')} <span className="text-slate-400 font-normal">({t('optional')})</span>
                  </label>
                  <div className="relative">
                    <Calendar size={16} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <Input type="date"
                      disabled={noDate}
                      className={`pl-10 ${fieldCls} disabled:opacity-50 disabled:cursor-not-allowed`}
                      value={printDate} onChange={e => setPrintDate(e.target.value)} />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  {t('atestado_pat_address')} <span className="text-slate-400 font-normal">({t('optional')})</span>
                </label>
                <Input className={fieldCls} placeholder={t('receta_pat_address_placeholder')} value={patAddress} onChange={e => setPatAddress(e.target.value)} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  {t('receta_especial_pat_cpf')} <span className="text-slate-400 font-normal">({t('optional')})</span>
                </label>
                <Input className={fieldCls} placeholder="000.000.000-00" value={patCpf} onChange={e => setPatCpf(e.target.value)} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  {t('patient_phone_label')} <span className="text-slate-400 font-normal">({t('optional')})</span>
                </label>
                <Input type="tel" className={fieldCls} placeholder={t('patient_phone_placeholder')} value={patPhone} onChange={e => setPatPhone(e.target.value)} />
              </div>

              {/* ── Opções de impressão — só afeta a vista prévia local
                  ("Imprimir"); o PDF oficial assinado pela ANVISA não muda. */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t('receta_print_options_label')}</p>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input type="checkbox" checked={printTwoCopies}
                    onChange={e => setPrintTwoCopies(e.target.checked)}
                    className="w-5 h-5 rounded cursor-pointer accent-[#1E4A5C]" />
                  <span className="text-sm font-semibold text-slate-700">{t('receta_print_two_copies')}</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input type="checkbox" checked={noDate}
                    onChange={e => handleToggleNoDate(e.target.checked)}
                    className="w-5 h-5 rounded cursor-pointer accent-[#1E4A5C]" />
                  <span className="text-sm font-semibold text-slate-700">{t('receta_no_date_checkbox')}</span>
                </label>
              </div>
            </div>
          </PanelCard>

          {/* ── Bloque 2: Prescrição ────────────────────────────────────── */}
          <PanelCard>
            <PanelCardHead icon={Pill} title={t('receta_especial_sec_prescricao')} />
            <div className="p-6 space-y-4">
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-2">{t('receta_especial_med_name')}</label>
                <Input
                  className={fieldCls}
                  value={medName}
                  onChange={e => { setMedName(e.target.value); loadVademecum(); setShowMedDrop(true); }}
                  onFocus={() => { if (medName.trim()) { loadVademecum(); setShowMedDrop(true); } }}
                  onBlur={() => setTimeout(() => setShowMedDrop(false), 150)}
                  autoComplete="off"
                />
                {showMedDrop && medSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-premium-lg z-50 overflow-hidden">
                    <ul className="max-h-28 overflow-y-auto py-1">
                      {medSuggestions.map(name => (
                        <li key={name}>
                          <button type="button"
                            onMouseDown={() => { setMedName(name); setShowMedDrop(false); }}
                            className="w-full flex items-start px-4 py-2.5 hover:bg-slate-50 transition-colors text-left">
                            <span className="text-xs text-slate-600 leading-snug">{name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">{t('receta_especial_med_concentration')}</label>
                  <Input className={fieldCls} value={medConcentration} onChange={e => setMedConcentration(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">{t('receta_especial_med_form')}</label>
                  <Input className={fieldCls} value={medForm} onChange={e => setMedForm(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">{t('receta_especial_med_quantity')}</label>
                <Input className={fieldCls} value={medQuantity} onChange={e => setMedQuantity(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">{t('receta_especial_med_posology')}</label>
                <ExpandablePlainTextField
                  value={medPosology}
                  onChange={setMedPosology}
                  placeholder={t('receta_especial_med_posology_placeholder')}
                  modalTitle={t('receta_especial_med_posology')}
                  modalSubtitle={t('receta_especial_med_posology_modal_subtitle')}
                  style={{ minHeight: '88px' }}
                />
              </div>
            </div>
          </PanelCard>
        </div>

        {/* ── Columna derecha — Resumen sticky ─────────────────────────── */}
        <div className="lg:col-span-1 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto space-y-4">
          <PanelCard>
            <PanelCardHead icon={ClipboardList} title={t('receta_sec_summary')} />
            <div className="p-5 space-y-4">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">{t('pat_col_name')}</p>
                {patQuery.trim() ? (
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#1E4A5C]/10 text-[#1E4A5C] flex items-center justify-center text-xs font-semibold shrink-0">
                      {patQuery.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 leading-tight">{patQuery}</p>
                      {patCpf && <p className="text-xs text-slate-400">{patCpf}</p>}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 italic">{t('receta_no_patient')}</p>
                )}
              </div>

              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('receta_especial_med_name')}</p>
                <p className="text-sm font-semibold text-slate-900">{medName || '—'}</p>
              </div>
            </div>
          </PanelCard>

          <div className="space-y-2">
            <button type="button" onClick={() => handleSave('save')}
              className="flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-[#1E4A5C] hover:bg-[#163848] text-white text-sm font-bold shadow-sm hover:shadow-md transition-all">
              <Check size={17} strokeWidth={2.5} />
              {t('save')}
            </button>
            <button type="button" onClick={() => handleSave('print')}
              className="flex items-center justify-center gap-2 w-full h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 text-sm font-semibold transition-all">
              <Save size={16} />
              {t('save_and_print')}
            </button>
            <button type="button" onClick={() => handleSave('sign-print')} disabled={signing}
              className="flex items-center justify-center gap-2 w-full h-11 rounded-xl bg-[#1E4A5C] hover:bg-[#163848] text-white text-sm font-semibold shadow-sm hover:shadow-md transition-all disabled:opacity-50">
              <FileSignature size={16} className={signing ? 'animate-pulse' : ''} />
              {signing ? t('sign_print_loading') : t('save_sign_print')}
            </button>
            <button type="button" onClick={handleClear}
              className="flex items-center justify-center w-full h-10 rounded-xl border border-slate-200 text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors">
              {t('receta_clear_btn')}
            </button>
            <button type="button" onClick={handleCancel}
              className="flex items-center justify-center w-full h-10 rounded-xl text-sm font-medium text-slate-400 hover:text-slate-600 transition-colors">
              {t('cancel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

