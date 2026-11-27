import { useRetainedOfflineWork } from '../app/offline/retainedWork';
import { useTranslation } from 'react-i18next';
import type { ConnectionStatus } from './collab';
import { NS } from './i18n';

/**
 * The collab indicator: a chip with a shape and a word (board F05/F06, 2026-10-30). Reading says Live and how
 * many people view the page; the edit modes say Saved, because every keystroke syncs; Reconnecting, Offline
 * and Not saved name themselves. The shape still carries the state without colour (filled disc connected,
 * open ring connecting, struck ring offline), and the full sentence stays the accessible name and tooltip.
 */
export function ConnectionBadge({ status, peers, editing }: { status: ConnectionStatus; peers: number; editing: boolean }) {
  const { t } = useTranslation(NS);
  const { t: appText } = useTranslation('app');
  const retained = useRetainedOfflineWork();
  const state = t(`status.${status === 'refused' ? 'unsaved' : status}`);
  const title = t('status.title', { state });

  // The peer count used to be its own faint span on the row; with the row down
  // to a dot it rides along in the tooltip instead of disappearing.
  const label = status === 'refused' ? appText(retained.unavailable ? 'offline.readOnlyVolatile' : 'offline.readOnly') :
    status === 'connected' && peers > 0
      ? `${title} ${t('status.peers', { count: peers })}`
      : status === 'unsaved'
        ? `${title}. ${t('status.unsavedHint')}`
        : title;

  return (
    <span className="sotai-editor__status" data-status={status} role={status === 'refused' ? 'status' : 'img'} aria-label={label} title={label}>
      <svg className="sotai-editor__dot" viewBox="0 0 12 12" aria-hidden="true">
        {status === 'connected' ? (
          <circle cx="6" cy="6" r="4" fill="currentColor" />
        ) : (
          <circle cx="6" cy="6" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
        )}
        {status === 'offline' ? (
          <path d="M3.2 8.8 8.8 3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        ) : null}
        {status === 'unsaved' || status === 'refused' ? <path d="M6 3.4v3.2M6 8.4v.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /> : null}
      </svg>
      {/* Every state carries a word beside its shape, so colour is never the only signal. */}
      <span className="sotai-editor__status-text" aria-hidden={status === 'refused' ? undefined : true}>
        {status === 'refused' ? label : status === 'unsaved'
          ? t('status.unsavedShort')
          : status === 'offline'
            ? t('status.chipOffline')
            : status === 'connecting'
              ? t('status.chipConnecting')
              : editing
                ? t('status.chipSaved')
                : peers > 0
                  ? `${t('status.chipLive')} · ${t('status.chipViewing', { count: peers + 1 })}`
                  : t('status.chipLive')}
      </span>
    </span>
  );
}
