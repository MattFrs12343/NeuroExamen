import * as React from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import { Textarea } from './ui/textarea';
import { cn } from '../lib/utils';

// ── Campo de texto libre PLANO expandible a modal ────────────────────────────
// Mismo patrón visual que ExpandableRichField (vista previa + botón de
// maximizar + modal grande), pero sin editor enriquecido: el valor es texto
// plano con saltos de línea reales (\n), no HTML. Pensado para campos como
// Posologia de Receita de Controle Especial, donde el valor se imprime tal
// cual (whiteSpace:pre-wrap) y se firma en el servidor como texto — meterle
// HTML ahí rompería esas dos cosas.

export interface ExpandablePlainTextFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  modalTitle?: string;
  modalSubtitle?: string;
  expandLabel?: string;
  closeLabel?: string;
}

export const ExpandablePlainTextField: React.FC<ExpandablePlainTextFieldProps> = ({
  value,
  onChange,
  placeholder = '',
  className,
  style,
  modalTitle,
  modalSubtitle,
  expandLabel = 'Ampliar',
  closeLabel = 'Cerrar',
}) => {
  const [open, setOpen] = React.useState(false);
  const empty = !value.trim();

  const openModal = () => setOpen(true);
  const closeModal = () => setOpen(false);

  // Escape cierra el modal; mientras está abierto se bloquea el scroll del fondo.
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  return (
    <>
      <div className="relative group">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={openModal}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openModal();
            }
          }}
          className={cn(
            'w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50/50',
            'hover:border-[#1E4A5C] transition-colors px-3 py-2.5',
            'text-sm text-slate-700 leading-relaxed whitespace-pre-wrap',
            className,
          )}
          style={style}
        >
          {empty
            ? <span className="text-slate-400">{placeholder}</span>
            : value}
        </div>
        <button
          type="button"
          title={expandLabel}
          aria-label={expandLabel}
          onClick={e => { e.stopPropagation(); openModal(); }}
          className="absolute right-2 bottom-2 p-1.5 rounded-lg text-slate-400 bg-white/80 hover:text-[#1E4A5C] hover:bg-slate-100 transition-colors"
        >
          <Maximize2 size={14} />
        </button>
      </div>

      {open && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm animate-fade-in"
            onClick={closeModal}
          />
          <div className="relative w-full max-w-2xl z-10 bg-white rounded-2xl shadow-premium-lg border border-slate-200/60 overflow-hidden animate-scale-in flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">{modalTitle || placeholder}</h3>
                {modalSubtitle && <p className="text-xs text-slate-400 mt-0.5">{modalSubtitle}</p>}
              </div>
              <button
                type="button"
                aria-label={closeLabel}
                onClick={closeModal}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto">
              <Textarea
                value={value}
                onChange={e => onChange(e.target.value)}
                placeholder={placeholder}
                autoFocus
                className="w-full border border-slate-200 rounded-xl bg-slate-50/50 focus:bg-white focus:border-[#1E4A5C]/50 transition-colors resize-none"
                style={{
                  fontSize: '15px',
                  lineHeight: 1.7,
                  color: '#1F2937',
                  padding: '14px 16px',
                  minHeight: '45vh',
                  maxHeight: 'calc(90vh - 170px)',
                  overflowY: 'auto',
                }}
              />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
