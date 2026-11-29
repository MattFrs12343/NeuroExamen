import { useTranslation } from 'react-i18next';
import { WifiOff } from 'lucide-react';

/**
 * Reemplaza toda la sección de Recetas de Controle Especial cuando no hay
 * conexión — esa sección no tiene modo offline (la numeração ANVISA se
 * pide en vivo al gobierno), así que mostrar el formulario/listado normal
 * solo invitaría a clickear algo que de entrada no puede funcionar.
 */
export function OfflineUnavailable() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
          <WifiOff size={24} className="text-slate-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-600">{t('offline_unavailable_title')}</p>
          <p className="text-xs text-slate-400 mt-0.5 max-w-xs">{t('offline_unavailable_body')}</p>
        </div>
      </div>
    </div>
  );
}
