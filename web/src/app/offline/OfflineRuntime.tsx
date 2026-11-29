import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../ui/Toast';
import type { Connectivity } from './connectivity';
import { useConnectivity } from './reactConnectivity';
import { useSyncStatus } from './reactSync';
import { warmUpBoardEditor } from './warmUp';
import '../i18n/register';

/**
 * Mounted once inside the signed-in shell, says out loud what the header pill shows
 * quietly — but only at the moment something CHANGES. Going offline, coming
 * back, and "your offline work is on the server now" are each worth one
 * toast; a connection that flaps between slow and fine is not, so
 * `degraded` is announced only when arriving from `online`, and never
 * un-announced.
 */
const WARM_UP_DELAY_MS = 4_000;

export function OfflineRuntime() {
  const { t, i18n } = useTranslation('app');
  const showToast = useToast();
  const connectivity = useConnectivity();
  const sync = useSyncStatus();
  const previous = useRef<Connectivity>(connectivity);
  const announcedSync = useRef<number | null>(sync.lastSyncedAt);
  const warmedUpFor = useRef<string | null>(null);

  // A board can be created offline only if the board editor is already on
  // the device — see warmUp.ts. Once per language, a few seconds after the
  // app has settled, and only while the connection is good: the editor's
  // own language file is part of what is kept, so a language chosen later
  // is kept too.
  const language = i18n.language;
  useEffect(() => {
    if (connectivity !== 'online' || warmedUpFor.current === language) return;

    const timer = setTimeout(() => {
      warmedUpFor.current = language;
      void warmUpBoardEditor(language).then((done) => {
        // Not this time (a file did not arrive, the connection dropped):
        // the next change of state to `online` tries again.
        if (!done && warmedUpFor.current === language) warmedUpFor.current = null;
      });
    }, WARM_UP_DELAY_MS);

    return () => clearTimeout(timer);
  }, [connectivity, language]);

  useEffect(() => {
    const before = previous.current;
    previous.current = connectivity;

    if (before === connectivity) return;

    if (connectivity === 'offline') showToast(t('offline.toast.offline'), 'info');
    else if (before === 'offline') showToast(t('offline.toast.online'), 'info');
  }, [connectivity, showToast, t]);

  useEffect(() => {
    if (sync.lastSyncedAt === null || sync.lastSyncedAt === announcedSync.current) return;
    announcedSync.current = sync.lastSyncedAt;
    showToast(t('offline.toast.synced', { count: sync.lastSynced }), 'info');
  }, [sync.lastSyncedAt, sync.lastSynced, showToast, t]);

  return null;
}
