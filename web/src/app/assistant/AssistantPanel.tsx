import { useSidebarRightEdge } from './useSidebarRightEdge';
import { Hint } from '../onboarding/Hint';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { useRouteSpace } from '../fk/root/RouteContext';
import { useTranslation } from 'react-i18next';
import { Bot, ChevronUp, History, Minus, Plus, Settings } from 'lucide-react';
import type { AssistantFeedbackRating, AssistantMessage, AssistantRunMode } from '@shared/contracts';
import { api } from '../api';
import { useAssistantRun } from './runState';
import { runtimeReady } from './runtimeModes';
import { useApiErrorText } from '../errorText';
import { useActivePageId, useLocalStorage } from '../hooks';
import { useToast } from '../ui/Toast';
import { ChatHistory } from '../ui/ChatHistory';
import { ChatLoading } from '../ui/Chat';
import { formatDate } from '../formatDate';
import { AssistantSettingsModal } from './AssistantSettingsModal';
import { useAssistantFeedback } from './AssistantFeedback';
import { AssistantMessages } from './AssistantMessages';
import { AssistantComposer } from './AssistantComposer';
import { AssistantAgentRules } from './AssistantAgentRules';
import { AssistantSurveyCard } from './AssistantSurvey';
import '../i18n/register';
import { CloseButton } from '../ui/CloseButton';

export interface AssistantPanelProps {
  /**
   * Panel stays mounted while closed (`open` only toggles CSS `hidden`) —
   * historically so a running stream survived, but a run is server-side
   * tracked by AssistantRunProvider now regardless of this panel's
   * mount/open state (see runState.tsx). Kept mounted anyway: cheaper than
   * re-fetching the conversation/settings queries on every toggle.
   */
  open: boolean;
  onClose: () => void;
}

// sessionStorage (not localStorage): "survive a reload" per the
// brief, deliberately scoped to the tab — a stale conversation id carried
// forever across every future tab/session isn't worth the persistence.
const CONVERSATION_STORAGE_KEY = 'sotai:assistant:conversationId';

function readStoredConversationId(): string | null {
  try {
    return sessionStorage.getItem(CONVERSATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeConversationId(id: string | null) {
  try {
    if (id) sessionStorage.setItem(CONVERSATION_STORAGE_KEY, id);
    else sessionStorage.removeItem(CONVERSATION_STORAGE_KEY);
  } catch {
    // Storage full/unavailable (private mode) — state still works in-memory for this session.
  }
}

/**
 * The "Ask AI" chat panel — opened from Sidebar (which owns the open/close
 * state), floating above it bottom-left. Ported from a sibling project's
 * assistant-widget.tsx, trimmed to Sotai's slimmer contract: no file
 * attachments, explain mode or element picker — just Ask/Agent + streamed
 * text. Completed assistant replies render as sanitized markdown (see
 * chatMarkdown.ts's own minimal unified pipeline — deliberately not
 * web/src/markdown's <Markdown>, to avoid its mentionable-list fetch firing
 * on every message for a `space`/`pagePath` this panel doesn't really have a
 * stable one of); the in-progress streaming bubble stays plain pre-wrapped
 * text (re-parsing markdown on every delta buys nothing since it's about to
 * be replaced), and user messages are always plain text.
 *
 * The actual run — starting it, subscribing to its NDJSON events, surviving
 * disconnects/F5/navigation — lives in useAssistantRun() (runState.tsx),
 * shared with the Sidebar button's spinner. This component is purely
 * conversation UI: which conversation is shown, the message list, the
 * composer, and reflecting that hook's live streamText/step/reconnecting.
 */

export function AssistantPanel({ open, onClose }: AssistantPanelProps) {
  const { t, i18n } = useTranslation('app');
  const errorText = useApiErrorText();
  const showToast = useToast();
  const run = useAssistantRun();
  const queryClient = useQueryClient();
  const location = useLocation();
  const pageId = useActivePageId();
  const currentPath = location.pathname;
  const sidebarEdge = useSidebarRightEdge();
  // AssistantHost reads the active space from the root route.
  const space = useRouteSpace() ?? null;
  // `.agent` rules indicator (owner spec, 21.09.2026; widened 22.09.2026) —
  // shares the ['spaces'] cache with Sidebar/SpaceSwitcher (no extra
  // request). `agentRules` is present for every MEMBER once the space has
  // any `.agent` pages; only its `path` is admin-only (server/routes.ts's
  // GET /api/spaces) — the render below picks link-vs-plain-text on that.
  const { data: spacesData } = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces });
  const agentRules = space ? spacesData?.spaces.find((s) => s.slug === space)?.agentRules : undefined;

  const [conversationId, setConversationId] = useState<string | null>(readStoredConversationId);
  const [startNew, setStartNew] = useState(false);
  const [pendingMessages, setPendingMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  // Owner (17.09): Agent is the default mode — Ask stays one click away. The
  // assistant is mostly asked to CHANGE pages, and starting in Ask meant every
  // such request had to be re-sent after switching.
  // The minimized state is remembered between sessions — like the fact of the panel being open.
  const [minimized, setMinimized] = useLocalStorage('sotai:assistant-minimized', false);
  const [runMode, setRunMode] = useState<AssistantRunMode>('agent');
  // Covers the gap between clicking send and run.start()'s POST resolving —
  // run.isRunning only flips once the server has actually accepted the run,
  // so without this the conversation query could refetch (and briefly show
  // stale data) in that window. Mirrors the old code's synchronous
  // setIsRunning(true) before its network call.
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Survey card: `engagedSurveyId` keeps it on screen after the first answer
  // (the server stops reporting the survey as due at once, but the optional
  // comment step and the "Thanks!" line still follow); `finishedSurveyIds`
  // stops it coming back from a stale cached `surveyDue` in the meantime.
  const [engagedSurveyId, setEngagedSurveyId] = useState<string | null>(null);
  const [finishedSurveyIds, setFinishedSurveyIds] = useState<string[]>([]);
  const busy = run.isRunning || isSubmitting;

  // Per space: a space admin's shared key (source 'space') exists only while the chat is opened in that space.
  const settings = useQuery({ queryKey: ['assistant', 'settings', space], queryFn: () => api.getAssistantSettings(space) });

  const conversation = useQuery({
    queryKey: ['assistant', 'chat', conversationId ?? 'latest'],
    queryFn: () => api.getAssistantConversation(conversationId),
    // Stays enabled during a run: after F5 the saved user question must show
    // above the live stream (the run hook invalidates it again on complete).
    enabled: !isSubmitting,
  });

  const conversations = useQuery({ queryKey: ['assistant', 'conversations'], queryFn: api.listAssistantConversations });

  // Tells the run hook whether it's OK to toast "finished" — only while this
  // panel isn't visible (open prop only toggles CSS `hidden`, panel itself
  // stays mounted, so this must track `open`, not mount/unmount).
  useEffect(() => {
    run.setPanelOpen(open);

    return () => run.setPanelOpen(false);
    // run.setPanelOpen is stable (useCallback, [] deps in runState.tsx) — `run` itself
    // is a fresh object every provider render, so depending on it would refire every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, run.setPanelOpen]);

  // A run started elsewhere in this app instance (F5 reconnect via
  // AssistantRunProvider's mount effect, or a run started before this
  // conversation was selected) may belong to a different conversation than
  // the one currently shown — follow it so the live text lands somewhere visible.
  useEffect(() => {
    const runConversationId = run.activeRun?.conversationId;

    if (runConversationId && runConversationId !== conversationId) {
      setStartNew(false);
      setConversationId(runConversationId);
      storeConversationId(runConversationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.activeRun?.conversationId]);

  // A run's finished message, applied optimistically the instant it lands
  // (deduped by id below) rather than waiting for the invalidated query's
  // refetch — see runState.tsx's `lastMessage` doc comment.
  useEffect(() => {
    const message = run.lastMessage;

    if (!message) return;
    setPendingMessages((current) => (current.some((m) => m.id === message.id) ? current : [...current, message]));
  }, [run.lastMessage]);

  // Once the invalidated conversation query has actually refetched, its
  // `messages` is the authoritative list — drop the optimistic overlay.
  useEffect(() => {
    setPendingMessages([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.dataUpdatedAt]);

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }

    document.addEventListener('keydown', onKey);

    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const ready = runtimeReady(settings.data);
  const storedMessages = startNew ? [] : (conversation.data?.messages ?? []);
  const messages = useMemo(() => [...storedMessages, ...pendingMessages], [storedMessages, pendingMessages]);
  const activeConversationId = conversationId ?? conversation.data?.conversationId ?? null;
  const dueSurveyId = conversation.data?.surveyDue?.afterMessageId ?? null;

  // Only for the latest answer: a cached `surveyDue` from before a newer message must not resurface.
  const surveyId =
    engagedSurveyId ?? (dueSurveyId && !finishedSurveyIds.includes(dueSurveyId) && messages[messages.length - 1]?.id === dueSurveyId ? dueSurveyId : null);

  const surveyConversationId = startNew ? null : activeConversationId;
  const showSurvey = Boolean(surveyId && surveyConversationId && !busy);

  // Ratings of messages kept in local state (a just-finished run's answer, shown until the refetch lands).
  const feedback = useAssistantFeedback((messageId, rating) =>
    setPendingMessages((current) => current.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m))),
  );

  function rate(message: AssistantMessage, rating: AssistantFeedbackRating | null) {
    feedback.mutate({ messageId: message.id, rating, previous: message.feedback ?? null });
  }

  function newConversation() {
    if (busy) return;
    setStartNew(true);
    setConversationId(null);
    storeConversationId(null);
    setPendingMessages([]);
    setEngagedSurveyId(null);
    setDraft('');
  }

  function selectConversation(id: string) {
    if (busy) return;
    setStartNew(false);
    setConversationId(id);
    storeConversationId(id);
    setPendingMessages([]);
    setEngagedSurveyId(null);
  }

  async function stop() {
    const partial = run.streamText;

    if (partial.trim()) {
      setPendingMessages((current) => [
        ...current,
        { id: `optimistic-stopped-${Date.now()}`, role: 'assistant', content: partial, createdAt: new Date().toISOString() },
      ]);
    }

    await run.stop();
  }

  async function submit() {
    const message = draft.trim();

    if (!message || busy || !ready) return;
    const now = new Date().toISOString();
    const optimistic: AssistantMessage = { id: `optimistic-${Date.now()}`, role: 'user', content: message, createdAt: now };
    setPendingMessages((current) => [...current, optimistic]);
    setDraft('');
    setIsSubmitting(true);

    try {
      const res = await run.start({
        message,
        runMode,
        conversationId: startNew ? null : activeConversationId,
        startNew,
        currentPath,
        space,
        pageId: pageId ?? null,
      });

      setStartNew(false);
      setConversationId(res.conversationId);
      storeConversationId(res.conversationId);
    } catch (error) {
      // The run never started server-side — drop the optimistic bubble, it was never sent.
      setPendingMessages((current) => current.filter((m) => m.id !== optimistic.id));
      showToast(errorText(error, 'assistant.chat.sendFailed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section
      role="dialog"
      aria-label={t('assistant.chat.title')}
      hidden={!open}
      // Owner (17.09): the panel is on the right and can be minimized.
      // Minimizing is a crop to the height of the header, NOT unmounting: the
      // conversation, an unfinished run and unsent text stay in place, and
      // expanding brings everything back as it was.
      className={`ph-no-capture fixed bottom-14 right-2 z-[70] flex w-[440px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl max-md:inset-x-2 max-md:bottom-2 max-md:w-auto md:bottom-2 dark:border-border dark:bg-surface ${
        minimized ? 'h-[52px]' : 'h-[min(88vh,960px)] max-md:h-[min(70vh,720px)]'
      }`}
    >
      {open && !minimized && <Hint id="ask-ai" target="[data-onboarding-ask]" />}
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5 dark:border-border">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-foreground dark:bg-surface-muted dark:text-muted">
          <Bot size={16} aria-hidden="true" />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground dark:text-foreground">{t('assistant.chat.title')}</h2>
        <button
          type="button"
          onClick={newConversation}
          disabled={busy}
          aria-label={t('assistant.chat.new')}
          title={t('assistant.chat.new')}
          className="shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted disabled:opacity-40 dark:hover:bg-surface-muted"
        >
          <Plus size={15} />
        </button>
        <ChatHistory
          trigger={<History size={15} />}
          label={t('assistant.chat.history')}
          items={(conversations.data?.items ?? []).map((item) => ({
            id: item.conversationId,
            title: item.title || t('assistant.chat.untitled'),
            meta: formatDate(item.updatedAt, i18n.language),
          }))}
          activeId={activeConversationId}
          currentLabel={t('assistant.chat.currentConversation')}
          emptyText={t('assistant.chat.noHistory')}
          loadingText={t('ui.loading')}
          loading={conversations.isLoading}
          onSelect={selectConversation}
          className="w-auto shrink-0"
        />
        <button
          type="button"
          onClick={() => setMinimized((v) => !v)}
          aria-label={minimized ? t('assistant.chat.expand') : t('assistant.chat.minimize')}
          title={minimized ? t('assistant.chat.expand') : t('assistant.chat.minimize')}
          className="shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted dark:hover:bg-surface-muted"
        >
          {minimized ? <ChevronUp size={15} /> : <Minus size={15} />}
        </button>
        <CloseButton onPress={onClose} aria-label={t('assistant.chat.close')} className="shrink-0" />
      </div>

      {settings.isLoading ? (
        <div className="flex-1 p-3">
          <ChatLoading label={t('ui.loading')} />
        </div>
      ) : !ready ? (
        <div className="m-3 rounded-lg border border-border bg-surface-muted p-3 text-sm dark:border-border dark:bg-surface-muted">
          <p className="font-medium text-foreground dark:text-foreground">{t('assistant.chat.notConfiguredTitle')}</p>
          <p className="mt-1 text-muted dark:text-muted">{t('assistant.chat.notConfiguredDescription')}</p>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="mt-2.5 flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm text-accent-foreground dark:bg-accent dark:text-accent-foreground"
          >
            <Settings size={14} />
            {t('assistant.chat.openSettings')}
          </button>
        </div>
      ) : (
        <>
          <AssistantMessages
            messages={messages}
            loading={conversation.isLoading && messages.length === 0}
            running={run.isRunning}
            streamText={run.streamText}
            step={run.step}
            steps={run.steps}
            reconnecting={run.reconnecting}
            onRate={rate}
          >
            {showSurvey && surveyId && surveyConversationId && (
              <AssistantSurveyCard
                key={surveyId}
                conversationId={surveyConversationId}
                afterMessageId={surveyId}
                onEngaged={() => {
                  setEngagedSurveyId(surveyId);
                  void queryClient.invalidateQueries({ queryKey: ['assistant', 'chat'] });
                }}
                onFinished={() => {
                  setEngagedSurveyId(null);
                  setFinishedSurveyIds((ids) => [...ids, surveyId]);
                }}
              />
            )}
          </AssistantMessages>

          {agentRules?.used && <AssistantAgentRules rules={agentRules} space={space} />}

          <div className="shrink-0 p-2.5">
            <AssistantComposer
              draft={draft}
              onDraftChange={setDraft}
              runMode={runMode}
              onRunModeChange={setRunMode}
              busy={busy}
              running={run.isRunning}
              onSubmit={() => void submit()}
              onStop={() => void stop()}
            />
          </div>
        </>
      )}

      {settingsOpen && <AssistantSettingsModal space={space} onClose={() => setSettingsOpen(false)} />}
    </section>
  );
}
