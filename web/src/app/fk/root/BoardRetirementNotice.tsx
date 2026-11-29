import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissRetiredBoardConflict, hasRetiredBoardConflict, subscribeRetiredBoardConflict } from '../../offline/retirementWork';
import type { IslandBridge } from './bridge';

export function BoardRetirementNotice({ bridge, generation, phase }: { bridge: IslandBridge; generation: number; phase: string }) {
  const conflict = useSyncExternalStore(subscribeRetiredBoardConflict, hasRetiredBoardConflict, hasRetiredBoardConflict);
  const { t } = useTranslation('app');

  if (!conflict || (phase !== 'Authenticated' && phase !== 'Guest') || !bridge.isSessionCurrent(generation, phase)) return null;

  return <div role="alert" className="fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border border-danger bg-danger-muted px-3 py-2 text-sm text-danger shadow-lg">
    <span>{t('routes.nativeBoard.notice.retiredConflict')}</span>
    <button type="button" aria-label={t('ui.close')} onClick={() => {
      if (bridge.isSessionCurrent(generation, phase)) dismissRetiredBoardConflict();
    }} className="rounded px-1">×</button>
  </div>;
}
