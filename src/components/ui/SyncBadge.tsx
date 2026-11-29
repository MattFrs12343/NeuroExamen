import { useTranslation } from 'react-i18next';
import { CloudOff, AlertTriangle } from 'lucide-react';
import { Badge } from './badge';

/**
 * Se muestra junto a un registro creado/editado offline:
 * - `pending`: todavía no se subió al servidor (`_syncStatus === 'pending'`
 *   en la caché de src/lib/offline/db.ts).
 * - `error`: el servidor rechazó la mutación encolada en forma definitiva
 *   (ver syncManager.ts) — no va a reintentarse solo, hay que revisarlo.
 * No aplica a Recetas de Controle Especial — esa entidad no tiene modo
 * offline (ver AppContext.tsx).
 */
export function SyncBadge({ status }: { status: 'pending' | 'error' | undefined }) {
  const { t } = useTranslation();
  if (status === 'error') {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle size={11} />
        {t('offline_sync_badge_error')}
      </Badge>
    );
  }
  if (status === 'pending') {
    return (
      <Badge variant="pending" className="gap-1">
        <CloudOff size={11} />
        {t('offline_sync_badge_pending')}
      </Badge>
    );
  }
  return null;
}
