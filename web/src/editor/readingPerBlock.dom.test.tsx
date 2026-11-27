// @vitest-environment jsdom
/**
 * Cases 35 and 36 of FAILURE-LIST-reading-per-block.md: the **Comment** button over a Reading selection while a
 * peer edits the page.
 *
 * Why: the button follows `selectionchange`. When a peer's edit replaced the selected paragraph, the selection
 * collapsed and the button vanished (page-comments gate F43-F45). With per-block rendering the selection survives
 * an edit elsewhere, so the button must stay, must start a thread on the selected text, and must follow its block
 * when a block above it changes height (a browser fires no `selectionchange` for a layout shift).
 *
 * These tests mount the real <Markdown> and the real <ReadingCommentAction> in the layout `editor/index.tsx` uses,
 * with a real Y.Text under the session. jsdom has no layout, so `getBoundingClientRect` and `ResizeObserver` are
 * stubbed from a one-rule model: a paragraph is 20px per 30 characters, and blocks stack in document order.
 */
import { useRef, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import * as Y from 'yjs';
import { Markdown } from '../markdown';
import { clearMentionIndex } from '../markdown/mentionIndex';
import { clearPageLinksCache } from '../markdown/wikilinks';
import { ReadingCommentAction } from './ReadingCommentAction';
import { resolveAnchor, type CommentDraft, type PageEditorComments } from './comment-anchors';
import type { CollabSession } from './collab';
import './i18n';

const P = [
  'Finance needs the revised travel numbers before Friday.',
  'Budget sign-off is due on Friday afternoon.',
  'The hiring plan keeps two engineering roles open.',
  'Legal reviews the vendor contract on Tuesday.',
  'The launch is scheduled for the first week of March.',
];

const FIVE = P.join('\n\n');

function Surface({ markdown, ytext, comments }: { markdown: string; ytext: Y.Text; comments: PageEditorComments }) {
  const proseRef = useRef<HTMLDivElement>(null);
  const session = { ytext } as unknown as CollabSession;

  return (
    <div ref={proseRef} className="sotai-editor__prose relative" data-testid="prose">
      <ReadingCommentAction container={proseRef} session={session} comments={comments} />
      <Markdown markdown={markdown} space="eng" pagePath="a.md" />
    </div>
  );
}

function setup(initial: string) {
  const doc = new Y.Doc();
  const ytext = doc.getText('content');
  ytext.insert(0, initial);
  const onStartThread = vi.fn<(draft: CommentDraft) => void>();
  const onStartPageThread = vi.fn<(quote?: string) => void>();

  const comments: PageEditorComments = {
    threads: [],
    activeThreadId: null,
    canComment: true,
    onSelectThread: vi.fn(),
    onStartThread,
    onStartPageThread,
    onResolved: vi.fn(),
  };

  const client = new QueryClient();

  const wrap = (markdown: string): ReactNode => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Surface markdown={markdown} ytext={ytext} comments={comments} />
      </MemoryRouter>
    </QueryClientProvider>
  );

  const view = render(wrap(initial));

  return {
    ...view,
    ytext,
    onStartThread,
    onStartPageThread,
    /** A peer's edit: the shared text changes, then Reading re-renders with it. */
    peerEdit(markdown: string) {
      doc.transact(() => {
        ytext.delete(0, ytext.length);
        ytext.insert(0, markdown);
      });
      view.rerender(wrap(markdown));
    },
  };
}

const paragraphs = () => [...document.querySelectorAll<HTMLElement>('.sotai-md-segment p')];

function select(node: Text, from: number, to: number) {
  document.getSelection()!.setBaseAndExtent(node, from, node, to);
  document.dispatchEvent(new Event('selectionchange'));
}

// --- the one-rule layout model ---------------------------------------------------------------------------------

const LINE = 20;

const heightOfParagraph = (p: Element) => LINE * Math.max(1, Math.ceil((p.textContent ?? '').length / 30));

const allParagraphs = (): Element[] => [...document.querySelectorAll('p')];

const topOfParagraph = (p: Element) => allParagraphs().slice(0, allParagraphs().indexOf(p)).reduce((sum, before) => sum + heightOfParagraph(before), 0);

function rectOf(el: Element): DOMRect {
  const own = el.tagName === 'P' ? [el] : [...el.querySelectorAll('p')];
  const height = own.reduce((sum, p) => sum + heightOfParagraph(p), 0);
  const top = el.tagName === 'P' ? topOfParagraph(el) : 0;

  return { top, bottom: top + height, left: 10, right: 310, width: 300, height, x: 10, y: top, toJSON: () => ({}) } as DOMRect;
}

/** A ResizeObserver that fires, like a browser's, for each observed element whose size changed since last time. */
const observers = new Set<{ callback: ResizeObserverCallback; sizes: Map<Element, number>; targets: Set<Element> }>();

class ModelResizeObserver {
  private readonly entry: { callback: ResizeObserverCallback; sizes: Map<Element, number>; targets: Set<Element> };
  constructor(callback: ResizeObserverCallback) {
    this.entry = { callback, sizes: new Map(), targets: new Set() };
    observers.add(this.entry);
  }
  observe(target: Element) { this.entry.targets.add(target); this.entry.sizes.set(target, rectOf(target).height); }
  unobserve(target: Element) { this.entry.targets.delete(target); }
  disconnect() { observers.delete(this.entry); }
}

/** The browser's layout pass after the DOM changed. */
async function layoutPass() {
  await act(async () => {
    for (const entry of [...observers]) {
      const changed = [...entry.targets].filter((target) => target.isConnected && rectOf(target).height !== entry.sizes.get(target));

      for (const target of changed) entry.sizes.set(target, rectOf(target).height);

      if (changed.length > 0) entry.callback(changed.map((target) => ({ target, contentRect: rectOf(target) }) as unknown as ResizeObserverEntry), {} as ResizeObserver);
    }
  });
}

beforeEach(async () => {
  await i18next.changeLanguage('en');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: () => Promise.resolve({ users: [], links: [], backlinks: [], items: [] }) })));
  vi.stubGlobal('ResizeObserver', ModelResizeObserver);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return rectOf(this); });
  Range.prototype.getBoundingClientRect = function (this: Range) {
    const start = this.startContainer;
    const block = (start instanceof Element ? start : start.parentElement)?.closest('p');

    return block ? rectOf(block) : rectOf(document.body);
  };
});

afterEach(() => {
  cleanup();
  observers.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearMentionIndex();
  clearPageLinksCache();
  document.getSelection()?.removeAllRanges();
  delete (Range.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect;
});

describe('the Comment button over a Reading selection while a peer edits', () => {
  it('35: a selection in an untouched block keeps the Comment button after a peer edit elsewhere, and pressing it starts a thread on that text', async () => {
    const view = setup(FIVE);
    const text = paragraphs()[0]!.firstChild as Text;
    await act(async () => { select(text, 14, 40); });
    expect(document.getSelection()!.toString()).toBe('the revised travel numbers');
    expect(screen.getByRole('button', { name: 'Comment' })).toBeTruthy();

    await act(async () => { view.peerEdit(FIVE.replace(P[3]!, 'Legal reviews the vendor contract on Wednesday morning.')); });
    await layoutPass();

    expect(document.getSelection()!.anchorNode).toBe(text);
    expect(text.isConnected).toBe(true);
    expect(document.getSelection()!.toString()).toBe('the revised travel numbers');
    const button = screen.getByRole('button', { name: 'Comment' });
    expect(view.onStartThread).not.toHaveBeenCalled();

    await act(async () => { button.click(); });

    expect(view.onStartThread).toHaveBeenCalledTimes(1);
    expect(view.onStartPageThread).not.toHaveBeenCalled();
    const draft = view.onStartThread.mock.calls[0]![0];
    expect(draft.quote).toBe('the revised travel numbers');
    const range = resolveAnchor(view.ytext, draft.anchor)!;
    expect(view.ytext.toString().slice(range.from, range.to)).toBe('the revised travel numbers');
    expect(screen.queryByRole('button', { name: 'Comment' })).toBeNull();
  });

  it('36: when a block above the selection grows taller, the Comment button moves with the selection', async () => {
    const view = setup(FIVE);
    const selected = paragraphs()[3]!;
    const text = selected.firstChild as Text;
    await act(async () => { select(text, 6, 13); });
    expect(document.getSelection()!.toString()).toBe('reviews');
    const buttonTop = () => screen.getByRole('button', { name: 'Comment' }).style.top;
    const topBefore = topOfParagraph(selected);
    expect(buttonTop()).toBe(`${topBefore}px`);

    const longer = `${P[0]} It also needs the vendor quotes, the hotel invoices and the signed approvals from every team lead.`;
    await act(async () => { view.peerEdit(FIVE.replace(P[0]!, longer)); });
    await layoutPass();

    expect(paragraphs()[3]).toBe(selected);
    expect(document.getSelection()!.toString()).toBe('reviews');
    const topAfter = topOfParagraph(selected);
    expect(topAfter).toBeGreaterThan(topBefore);
    await waitFor(() => expect(buttonTop()).toBe(`${topAfter}px`));
  });
});
