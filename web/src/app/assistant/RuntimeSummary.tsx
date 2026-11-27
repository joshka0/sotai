import { useTranslation } from 'react-i18next';
import { BEDROCK_MODELS, type AssistantSettings } from '@shared/contracts';
import '../i18n/register';

/** The member's view of a runtime without personal settings: Off, or Amazon Bedrock with its model and AWS access. */
export function RuntimeSummary({ settings }: { settings: Exclude<AssistantSettings, { runtime: 'cursor' }> }) {
  const { t } = useTranslation('app');

  if (settings.runtime === 'off') return <p className="text-sm text-muted dark:text-muted">{t('assistant.runtime.isOff')}</p>;
  const model = BEDROCK_MODELS.find((option) => option.id === settings.model)?.label ?? settings.model;

  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      {[
        [t('assistant.runtime.legend'), t('assistant.runtime.bedrock')],
        [t('assistant.runtime.model'), model],
        [t('assistant.runtime.credentials'), t(`assistant.runtime.readiness.${settings.credentialReadiness}`)],
      ].map(([term, value]) => (
        <div key={term}>
          <dt className="text-muted dark:text-muted">{term}</dt>
          <dd className="font-medium text-foreground dark:text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
