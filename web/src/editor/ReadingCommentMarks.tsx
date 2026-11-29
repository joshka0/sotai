import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { CollabSession } from './collab';
import { resolveAnchors, type AnchoredThread, type PageEditorComments, type ThreadPreview } from './comment-anchors';
import { debounce } from './debounce';
import { NS } from './i18n';
import { createRenderedLocator } from './reading-anchors';
import { collectRenderedText, rangeForOffsets } from './reading-text';
import './reading-comment-marks.css';

/** The prose changes in bursts (a peer typing, a block patched): measure once it settles. */
const REMEASURE_DEBOUNCE_MS = 150;

const PREVIEW_CHARS = 120;

const HIGHLIGHT = 'sotai-comment';

const HIGHLIGHT_ACTIVE = 'sotai-comment-active';

/** The CSS Custom Highlight API: where it is missing, Reading mode draws no marks. */
const highlightsSupported = () => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight === 'function';

/** A thread's range in the rendered prose. */
interface Mark {
  id: string;
  range: Range;
  /** Length of the range in source characters: the narrowest mark wins where marks overlap. */
  size: number;
}

interface Hover {
  id: string;
  x: number;
  y: number;
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };

  if (doc.caretPositionFromPoint) {
    const position = doc.caretPositionFromPoint(x, y);

    return position ? { node: position.offsetNode, offset: position.offset } : null;
  }

  const range = doc.caretRangeFromPoint?.(x, y);

  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** The caret is in the range and the pointer is over its text, not in the blank beside the line's end. */
function pointerOver(mark: Mark, x: number, y: number, caret: { node: Node; offset: number }): boolean {
  if (!mark.range.isPointInRange(caret.node, caret.offset)) return false;

  return Array.from(mark.range.getClientRects()).some((box) => x >= box.left - 1 && x <= box.right + 1 && y >= box.top - 1 && y <= box.bottom + 1);
}

function markAt(marks: readonly Mark[], x: number, y: number): Mark | null {
  if (marks.length === 0) return null;
  const caret = caretAt(x, y);

  if (!caret) return null;
  let best: Mark | null = null;

  for (const mark of marks) if (pointerOver(mark, x, y, caret) && (!best || mark.size < best.size)) best = mark;

  return best;
}

function paint(marks: readonly Mark[], activeId: string | null): void {
  const plain = marks.filter((mark) => mark.id !== activeId).map((mark) => mark.range);
  const active = marks.filter((mark) => mark.id === activeId).map((mark) => mark.range);

  for (const [name, ranges, priority] of [[HIGHLIGHT, plain, 0], [HIGHLIGHT_ACTIVE, active, 1]] as const) {
    if (ranges.length === 0) {
      CSS.highlights.delete(name);
      continue;
    }

    const highlight = new Highlight(...ranges);
    highlight.priority = priority;
    CSS.highlights.set(name, highlight);
  }
}

function excerpt(body: string): string {
  const flat = body.trim().replace(/\s+/g, ' ');
  const chars = Array.from(flat);

  return chars.length > PREVIEW_CHARS ? `${chars.slice(0, PREVIEW_CHARS).join('').trimEnd()}…` : flat;
}

/**
 * Marks over the commented text in Reading mode (ADR 0017), as in Live and Source mode:
 * shaded text, a click opens the thread, and a mouse pointer over it shows the first comment.
 *
 * The marks are CSS Custom Highlights over Ranges, so the rendered DOM is not
 * changed and the per-block patch (ADR 0024) is not disturbed. A thread's
 * source range is placed in the rendered text by reading-anchors.ts; a thread
 * that cannot be placed has no mark and stays in the panel.
 */
export function ReadingCommentMarks({ container, session, comments, synced }: { container: RefObject<HTMLElement | null>; session: CollabSession | null; comments: PageEditorComments; synced: boolean }) {
  const { t } = useTranslation(NS);
  const marks = useRef<readonly Mark[]>([]);
  const latest = useRef(comments);
  latest.current = comments;
  const [hover, setHover] = useState<Hover | null>(null);
  const { threads, activeThreadId } = comments;

  // Place every unresolved thread in the prose, and again whenever the prose changes.
  useEffect(() => {
    const host = container.current;

    // Not before the page text arrived: an empty Y.Text would detach every thread.
    if (!host || !session || !synced || !highlightsSupported()) return;

    const measure = () => {
      const rendered = collectRenderedText(host);
      const source = session.ytext.toString();
      const locate = createRenderedLocator(source, rendered.text);
      const open = threads.filter((thread) => !thread.resolved);
      const resolved = resolveAnchors(session.ytext, open);
      const next: Mark[] = [];

      for (const thread of open) {
        const range = resolved.get(thread.id);
        const span = range ? locate(range) : null;
        const dom = span ? rangeForOffsets(rendered, span.from, span.to) : null;

        if (range && dom) next.push({ id: thread.id, range: dom, size: range.to - range.from });
      }

      marks.current = next;
      paint(next, latest.current.activeThreadId);
    };

    const remeasure = debounce(measure, REMEASURE_DEBOUNCE_MS);
    measure();
    const edits = new MutationObserver(remeasure);
    edits.observe(host, { childList: true, subtree: true, characterData: true });

    return () => {
      edits.disconnect();
      remeasure.cancel();
      marks.current = [];
      CSS.highlights.delete(HIGHLIGHT);
      CSS.highlights.delete(HIGHLIGHT_ACTIVE);
    };
  }, [container, session, synced, threads]);

  useEffect(() => {
    if (highlightsSupported()) paint(marks.current, activeThreadId);
  }, [activeThreadId]);

  // Click and hover.
  useEffect(() => {
    const host = container.current;

    if (!host || !highlightsSupported()) return;
    // The cursor is set on the reading surface around the prose, so the prose element itself stays as rendered.
    const pointerTarget = host.parentElement ?? host;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    let frame = 0;
    let hovered: string | null = null;

    const leave = () => {
      cancelAnimationFrame(frame);
      hovered = null;
      pointerTarget.style.cursor = '';
      setHover(null);
    };

    const onClick = (event: MouseEvent) => {
      // A double click or a drag that selects text is a selection, not a click on a mark.
      if (event.detail > 1) return;
      const selection = window.getSelection();

      if (selection && !selection.isCollapsed && selection.anchorNode && host.contains(selection.anchorNode)) return;

      if (event.target instanceof Element && event.target.closest('a, button, input, textarea, select, summary')) return;
      const mark = markAt(marks.current, event.clientX, event.clientY);

      if (mark) latest.current.onSelectThread(mark.id);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !finePointer?.matches) return;
      const { clientX: x, clientY: y } = event;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const mark = markAt(marks.current, x, y);
        pointerTarget.style.cursor = mark ? 'pointer' : '';
        const id = mark?.id ?? null;

        if (id === hovered) return;
        hovered = id;
        setHover(id ? { id, x, y } : null);
      });
    };

    const hide = () => {
      if (hovered) leave();
    };

    host.addEventListener('click', onClick);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', leave);
    host.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, true);

    return () => {
      leave();
      host.removeEventListener('click', onClick);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', leave);
      host.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, [container]);

  const preview = hover ? threads.find((thread: AnchoredThread) => thread.id === hover.id)?.preview : undefined;

  if (!hover || !preview) return null;

  return createPortal(<PreviewCard preview={preview} hover={hover} replies={t('commentMark.replies', { count: preview.replies })} />, document.body);
}

const CARD_WIDTH = 288;

const CARD_GAP = 14;

const CARD_FLIP_HEIGHT = 160;

function PreviewCard({ preview, hover, replies }: { preview: ThreadPreview; hover: Hover; replies: string }) {
  const left = Math.max(8, Math.min(hover.x - CARD_WIDTH / 2, window.innerWidth - CARD_WIDTH - 8));
  const above = hover.y > window.innerHeight - CARD_FLIP_HEIGHT;

  return (
    <div
      role="tooltip"
      style={{ left, top: above ? hover.y - CARD_GAP : hover.y + CARD_GAP, width: CARD_WIDTH, transform: above ? 'translateY(-100%)' : undefined }}
      className="pointer-events-none fixed z-50 max-w-[calc(100vw-1rem)] rounded-md border border-border bg-surface px-3 py-2 text-xs text-foreground shadow-md dark:border-border dark:bg-surface dark:text-foreground"
    >
      <div className="font-medium">{preview.author}</div>
      <p className="mt-0.5 break-words text-muted dark:text-muted">{excerpt(preview.body)}</p>
      {preview.replies > 0 && <div className="mt-1 text-muted dark:text-muted">{replies}</div>}
    </div>
  );
}
