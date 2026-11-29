/**
 * Page comment threads in the editor (ADR 0017).
 *
 * A thread anchors to a text range through two Yjs relative positions, stored
 * on the server and never written into the Markdown. A relative position names
 * the character it sits on, not an offset, so text that other people insert or
 * delete before the range moves it along, and the position survives a server
 * restart (the Y.Doc state is persisted with the page).
 *
 *  - the START is associated to the character at the start index (assoc 0), so
 *    text typed right before the range stays outside it;
 *  - the END is associated to the last selected character (assoc -1), so text
 *    typed right after the range stays outside it.
 *
 * A range that does not resolve (the page text was replaced by Source mode or
 * a Git sync, which changes the Y.Text items) or resolves to empty text is
 * DETACHED: `resolveAnchor` returns null and the panel shows the thread with its
 * quoted text.
 *
 * This file is the editor half: it resolves anchors, draws the ranges as marks
 * and offers the "Comment" action on a selection. The thread list and its data
 * live in app/comments/. Presentation only: nothing here writes to the document.
 */
import { Facet, type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { ySyncFacet } from 'y-codemirror.next';
import * as Y from 'yjs';
import { COMMENT_QUOTE_MAX, type RelativePositionJson } from '@shared/contracts';
import { yIndexMapper } from './remote-selections';
import './comment-anchors.css';

export interface CommentAnchor {
  start: RelativePositionJson;
  end: RelativePositionJson;
}

/** A range of the Y.Text, as indexes. */
export interface AnchorRange {
  from: number;
  to: number;
}

/** What a new thread needs from the editor: where, and what text is there. */
export interface CommentDraft {
  anchor: CommentAnchor;
  quote: string;
}

/** A thread as the editor draws it. */
export interface AnchoredThread {
  id: string;
  anchor: CommentAnchor;
  resolved: boolean;
  /** The first comment, for the preview over a mark in Reading mode. */
  preview?: ThreadPreview;
}

export interface ThreadPreview {
  author: string;
  /** Markdown source of the first comment. */
  body: string;
  /** Comments after the first that are not deleted. */
  replies: number;
}

/**
 * Where a thread points to now, by id: the range, or null when it is
 * detached. Resolved threads are included, so the panel can say where they were.
 */
export type ResolvedAnchors = ReadonlyMap<string, AnchorRange | null>;

export function anchorForRange(ytext: Y.Text, from: number, to: number): CommentAnchor {
  return {
    start: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(ytext, from, 0)) as RelativePositionJson,
    end: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(ytext, to, -1)) as RelativePositionJson,
  };
}

/**
 * The range of `anchor` in `ytext` now, or null when the thread is detached:
 * the positions do not resolve inside this text, or the range is empty or
 * only whitespace. `text` is `ytext.toString()` — pass it when resolving many
 * anchors, it is the expensive part.
 */
export function resolveAnchor(ytext: Y.Text, anchor: CommentAnchor, text: string = ytext.toString()): AnchorRange | null {
  const doc = ytext.doc;

  if (!doc) return null;
  let start: Y.AbsolutePosition | null;
  let end: Y.AbsolutePosition | null;

  try {
    start = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(anchor.start), doc);
    end = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(anchor.end), doc);
  } catch (error) {
    // A stored anchor Yjs cannot read is a detached thread, not a broken page.
    // eslint-disable-next-line no-console
    console.warn('[comments] an anchor could not be resolved, the thread is detached:', error);

    return null;
  }

  if (!start || !end || start.type !== ytext || end.type !== ytext) return null;

  if (end.index <= start.index) return null;

  if (text.slice(start.index, end.index).trim() === '') return null;

  return { from: start.index, to: end.index };
}

export function resolveAnchors(ytext: Y.Text, threads: readonly AnchoredThread[]): Map<string, AnchorRange | null> {
  const text = ytext.toString();

  return new Map(threads.map((thread) => [thread.id, resolveAnchor(ytext, thread.anchor, text)]));
}

/** What the editor is given by the comments panel. */
export interface CommentsConfig {
  threads: readonly AnchoredThread[];
  activeThreadId: string | null;
  /** The user may start a thread: the "Comment" action on a selection is offered. */
  canComment: boolean;
  onSelectThread(id: string): void;
  onStartThread(draft: CommentDraft): void;
}

/** The comments prop of `PageEditor`: what the editor draws, plus where to report the resolved anchors. */
export interface PageEditorComments extends CommentsConfig {
  /** Opens a page-level draft; `quote` is a Reading-mode selection that maps to no single place in the text. */
  onStartPageThread(quote?: string): void;
  /** Where each thread points to now (null: detached), in every mode. See use-comment-anchors.ts. */
  onResolved(resolved: ResolvedAnchors): void;
}

export const commentsFacet = Facet.define<CommentsConfig, CommentsConfig | null>({
  combine: (values) => values[values.length - 1] ?? null,
});

/** The anchor and quote of the main selection, or null when there is none to comment on. */
export function draftFromSelection(state: EditorState): CommentDraft | null {
  const range = state.selection.main;

  if (range.empty) return null;
  const ytext = state.facet(ySyncFacet).ytext;

  // The Y.Text is ahead of, or differs from, the editor (a remote change not shown yet, or "\r"):
  // editor offsets are not Y.Text indexes now, and an anchor made from them would point elsewhere.
  if (ytext.length !== state.doc.length) return null;
  const quote = state.doc.sliceString(range.from, range.to);

  if (quote.trim() === '') return null;

  return { anchor: anchorForRange(ytext, range.from, range.to), quote: quote.slice(0, COMMENT_QUOTE_MAX) };
}

/** The "Comment" button handler of the selection bar, or undefined where the user may not comment. */
export function commentActionFor(view: EditorView): (() => void) | undefined {
  const config = view.state.facet(commentsFacet);

  if (!config?.canComment) return undefined;

  return () => {
    const draft = draftFromSelection(view.state);

    if (draft) config.onStartThread(draft);
  };
}

const THREAD_ATTRIBUTE = 'data-comment-thread';

function build(view: EditorView): DecorationSet {
  const config = view.state.facet(commentsFacet);

  if (!config || config.threads.length === 0) return Decoration.none;
  const ytext = view.state.facet(ySyncFacet).ytext;
  const toEditor = yIndexMapper(ytext, view.state);
  const length = view.state.doc.length;
  const clamp = (index: number) => Math.max(0, Math.min(toEditor(index), length));
  const text = ytext.toString();
  const ranges: Range<Decoration>[] = [];

  for (const thread of config.threads) {
    if (thread.resolved) continue;
    const range = resolveAnchor(ytext, thread.anchor, text);

    if (!range) continue;
    const from = clamp(range.from);
    const to = clamp(range.to);

    if (from >= to) continue;
    ranges.push(
      Decoration.mark({
        class: thread.id === config.activeThreadId ? 'cm-sotai-comment cm-sotai-comment--active' : 'cm-sotai-comment',
        attributes: { [THREAD_ATTRIBUTE]: thread.id },
      }).range(from, to),
    );
  }

  return Decoration.set(ranges, true);
}

const commentMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate): void {
      if (update.docChanged || update.startState.facet(commentsFacet) !== update.state.facet(commentsFacet)) {
        this.decorations = build(update.view);
      }
    }
  },
  {
    decorations: (value) => value.decorations,
    eventHandlers: {
      click(event, view) {
        const target = event.target instanceof HTMLElement ? event.target.closest(`[${THREAD_ATTRIBUTE}]`) : null;
        const id = target?.getAttribute(THREAD_ATTRIBUTE);

        if (id) view.state.facet(commentsFacet)?.onSelectThread(id);
      },
    },
  },
);

/** The marks over commented ranges. The config itself comes through `commentsFacet.of(...)` in a compartment. */
export const commentAnchors: Extension = commentMarks;
