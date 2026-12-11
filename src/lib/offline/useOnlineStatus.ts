import { useEffect, useState } from 'react';
import { startSyncManager } from './syncManager';
import { countPending } from './outbox';

export interface OnlineStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
}

/**
 * Arranca el syncManager una sola vez (vive mientras la app esté montada)
 * y expone el estado para la UI (banner del Header, badges "pendiente").
 * `pendingCount` se sondea por polling en vez de un pub/sub: `addX`/
 * `updateX`/`deleteX` en AppContext encolan directo en IndexedDB sin pasar
 * por este hook, así que no hay un evento al que suscribirse — y contar
 * filas de un object store es barato.
 */
export function useOnlineStatus(apiBase: string, onPatientsChanged: () => void): OnlineStatus {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const stopSync = startSyncManager(apiBase, (syncing) => {
      setIsSyncing(syncing);
      void countPending().then(setPendingCount);
    }, onPatientsChanged);

    void countPending().then(setPendingCount);
    const pollId = window.setInterval(() => {
      void countPending().then(setPendingCount);
    }, 3000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      stopSync();
      window.clearInterval(pollId);
    };
  }, [apiBase, onPatientsChanged]);

  return { isOnline, isSyncing, pendingCount };
}
