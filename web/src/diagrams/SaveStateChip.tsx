import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { dateLocale } from '../app/formatDate';
import './i18n/register';
import { Spinner } from '../app/ui/Spinner';

export type SaveState =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'error'
  | 'outcome-unknown'
  | 'unauthorized'
  | 'invalid-link'
  | 'connecting'
  | 'connected'
  | 'offline';

/** The board's passive save and connection readout, bottom right of the canvas. */
export function SaveStateChip({
  state,
  lastSavedAt,
  onRetry,
  bottom,
  innerRef,
}: {
  state: SaveState;
  lastSavedAt: Date | null;
  onRetry: () => void;
  /** Measured clearance above Excalidraw's own bottom island — see BoardCanvas's layout effect and boardChromeLayout.ts. */
  bottom: number;
  /** So the measurement can read this chip's real rect; null while the chip is in its 'idle' (unrendered) state. */
  innerRef: Ref<HTMLDivElement>;
}) {
  const { t, i18n } = useTranslation('diagrams');

  if (state === 'idle') return null;

  const time = lastSavedAt?.toLocaleTimeString(dateLocale(i18n.language), { hour: '2-digit', minute: '2-digit' }) ?? null;
  const isProblem = state === 'outcome-unknown' || state === 'error' || state === 'unauthorized' || state === 'invalid-link' || state === 'offline';

  return (
    // `bottom` is measured, not the old hard-coded `bottom-14` (Round 25b-1
    // §3): 3.5rem was tuned for Excalidraw's desktop bottom-right "help"
    // island, but in its mobile layout Excalidraw draws a full-width tool
    // island along the bottom instead, and the chip landed 6px inside it.
    // BoardCanvas measures whichever of the two is actually there.
    // pointer-events-none on both this wrapper and the pill below: this chip
    // is a passive status readout, not a control, so it must never be able
    // to intercept a click meant for Excalidraw's own UI beneath/around it
    // (the help button in particular, given how close the two now sit) —
    // the one genuinely interactive bit, the retry button in the 'error'
    // state, opts itself back in below.
    <div ref={innerRef} style={{ bottom }} className="pointer-events-none absolute right-3 z-10">
      <div
        className={
          'pointer-events-none flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs shadow-sm backdrop-blur ' +
          (isProblem
            ? 'border-danger bg-danger-muted text-danger dark:border-danger dark:bg-danger-muted dark:text-danger'
            : 'border-border bg-surface text-muted dark:border-border dark:bg-surface dark:text-muted')
        }
      >
        {state === 'saving' && (
          <>
            <Spinner size="sm" />
            <span>{t('board.save.saving')}</span>
          </>
        )}
        {state === 'saved' && <span>{time ? t('board.save.savedAt', { time }) : t('board.save.saved')}</span>}
        {state === 'outcome-unknown' && <span>{t('app:errors.writeOutcomeUnknown')}</span>}
        {state === 'error' && (
          <>
            <AlertCircle size={12} />
            <span>{t('board.save.failed')}</span>
            <button
              type="button"
              onClick={onRetry}
              className="pointer-events-auto ml-1 underline decoration-dotted underline-offset-2 hover:opacity-80"
            >
              {t('board.save.retry')}
            </button>
          </>
        )}
        {state === 'unauthorized' && (
          <>
            <AlertCircle size={12} />
            <span>{t('board.sessionExpired')}</span>
          </>
        )}
        {state === 'invalid-link' && (
          <>
            <AlertCircle size={12} />
            <span>{t('board.invalidLink')}</span>
          </>
        )}
        {state === 'connecting' && (
          <>
            <Spinner size="sm" />
            <span>{t('board.save.connecting')}</span>
          </>
        )}
        {state === 'connected' && <span>{t('board.save.connected')}</span>}
        {state === 'offline' && (
          <>
            <AlertCircle size={12} />
            <span>{t('board.save.offline')}</span>
          </>
        )}
      </div>
    </div>
  );
}
