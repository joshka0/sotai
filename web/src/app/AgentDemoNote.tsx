import { useTranslation } from 'react-i18next';
import { useSessionState } from './fk/session/projection';
import './i18n/register';

/**
 * Public demo only: `.agent` is edited under a shared login, so what one visitor
 * writes there is what the next visitor's connected agents (MCP) read. Says so
 * where the rules are. The session projection supplies the demo flag.
 */
export function AgentDemoNote({ className = '' }: { className?: string }) {
  const { t } = useTranslation('app');
  const data = useSessionState();

  if (!data?.demo) return null;

  return (
    <p role="note" className={`text-[11px] leading-snug text-warning dark:text-warning ${className}`}>
      {t('sidebar.agent.demoNote')}
    </p>
  );
}
