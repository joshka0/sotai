import { Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { SpaceInfo } from '@shared/contracts';
import '../i18n/register';

export interface AssistantAgentRulesProps {
  rules: NonNullable<SpaceInfo['agentRules']>;
  space: string | null;
}

/**
 * `.agent` rules indicator (widened 22.09.2026 — owner report: a viewer had no sign that space rules even exist).
 * Shown to EVERY member once `used` is true — the server sends `used`/`pages` to anyone, but only includes `path`
 * for whoever can actually open the section (space/instance admin; see shared/contracts.ts's SpaceInfo.agentRules).
 * With a `path`: a clickable link. Without one: plain text with a tooltip explaining what it means, since there's
 * nowhere for a non-admin to navigate to — `.agent` pages stay invisible to them everywhere else.
 */
export function AssistantAgentRules({ rules, space }: AssistantAgentRulesProps) {
  const { t } = useTranslation('app');
  const navigate = useNavigate();
  const text = t('assistant.chat.agentRules', { count: rules.pages });

  return (
    <div className="shrink-0 border-t border-border px-2.5 py-1.5 dark:border-border">
      {rules.path ? (
        <button
          type="button"
          onClick={() => navigate(`/s/${space}/d/${rules.path}`)}
          className="flex items-center gap-1.5 text-xs text-muted hover:text-muted dark:text-muted dark:hover:text-muted"
        >
          <Shield size={12} aria-hidden="true" />
          {text}
        </button>
      ) : (
        <span className="flex items-center gap-1.5 text-xs text-muted dark:text-muted" title={t('assistant.chat.agentRulesHint')}>
          <Shield size={12} aria-hidden="true" />
          {text}
        </span>
      )}
    </div>
  );
}
