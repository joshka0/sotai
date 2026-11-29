import { useTranslation } from 'react-i18next';
import type { AssistantStep } from '@shared/contracts';
import { Reasoning, ToolCall } from '../ui/Chat';
import '../i18n/register';

/** A run's tool calls and reasoning in order (ADR 0027), live while `running` or as saved with an answer. */
export function RunSteps({ steps, running }: { steps: AssistantStep[]; running: boolean }) {
  const { t } = useTranslation('app');

  const labels = {
    input: t('assistant.chat.steps.input'),
    result: t('assistant.chat.steps.result'),
    error: t('assistant.chat.steps.error'),
    truncated: t('assistant.chat.steps.truncated'),
  };

  const last = steps.length - 1;

  return steps.map((step, index) =>
    step.kind === 'tool' ? (
      <ToolCall key={step.id} name={step.name} state={step.status} input={step.input} output={step.output} truncated={step.truncated} labels={labels} />
    ) : (
      <Reasoning
        key={step.id}
        label={running && index === last ? t('assistant.chat.steps.reasoningRunning') : t('assistant.chat.steps.reasoning')}
        text={step.text}
        streaming={running && index === last}
      />
    ),
  );
}
