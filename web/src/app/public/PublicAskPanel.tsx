import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Sparkles } from 'lucide-react';
import type { PublicSiteInfo } from '@shared/contracts';
import { Markdown } from '../../markdown';
import type { Translate } from '../errorText';
import { RunProgress } from '../assistant/RunProgress';
import { RunSteps } from '../assistant/RunSteps';
import { useMarkdownPublicSite } from './PublicPageBody';
import { createPublicAskAdapter, publicAskErrorText } from './publicAsk';
import { usePublicAsk } from './usePublicAsk';
import '../i18n/register';
import { AssistantMessage, BusyDots, ChatLoading, ChatLog, UserMessage } from '../ui/Chat';
import { Composer } from '../ui/Composer';
import { CloseButton } from '../ui/CloseButton';

/** The server's cap on one question (publicAssistantRunBodySchema). */
const MAX_QUESTION_LENGTH = 4000;

function openStorageKey(slug: string): string {
  return `sotai:public-ask-open:${slug}`;
}

/** Whether the panel was open before a reload / a remount of the site view; per tab, like the signed-in panel's flag. */
function readStoredOpen(slug: string): boolean {
  try {
    return sessionStorage.getItem(openStorageKey(slug)) === '1';
  } catch {
    return false;
  }
}

function storeOpen(slug: string, open: boolean): void {
  try {
    sessionStorage.setItem(openStorageKey(slug), open ? '1' : '0');
  } catch {
    // Storage unavailable: the panel just starts closed after a reload.
  }
}

/**
 * <Markdown>'s reading-view typography is page-sized (72ch column, 2.5rem padding, 1.9rem headings); inside an
 * answer bubble it is trimmed to chat scale. `!` on max-width because the "wide" display setting overrides it with a more specific rule.
 */
const ANSWER_CLASS =
  'min-w-0 [&_.sotai-markdown]:max-w-none! [&_.sotai-markdown]:p-0 [&_.sotai-markdown]:text-[13.5px] [&_.sotai-markdown]:leading-relaxed ' +
  '[&_.sotai-markdown_:is(h1,h2,h3,h4)]:my-2 [&_.sotai-markdown_:is(h1,h2)]:text-base [&_.sotai-markdown_h3]:text-sm [&_.sotai-markdown_h4]:text-sm ' +
  '[&_.sotai-markdown_p]:mb-2 [&_.sotai-markdown_p:last-child]:mb-0 [&_.sotai-markdown_img]:max-w-full';

export interface PublicAskPanelProps {
  site: PublicSiteInfo;
  /** The page on screen, when there is one — sent with each question as the answer's navigation context. */
  pageId?: string;
}

/**
 * "Ask AI about this space": a button in the public site's header that toggles a chat over the site's
 * pages (a fixed sheet under the header), for anonymous visitors. The conversation is read-only Q&A on the
 * server side (public routes, the "Public visitor" system user); this component is only the chat UI — the run itself lives in
 * usePublicAsk, which stays mounted while the panel is closed, so an answer keeps streaming and a reload
 * restores the conversation (publicAsk.ts remembers it per site in localStorage).
 *
 * No feedback buttons, surveys or settings: those belong to signed-in users.
 */
export function PublicAskPanel({ site, pageId }: PublicAskPanelProps) {
  const { t } = useTranslation('app');
  const adapter = useMemo(() => createPublicAskAdapter(site.space), [site.space]);
  const ask = usePublicAsk(adapter, pageId);
  const markdownSite = useMarkdownPublicSite(site);
  const [open, setOpenState] = useState(() => readStoredOpen(site.space));
  const [draft, setDraft] = useState('');
  const busy = ask.isRunning || ask.loading;
  const { hydrate } = ask;

  function setOpen(next: boolean) {
    setOpenState(next);
    storeOpen(site.space, next);
  }

  // First time the panel is on screen: bring back the remembered conversation (and a run still going in it).
  useEffect(() => {
    if (open) hydrate();
  }, [open, hydrate]);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('keydown', onKey);

    return () => document.removeEventListener('keydown', onKey);
    // `setOpen` only reads the site slug, which never changes for a mounted panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit() {
    const text = draft.trim();

    if (!text || busy) return;
    setDraft('');
    const started = await ask.send(text);

    // Not sent (rate limited, not set up, offline…): the question goes back to the input.
    if (!started) setDraft((current) => current || text);
  }

  // On a phone the panel covers the page, so following a link to one of the site's pages has to get it out of the way.
  function onMessagesClick(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest('a[data-sotai-nav]')) return;

    if (window.matchMedia?.('(max-width: 767px)').matches) setOpen(false);
  }

  const errorMessage = ask.error ? publicAskErrorText(t as Translate, ask.error) : null;

  return (
    <>
      {/* The header button toggles the sheet. Short visible label from md up (icon only on a phone); the full sentence is the tooltip and the accessible name. */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('publicSite.ask.button')}
        title={t('publicSite.ask.button')}
        className={`ph-no-capture flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm text-foreground hover:border-border hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10 max-md:justify-center dark:text-foreground dark:hover:border-border dark:hover:bg-surface-muted ${
          open
            ? 'border-border bg-surface-muted dark:border-border dark:bg-surface-muted'
            : 'border-border bg-surface dark:border-border dark:bg-surface'
        }`}
      >
        {ask.isRunning ? <BusyDots /> : <Sparkles size={15} aria-hidden="true" />}
        <span className="hidden md:inline">{t('publicSite.ask.buttonShort')}</span>
      </button>

      <section
        role="dialog"
        aria-label={t('publicSite.ask.title')}
        hidden={!open}
        className="ph-no-capture fixed inset-x-2 bottom-2 z-[60] flex h-[min(80vh,720px)] flex-col overflow-hidden rounded-xl border border-border bg-surface text-foreground shadow-2xl md:inset-x-auto md:bottom-4 md:right-4 md:top-16 md:h-auto md:max-h-[720px] md:w-[420px] dark:border-border dark:bg-surface dark:text-foreground"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5 dark:border-border">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-foreground dark:bg-surface-muted dark:text-muted">
            <Sparkles size={16} aria-hidden="true" />
          </span>
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{t('publicSite.ask.title')}</h2>
          <button
            type="button"
            onClick={ask.reset}
            disabled={busy || ask.messages.length === 0}
            aria-label={t('publicSite.ask.newConversation')}
            title={t('publicSite.ask.newConversation')}
            className="shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted disabled:opacity-40 dark:hover:bg-surface-muted"
          >
            <Plus size={15} aria-hidden="true" />
          </button>
          <CloseButton onPress={() => setOpen(false)} aria-label={t('ui.close')} title={t('ui.close')} className="shrink-0" />
        </div>

        <p className="shrink-0 border-b border-border bg-surface-muted px-3 py-1.5 text-xs text-muted dark:border-border dark:bg-surface-muted dark:text-muted">
          {t('publicSite.ask.intro', { space: site.name })}
        </p>

        {/* The click handler is delegated: it only looks for links rendered inside the answers. */}
        <ChatLog scrollLabel={t('assistant.chat.scrollToBottom')} onClick={onMessagesClick}>
          {ask.loading && <ChatLoading label={t('ui.loading')} />}
          {ask.messages.map((message) =>
            message.role === 'user' ? (
              <UserMessage key={message.id}>{message.content}</UserMessage>
            ) : (
              <AssistantMessage key={message.id}>
                {message.steps && <RunSteps steps={message.steps} running={false} />}
                <div className={ANSWER_CLASS}>
                  <Markdown markdown={message.content} space={site.space} pagePath="" publicSite={markdownSite} />
                </div>
              </AssistantMessage>
            ),
          )}
          {ask.isRunning && <RunProgress streamText={ask.streamText} step={ask.step} steps={ask.steps} reconnecting={ask.reconnecting} />}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger bg-danger-muted px-3 py-2 text-sm text-danger dark:border-danger dark:bg-danger-muted dark:text-danger"
            >
              <span className="min-w-0 flex-1">{errorMessage}</span>
              <CloseButton onPress={ask.dismissError} aria-label={t('ui.close')} className="shrink-0" />
            </div>
          )}
        </ChatLog>

        <div className="shrink-0 p-2.5">
          <Composer
            value={draft}
            onValueChange={setDraft}
            onSubmit={() => void submit()}
            onStop={() => void ask.stop()}
            status={ask.isRunning ? 'streaming' : busy ? 'submitted' : 'ready'}
            placeholder={t('publicSite.ask.placeholder')}
            sendLabel={t('publicSite.ask.send')}
            stopLabel={t('publicSite.ask.stop')}
            maxLength={MAX_QUESTION_LENGTH}
            footer={t('publicSite.ask.poweredBy')}
            focusWhen={open && !busy}
          />
        </div>
      </section>
    </>
  );
}
