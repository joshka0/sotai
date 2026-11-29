import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { useAssistantEnabled } from '../onboarding/useAssistantEnabled';
import { useAssistantRun } from '../assistant/runState';
import { useAssistantUi } from '../assistant/AssistantHost';
import { Spinner } from '../ui/Spinner';

/**
 * "Ask AI" sidebar entry point — split out from Sidebar itself only so
 * it can read useAssistantRun()'s `isRunning`: that hook needs an
 * AssistantRunProvider ancestor, and Sidebar is the one that renders that
 * provider (see below), so it can't call the hook in its own body.
 */
export function AssistantButton() {
  const { t } = useTranslation('app');
  const { isRunning } = useAssistantRun();
  const { open, toggle } = useAssistantUi();
  const onToggle = toggle;
  const enabled = useAssistantEnabled();

  if (!enabled) return null;

  return (
    <button data-onboarding-ask
      type="button"
      aria-expanded={open}
      aria-label={t('assistant.chat.shortTitle')}
      onClick={onToggle}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted"
    >
      <Sparkles size={15} aria-hidden="true" />
      <span>{t('assistant.chat.shortTitle')}</span>
      {/* Visible even while the panel itself is closed — a run keeps going server-side regardless. */}
      {isRunning && <Spinner size="sm" className="ml-auto shrink-0 text-muted" />}
    </button>
  );
}
