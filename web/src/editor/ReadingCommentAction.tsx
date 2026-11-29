import { useEffect, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquare } from 'lucide-react';
import { COMMENT_QUOTE_MAX } from '@shared/contracts';
import type { CollabSession } from './collab';
import { anchorForRange, type PageEditorComments } from './comment-anchors';
import { sourceRangeForSelection } from './reading-selection';
import { NS } from './i18n';

const BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre, dt, dd';

interface Spot {
  top: number;
  left: number;
}

/** The selection inside `container`, or null. */
function selectionIn(container: HTMLElement): Range | null {
  const selection = window.getSelection();

  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);

  if (!container.contains(range.commonAncestorContainer)) return null;

  return range.toString().trim() === '' ? null : range;
}

/** The visible text of the selection's block before the selection. */
function textBefore(range: Range): string {
  const start = range.startContainer;
  const block = (start instanceof Element ? start : start.parentElement)?.closest(BLOCK);

  if (!block) return '';
  const head = document.createRange();
  head.setStart(block, 0);
  head.setEnd(range.startContainer, range.startOffset);

  return head.toString();
}

/**
 * The **Comment** button over a text selection in Reading mode (ADR 0021).
 * It only appears; selecting text to copy it opens nothing. A selection that
 * maps to one place in the source starts a text-range thread. Any other
 * selection starts a page-level thread that quotes it.
 */
export function ReadingCommentAction({ container, session, comments }: { container: RefObject<HTMLElement | null>; session: CollabSession | null; comments: PageEditorComments }) {
  const { t } = useTranslation(NS);
  const [spot, setSpot] = useState<Spot | null>(null);

  useEffect(() => {
    const update = () => {
      const host = container.current;
      const range = host ? selectionIn(host) : null;

      if (!host || !range) return setSpot(null);
      const box = range.getBoundingClientRect();
      const origin = host.getBoundingClientRect();
      setSpot({ top: box.top - origin.top + host.scrollTop, left: box.left - origin.left + box.width / 2 });
    };

    document.addEventListener('selectionchange', update);
    // A peer's edit above the selection moves it without a selectionchange (ADR 0024).
    const edits = new MutationObserver(update);

    if (container.current) edits.observe(container.current, { childList: true, subtree: true, characterData: true });

    return () => {
      document.removeEventListener('selectionchange', update);
      edits.disconnect();
    };
  }, [container]);

  if (!spot || !comments.canComment) return null;

  const start = () => {
    const host = container.current;
    const range = host ? selectionIn(host) : null;

    if (!range || !session) return;
    const selected = range.toString();
    const quote = selected.trim().slice(0, COMMENT_QUOTE_MAX);
    const source = sourceRangeForSelection(session.ytext.toString(), selected, textBefore(range));
    window.getSelection()?.removeAllRanges();
    setSpot(null);

    if (source) comments.onStartThread({ anchor: anchorForRange(session.ytext, source.from, source.to), quote });
    else comments.onStartPageThread(quote);
  };

  return (
    <button
      type="button"
      // Keep the selection: a mousedown on a button would clear it before the click.
      onMouseDown={(event) => event.preventDefault()}
      onClick={start}
      style={{ top: spot.top, left: spot.left }}
      className="absolute z-20 flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground shadow-md hover:bg-surface-muted dark:border-border dark:bg-surface dark:text-foreground dark:hover:bg-surface-muted"
    >
      <MessageSquare size={14} aria-hidden="true" />
      {t('format.comment')}
    </button>
  );
}
