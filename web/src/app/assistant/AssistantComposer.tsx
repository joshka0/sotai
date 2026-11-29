import { useTranslation } from 'react-i18next';
import type { AssistantRunMode } from '@shared/contracts';
import { Composer } from '../ui/Composer';
import '../i18n/register';

function segmentClass(active: boolean): string {
  return `flex-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
    active
      ? 'bg-surface text-foreground shadow-sm dark:bg-surface-muted dark:text-foreground'
      : 'text-muted hover:text-foreground dark:text-muted dark:hover:text-foreground'
  }`;
}

export interface AssistantComposerProps {
  draft: string;
  onDraftChange: (draft: string) => void;
  runMode: AssistantRunMode;
  onRunModeChange: (mode: AssistantRunMode) => void;
  /** A run is starting or going: the mode and the field are locked. */
  busy: boolean;
  /** The run has started on the server: the send button becomes a stop button. */
  running: boolean;
  onSubmit: () => void;
  onStop: () => void;
}

/** The chat panel's message box: the Ask / Agent switch, the field, send or stop, and the privacy note. */
export function AssistantComposer({ draft, onDraftChange, runMode, onRunModeChange, busy, running, onSubmit, onStop }: AssistantComposerProps) {
  const { t } = useTranslation('app');

  return (
    <Composer
      value={draft}
      onValueChange={onDraftChange}
      onSubmit={onSubmit}
      onStop={onStop}
      status={running ? 'streaming' : busy ? 'submitted' : 'ready'}
      placeholder={t('assistant.chat.placeholder')}
      sendLabel={t('assistant.chat.send')}
      stopLabel={t('assistant.chat.stop')}
      toolbar={
        <>
          <div className="flex gap-0.5 rounded-md bg-surface-muted p-0.5 dark:bg-surface-muted">
            {(['ask', 'agent'] as const).map((mode) => (
              <button key={mode} type="button" disabled={busy} title={t(`assistant.chat.modeHints.${mode}`)} onClick={() => onRunModeChange(mode)} className={segmentClass(runMode === mode)}>
                {t(`assistant.chat.modes.${mode}`)}
              </button>
            ))}
          </div>
          <span className="min-w-0 truncate text-[11px] text-muted">{t(`assistant.chat.modeHints.${runMode}`)}</span>
        </>
      }
      footer={t('assistant.chat.privacyNote')}
    />
  );
}
