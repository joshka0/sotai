import { useTranslation } from 'react-i18next';
import type { AssistantRunStep, AssistantStep } from '@shared/contracts';
import { splitAnswer } from '@shared/assistantAnswerSegments';
import { AssistantMessage, ChatStatus } from '../ui/Chat';
import { runStepText } from './runStream';
import { RunSteps } from './RunSteps';
import '../i18n/register';

export interface RunProgressProps {
  /** The reply as far as it has arrived. */
  streamText: string;
  step: AssistantRunStep | null;
  /** The tool calls and reasoning so far. */
  steps: AssistantStep[];
  reconnecting: boolean;
}

/** The assistant's turn while a run is going: its tool calls and reasoning, the text so far, and a status line. */
export function RunProgress({ streamText, step, steps, reconnecting }: RunProgressProps) {
  const { t } = useTranslation('app');

  return (
    <AssistantMessage streaming>
      <RunSteps steps={steps} running />
      {/* An interactive program (ADR 0048) shows as a placeholder until the answer is complete, never as raw text. */}
      {streamText &&
        splitAnswer(streamText).map((segment, i) =>
          segment.kind === 'markdown' ? (
            <p key={i}>{segment.text}</p>
          ) : (
            <p key={i} data-testid="assistant-openui-placeholder" className="text-xs text-muted">
              {t('assistant.chat.interactive.building')}
            </p>
          ),
        )}
      <ChatStatus warning={reconnecting}>{reconnecting ? t('assistant.chat.reconnecting') : runStepText(t, step)}</ChatStatus>
    </AssistantMessage>
  );
}
