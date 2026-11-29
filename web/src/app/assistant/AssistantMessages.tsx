import type { ReactNode } from 'react';
import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AssistantFeedbackRating, AssistantMessage as StoredMessage, AssistantRunStep, AssistantStep } from '@shared/contracts';
import { AssistantMessage, ChatLoading, ChatLog, UserMessage } from '../ui/Chat';
import { AssistantAnswerActions } from './AssistantFeedback';
import { AssistantMessageContent } from './AssistantMessageContent';
import { RunProgress } from './RunProgress';
import { RunSteps } from './RunSteps';
import '../i18n/register';

export interface AssistantMessagesProps {
  messages: StoredMessage[];
  /** The conversation is being fetched and nothing is on screen yet. */
  loading: boolean;
  /** A run is going: show its progress after the last message and hide the answers' actions. */
  running: boolean;
  streamText: string;
  step: AssistantRunStep | null;
  steps: AssistantStep[];
  reconnecting: boolean;
  onRate: (message: StoredMessage, rating: AssistantFeedbackRating | null) => void;
  /** Shown after the last message, e.g. the survey card. */
  children?: ReactNode;
}

/** The chat panel's message list: user and assistant turns, then the run in progress, then `children`. */
export function AssistantMessages({ messages, loading, running, streamText, step, steps, reconnecting, onRate, children }: AssistantMessagesProps) {
  const { t } = useTranslation('app');

  return (
    <ChatLog scrollLabel={t('assistant.chat.scrollToBottom')}>
      {loading && <ChatLoading label={t('ui.loading')} />}
      {!loading && messages.length === 0 && (
        <div className="py-10 text-center">
          <MessageCircle className="mx-auto h-7 w-7 text-muted dark:text-muted" />
          <p className="mt-2 text-sm text-muted dark:text-muted">{t('assistant.chat.emptyTitle')}</p>
        </div>
      )}
      {messages.map((message) => {
        if (message.role === 'user') return <UserMessage key={message.id}>{message.content}</UserMessage>;
        // An optimistic bubble (a stopped run's partial text) has no server id yet — nothing to rate.
        const rateable = !message.id.startsWith('optimistic-');

        return (
          <AssistantMessage
            key={message.id}
            actions={
              running ? undefined : (
                <AssistantAnswerActions text={message.content} rating={rateable ? (message.feedback ?? null) : undefined} onRate={rateable ? (rating) => onRate(message, rating) : undefined} />
              )
            }
          >
            {message.steps && <RunSteps steps={message.steps} running={false} />}
            <AssistantMessageContent text={message.content} interactive />
          </AssistantMessage>
        );
      })}
      {running && <RunProgress streamText={streamText} step={step} steps={steps} reconnecting={reconnecting} />}
      {children}
    </ChatLog>
  );
}
