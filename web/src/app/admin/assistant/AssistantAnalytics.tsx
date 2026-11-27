import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api';
import { useDocumentTitle } from '../../hooks';
import { PageHeader } from '../../ui/PageHeader';
import { Tabs } from '../../ui/Tabs';
import { RuntimePanel } from '../../assistant/RuntimePanel';
import { ConversationsTab } from './ConversationsTab';
import { ConversationView } from './ConversationView';
import { UnansweredTab } from './UnansweredTab';
import { useAssistantAccess } from './useAssistantAccess';
import { EMPTY_FILTERS, type AnalyticsFilters } from './logic';
import '../../i18n/register';

type TabKey = 'conversations' | 'unanswered' | 'key';

const TAB_KEYS: TabKey[] = ['conversations', 'unanswered', 'key'];

/**
 * `/admin/assistant` — analytics of the AI assistant: every conversation with
 * the signals gathered on it (👍/👎, the periodic survey, questions the
 * assistant reported it could not answer) and a list of those unanswered
 * questions. For an instance admin it covers everything; for a space admin only
 * the spaces they administer (a note under the title says so). Guarded by the
 * access query (GET /api/admin/assistant/access: 403 → "no access"); the server
 * enforces the same restriction on every endpoint. The tab and the open dialog live in
 * the URL (`?tab=`, `?conversation=`); each list's filters live here, above the
 * tabs, so they survive switching tabs and opening a dialog. Instance admins get a
 * third tab, "Runtime": Off, Cursor or Amazon Bedrock, and under Cursor the
 * instance-wide key and the personal-key policy (a space admin manages the key of
 * their own space from the sidebar's space menu).
 */
export function AssistantAnalytics() {
  const { t } = useTranslation('app');
  const access = useAssistantAccess();
  useDocumentTitle(t('assistantAdmin.title'));

  if (access.isPending) {
    return <div className="flex h-full items-center justify-center p-8 text-sm text-muted">{t('ui.loading')}</div>;
  }

  if (access.isError && !(access.error instanceof ApiError && access.error.status === 403)) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-danger dark:text-danger">{t('assistantAdmin.loadFailed')}</div>
    );
  }

  if (access.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm text-muted dark:text-muted">{t('admin.noAccess')}</p>
        <Link to="/" className="text-sm text-accent underline underline-offset-2 dark:text-accent">
          {t('admin.backHome')}
        </Link>
      </div>
    );
  }

  return <AssistantAnalyticsContent spaces={access.data.scope === 'spaces' ? (access.data.spaceRefs?.map((ref) => ref.name) ?? access.data.spaces) : null} />;
}

/** `spaces` = the names (slugs from an older server) of the spaces a space admin is limited to; null for an instance admin (who also gets the shared-key tab). */
function AssistantAnalyticsContent({ spaces }: { spaces: string[] | null }) {
  const instanceAdmin = spaces === null;
  const { t } = useTranslation('app');
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversationFilters, setConversationFilters] = useState<AnalyticsFilters>(EMPTY_FILTERS);
  const [unansweredFilters, setUnansweredFilters] = useState<AnalyticsFilters>(EMPTY_FILTERS);

  const rawTab = searchParams.get('tab');
  // `?tab=key` is honoured for an instance admin only; anyone else falls back to the first tab.
  const tab: TabKey = TAB_KEYS.includes(rawTab as TabKey) && (rawTab !== 'key' || instanceAdmin) ? (rawTab as TabKey) : 'conversations';
  const conversationId = searchParams.get('conversation');

  function selectTab(key: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', key);
      next.delete('conversation');

      return next;
    });
  }

  // A filter change goes back to the first page; a page change keeps the filters.
  const changeFilters = (set: (update: (prev: AnalyticsFilters) => AnalyticsFilters) => void) => (patch: Partial<AnalyticsFilters>) =>
    set((prev) => ({ ...prev, ...patch, offset: 0 }));

  const changeOffset = (set: (update: (prev: AnalyticsFilters) => AnalyticsFilters) => void) => (offset: number) =>
    set((prev) => ({ ...prev, offset }));

  return (
    <div className="h-full overflow-y-auto bg-page">
      <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
        <PageHeader title={t('assistantAdmin.title')} />
        {spaces && (
          <p className="text-xs text-muted dark:text-muted">{t('assistantAdmin.scopeNote', { spaces: spaces.join(', ') })}</p>
        )}
        {conversationId ? (
          <ConversationView conversationId={conversationId} />
        ) : (
          <>
            <Tabs
              active={tab}
              onSelect={selectTab}
              items={[
                { key: 'conversations', label: t('assistantAdmin.tabs.conversations') },
                { key: 'unanswered', label: t('assistantAdmin.tabs.unanswered') },
                ...(instanceAdmin ? [{ key: 'key', label: t('assistantAdmin.tabs.key') }] : []),
              ]}
            />
            {tab === 'conversations' && (
              <ConversationsTab filters={conversationFilters} onChange={changeFilters(setConversationFilters)} onOffset={changeOffset(setConversationFilters)} />
            )}
            {tab === 'unanswered' && (
              <UnansweredTab filters={unansweredFilters} onChange={changeFilters(setUnansweredFilters)} onOffset={changeOffset(setUnansweredFilters)} />
            )}
            {tab === 'key' && (
              <section className="max-w-xl">
                <RuntimePanel />
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
