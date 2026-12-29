import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FileText, PenLine, Scale, Stethoscope, X } from 'lucide-react';
import type { LaudoTipo } from '../types';
import { laudoTipoI18nKey } from '../lib/laudoClinic';

interface LaudoTypeModalProps {
  open: boolean;
  onSelect: (tipo: LaudoTipo) => void;
  onClose: () => void;
}

const OPTIONS: {
  tipo: LaudoTipo;
  icon: typeof Scale;
  descriptionKey: string;
}[] = [
  { tipo: 'pericial', icon: Scale, descriptionKey: 'laudo_tipo_pericial_desc' },
  { tipo: 'medico', icon: Stethoscope, descriptionKey: 'laudo_tipo_medico_desc' },
  { tipo: 'livre', icon: PenLine, descriptionKey: 'laudo_tipo_livre_desc' },
];

export const LaudoTypeModal: React.FC<LaudoTypeModalProps> = ({ open, onSelect, onClose }) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="laudo-type-modal-title"
        className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-premium-lg border border-slate-200/60 overflow-hidden animate-scale-in"
      >
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <FileText size={20} strokeWidth={1.6} className="mt-0.5 shrink-0 text-slate-400" />
            <div>
              <h2 id="laudo-type-modal-title" className="text-base font-bold text-slate-900">
                {t('laudo_tipo_modal_title')}
              </h2>
              <p className="text-xs text-slate-400 mt-1">{t('laudo_tipo_modal_subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-2">
          {OPTIONS.map(({ tipo, icon: Icon, descriptionKey }) => (
            <button
              key={tipo}
              type="button"
              onClick={() => onSelect(tipo)}
              className="group w-full flex items-center gap-3.5 p-3.5 rounded-xl border text-left transition-all select-none bg-white border-slate-200 hover:bg-slate-50/70 hover:border-slate-300 hover:shadow-sm"
            >
              <Icon
                size={20}
                strokeWidth={1.6}
                className="shrink-0 text-slate-400 transition-colors group-hover:text-slate-600"
              />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-900">
                  {t(laudoTipoI18nKey(tipo))}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5 leading-relaxed">
                  {t(descriptionKey)}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-600 transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
