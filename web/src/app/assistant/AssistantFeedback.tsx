import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AssistantConversation, AssistantFeedbackRating } from '@shared/contracts';
import { api } from '../api';
import { useApiErrorText } from '../errorText';
import { AnswerAction, AnswerActions, CopyAction } from '../ui/Chat';
import { useToast } from '../ui/Toast';
import '../i18n/register';

export interface AssistantFeedbackVars {
  messageId: string;
  /** The rating to store; `null` removes it. */
  rating: AssistantFeedbackRating | null;
  /** What it was before the click — restored if the request fails. */
  previous: AssistantFeedbackRating | null;
}

/** Rewrites one message's rating in every cached conversation (`['assistant', 'chat', …]`). */
function patchRating(
  data: AssistantConversation | undefined,
  messageId: string,
  rating: AssistantFeedbackRating | null,
): AssistantConversation | undefined {
  if (!data || !data.messages.some((m) => m.id === messageId)) return data;

  return { ...data, messages: data.messages.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m)) };
}

/**
 * Optimistic 👍/👎 mutation: the chat cache is patched at once, rolled back with
 * a toast when the request fails, and refetched when it settles so the cache
 * ends up with the server's own state. `applyLocal` mirrors the same change onto
 * messages the panel holds outside the cache (a just-finished run's answer is
 * shown from local state until the invalidated query lands).
 */
export function useAssistantFeedback(applyLocal: (messageId: string, rating: AssistantFeedbackRating | null) => void) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const errorText = useApiErrorText();

  function apply(messageId: string, rating: AssistantFeedbackRating | null) {
    queryClient.setQueriesData<AssistantConversation>({ queryKey: ['assistant', 'chat'] }, (data) => patchRating(data, messageId, rating));
    applyLocal(messageId, rating);
  }

  return useMutation({
    mutationFn: ({ messageId, rating }: AssistantFeedbackVars) => api.setAssistantFeedback(messageId, rating),
    onMutate: ({ messageId, rating }) => apply(messageId, rating),
    onError: (error, { messageId, previous }) => {
      apply(messageId, previous);
      showToast(errorText(error, 'assistant.chat.feedback.failed'));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'chat'] });
    },
  });
}

export interface AssistantAnswerActionsProps {
  /** The answer's text: what the copy button puts on the clipboard. */
  text: string;
  /** The current rating; `undefined` for an answer that cannot be rated (not saved yet), which hides the thumbs. */
  rating?: AssistantFeedbackRating | null;
  /** Called with the new rating: the clicked one, or `null` when the active one was clicked again. */
  onRate?: (rating: AssistantFeedbackRating | null) => void;
}

/** Copy, 👍 and 👎 under an assistant answer. The thumbs are a named group; each is a toggle (`aria-pressed`). */
export function AssistantAnswerActions({ text, rating, onRate }: AssistantAnswerActionsProps) {
  const { t } = useTranslation('app');
  const showToast = useToast();

  function thumb(kind: AssistantFeedbackRating) {
    const active = rating === kind;

    return (
      <AnswerAction
        label={t(`assistant.chat.feedback.${kind}`)}
        kind={kind === 'up' ? 'thumbs-up' : 'thumbs-down'}
        pressed={active}
        onPress={() => onRate?.(active ? null : kind)}
      />
    );
  }

  return (
    <AnswerActions>
      <CopyAction label={t('assistant.chat.copy')} text={text} onError={() => showToast(t('assistant.chat.copyFailed'))} />
      {rating !== undefined && onRate && (
        <div role="group" aria-label={t('assistant.chat.feedback.group')} className="flex items-center">
          {thumb('up')}
          {thumb('down')}
        </div>
      )}
    </AnswerActions>
  );
}
