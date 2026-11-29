import { useSyncExternalStore } from 'react';
import { Markdown } from '../../../markdown';
import { shownMarkdown, subscribeBodies } from '../../header/native/historyBodies';

/**
 * The Markdown of the history version on show. The Markdown renderer is React until the page content is native, so the
 * History dialog gives it a place and this draws into it from the text the dialog's command kept.
 */
export function HistoryMarkdown({ space, pagePath }: { space: string; pagePath: string }) {
  const markdown = useSyncExternalStore(subscribeBodies, shownMarkdown);

  return markdown === null ? null : <Markdown markdown={markdown} space={space} pagePath={pagePath} />;
}
