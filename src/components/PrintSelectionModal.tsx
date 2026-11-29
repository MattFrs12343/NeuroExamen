import { OrderPrintHeaderButtons, readOrderPrintHeader, rememberOrderPrintHeader } from './OrderPrintHeaderButtons';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { Printer, X, FileSignature, FileText, ClipboardList, Layers } from 'lucide-react';
import { Button } from './ui/button';
import { cn, getErrorMessage } from '../lib/utils';
import { SPECIALIZED_EXAM_IDS } from '../data/specializedExamDocs';
import type { OrderPrintMode } from '../types';

interface PrintSelectionEntry {
  id: string;
  name: string;
  category: string;
}

export const PrintSelectionModal: React.FC = () => {
  const { t } = useTranslation();
  const { orderPendingPrintSelection, exams, confirmPrintSelection, cancelPrintSelection, triggerSignAndPrint, updateOrder } = useApp();

  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [checkedForOrderId, setCheckedForOrderId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<OrderPrintMode>('both');
  const [busy, setBusy] = useState(false);
  const [header, setHeader] = useState(readOrderPrintHeader);
  const [signing, setSigning] = useState(false);

  const order = orderPendingPrintSelection;

  const entries: PrintSelectionEntry[] = order
    ? (() => {
        const customExamsMap = (order.customExams as Record<string, { id: string; name: string; category: string }>) || {};
        const list: PrintSelectionEntry[] = [];
        order.exams.forEach((examId) => {
          let exam = exams.find(e => e.id === examId);
          if (!exam && customExamsMap[examId]) {
            const info = customExamsMap[examId];
            exam = { id: examId, name: info.name, category: info.category };
          }
          if (!exam) return;
          list.push({ id: exam.id, name: exam.name, category: exam.category });
        });
        return list;
      })()
    : [];

  // Solo tiene sentido preguntar cuando el pedido trae exámenes con
  // justificación médica; en el resto de los pedidos se imprime como siempre.
  const hasSpecialized = entries.some(e => SPECIALIZED_EXAM_IDS.has(e.id));
  const effectiveMode: OrderPrintMode = hasSpecialized ? printMode : 'both';

  // Reset selection when a new order is opened for printing. Done during
  // render (not in an effect) so the checkboxes never flash unchecked.
  if (order && order.id !== checkedForOrderId) {
    setCheckedForOrderId(order.id);
    setChecked(Object.fromEntries(entries.map((_, idx) => [idx, true])));
    setPrintMode(order.printMode ?? 'both');
    setHeader(readOrderPrintHeader());
  }

  if (!order) return null;

  const toggle = (idx: number) => setChecked(prev => ({ ...prev, [idx]: !prev[idx] }));
  const selectAll = () => setChecked(Object.fromEntries(entries.map((_, idx) => [idx, true])));
  const selectNone = () => setChecked(Object.fromEntries(entries.map((_, idx) => [idx, false])));

  const selectedIds = entries.filter((_, idx) => checked[idx]).map(e => e.id);
  const selectedHasSpecialized = selectedIds.some(id => SPECIALIZED_EXAM_IDS.has(id));

  const validate = (): boolean => {
    if (!selectedIds.length) { alert(t('print_select_empty_alert')); return false; }
    if (effectiveMode === 'justification' && !selectedHasSpecialized) {
      alert(t('order_print_mode_required'));
      return false;
    }
    return true;
  };

  const handleConfirm = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      await confirmPrintSelection(selectedIds, effectiveMode, order.clinicName?.trim() ? header : 'private');
    } catch (e) {
      alert(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSignAndPrint = async () => {
    if (!order) return;
    if (!validate()) return;
    setSigning(true);
    try {
      // Persistir el modo elegido para que las próximas reimpresiones lo
      // respeten (el PDF firmado igual lo recibe explícito por query).
      if (hasSpecialized && effectiveMode !== (order.printMode ?? 'both')) {
        try { await updateOrder({ ...order, printMode: effectiveMode }); }
        catch { /* la firma no depende de que se guarde el modo */ }
      }
      await triggerSignAndPrint('order', order, { examIds: selectedIds, printMode: effectiveMode, header: order.clinicName?.trim() ? header : 'private' });
      cancelPrintSelection();
    } catch (e) {
      alert(t('sign_pdf_error', { message: getErrorMessage(e) }));
    } finally {
      setSigning(false);
    }
  };

  const checkedCount = selectedIds.length;

  const modeOptions: { value: OrderPrintMode; label: string; desc: string; icon: React.FC<{ size?: number; className?: string }> }[] = [
    { value: 'justification', label: t('order_print_mode_justification'), desc: t('order_print_mode_justification_desc'), icon: FileText },
    { value: 'order', label: t('order_print_mode_order'), desc: t('order_print_mode_order_desc'), icon: ClipboardList },
    { value: 'both', label: t('order_print_mode_both'), desc: t('order_print_mode_both_desc'), icon: Layers },
  ];

  // createPortal -> document.body: las vistas se renderizan dentro de <main
  // className="animate-fade-in">, cuyo transform retenido confinaría un modal
  // con position:fixed al área de contenido (se ve "roto", empujado hacia
  // abajo, con scroll propio) en vez de cubrir el viewport real. Mismo
  // patrón que PrintOptionsModal/DetailDrawer.
  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm" onClick={cancelPrintSelection} />
      <div role="dialog" aria-modal="true" aria-labelledby="print-selection-title"
        className="relative flex w-full max-w-2xl max-h-[min(46rem,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-premium-lg sm:max-h-[min(46rem,calc(100dvh-2.5rem))]">

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-6">
          <div>
            <h2 id="print-selection-title" className="text-base font-bold text-slate-900">{t('print_select_title')}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{t('print_select_subtitle')}</p>
          </div>
          <button type="button" aria-label={t('cancel')} onClick={cancelPrintSelection}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors shrink-0">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-400">
              {checkedCount} / {entries.length}
            </span>
            <div className="flex items-center gap-3">
              <button onClick={selectAll} className="text-xs font-semibold text-[#1E4A5C] hover:underline">
                {t('print_select_all')}
              </button>
              <button onClick={selectNone} className="text-xs font-semibold text-slate-400 hover:underline">
                {t('print_select_none')}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {entries.map((entry, idx) => (
              <label key={idx} className={cn(
                'flex items-start gap-3 p-3 rounded-xl border cursor-pointer text-sm font-medium transition-all select-none',
                checked[idx]
                  ? 'bg-[#1E4A5C]/8 border-[#1E4A5C]/30 text-[#1E4A5C]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              )}>
                <input
                  type="checkbox"
                  checked={!!checked[idx]}
                  onChange={() => toggle(idx)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded cursor-pointer accent-[#1E4A5C]"
                />
                <span className="leading-snug">{t(entry.name)}</span>
              </label>
            ))}
          </div>
          {hasSpecialized && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold text-slate-700">{t('order_print_mode_title')}</p>
              <p className="text-xs leading-snug text-slate-600">{t('order_print_mode_subtitle')}</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {modeOptions.map(({ value, label, desc, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={effectiveMode === value}
                    onClick={() => setPrintMode(value)}
                    className={cn(
                      'flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all',
                      effectiveMode === value
                        ? 'bg-[#1E4A5C]/8 border-[#1E4A5C]/30'
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    )}
                  >
                    <Icon size={14} className={cn('mt-0.5 shrink-0', effectiveMode === value ? 'text-[#1E4A5C]' : 'text-slate-400')} />
                    <span className="min-w-0">
                      <span className={cn('block text-xs font-semibold', effectiveMode === value ? 'text-[#1E4A5C]' : 'text-slate-700')}>{label}</span>
                      <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">{desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {effectiveMode !== 'justification' && (
            <div className="border-t border-slate-100 pt-3">
              <OrderPrintHeaderButtons header={header} clinicName={order.clinicName} onChange={value => {
                setHeader(value);
                rememberOrderPrintHeader(value);
              }} />
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_1fr_1fr]">
            <Button variant="outline" size="sm" className="col-span-2 order-last whitespace-normal sm:col-span-1 sm:order-none" onClick={cancelPrintSelection}>
              {t('cancel')}
            </Button>
            <Button size="sm" disabled={busy || signing} variant="outline" className="h-auto min-h-9 whitespace-normal leading-tight" onClick={handleConfirm}>
              <Printer size={14} /> {t('print_select_confirm')}
            </Button>
            <Button size="sm" disabled={signing || busy} className="h-auto min-h-9 whitespace-normal bg-[#1E4A5C] leading-tight hover:bg-[#163848]" onClick={handleSignAndPrint}>
              <FileSignature size={14} className={signing ? 'animate-pulse' : ''} />
              {signing ? t('sign_print_loading') : t('save_sign_print')}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

