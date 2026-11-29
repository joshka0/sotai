// @vitest-environment jsdom
/**
 * Reading keeps its DOM when a re-render leaves a segment's HTML unchanged, and replaces it when the HTML changes.
 *
 * Why: the `rendered` memo in index.tsx reruns for loads that rarely change the HTML (the space's mentionable list,
 * a Sotai link title, the page's wikilink answers, the UI language). react-dom resets `innerHTML` whenever the
 * `{ __html }` prop object is new, so every <p> was replaced, and a reader's text selection in Reading mode was lost
 * (page-comments gate F43-F45). The contract is in FAILURE-LIST-reading-stable-html.md: byte-equal HTML keeps the
 * nodes, any change shows the new HTML. These tests use the real <Markdown> and stub only `fetch`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { MentionableUser } from '@shared/contracts';
import { Markdown } from './index';
import { clearMentionIndex, onMentionsLoaded } from './mentionIndex';
import { clearSotaiLinkIndex, ensureSotaiLinkResolved } from './sotaiLinkIndex';
import { clearPageLinksCache } from './wikilinks';
import { renderMarkdownToHtml } from './pipeline';
import { loadLanguage } from '../i18n/load';
import german from './i18n/de.json';

// A pass-through spy: it counts how often the `rendered` memo ran, so a test whose HTML does not change cannot
// pass because the memo never reran.
vi.mock('./pipeline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./pipeline')>();

  return { ...actual, renderMarkdownToHtml: vi.fn(actual.renderMarkdownToHtml) };
});

const USERS: MentionableUser[] = [{ username: 'ann', name: 'Ann Lee' }];

const MERMAID = '```mermaid\ngraph TD\nA-->B\n```';

type Route = (url: string) => unknown | Promise<unknown>;

/** Answers `fetch` by URL. `gate` holds the mentionable list back until `landMentions` releases it. */
function stubApi(extra: Record<string, Route> = {}) {
  let release: () => void = () => {};

  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const reply = (body: unknown) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url.includes('/mentionable')) {
      await gate;

      return reply({ users: USERS });
    }

    for (const [needle, route] of Object.entries(extra)) if (url.includes(needle)) return reply(await route(url));

    return reply({ users: [], links: [], backlinks: [], items: [] });
  });

  vi.stubGlobal('fetch', fetchMock);

  return {
    fetchMock,
    /** Lets the mentionable list arrive and the component re-render for it. */
    async landMentions() {
      const landed = new Promise<void>((resolve) => {
        const off = onMentionsLoaded(() => {
          off();
          resolve();
        });
      });

      await act(async () => {
        release();
        await landed;
      });
    },
  };
}

type Props = { markdown: string; space?: string; pageId?: string };

function tree({ markdown, space = 'eng', pageId }: Props, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Markdown markdown={markdown} space={space} pagePath="a.md" pageId={pageId} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function mount(props: Props) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(tree(props, client));

  return { ...view, update: (next: Props) => view.rerender(tree(next, client)) };
}

const paragraphs = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.sotai-md-segment p')];

const memoRuns = () => vi.mocked(renderMarkdownToHtml).mock.calls.length;

/** Records every element removed under `root` until `stop()`. */
function watchRemovals(root: HTMLElement) {
  const removed: Element[] = [];

  const collect = (records: MutationRecord[]) => {
    for (const r of records) for (const n of r.removedNodes) if (n instanceof Element) removed.push(n);
  };

  const observer = new MutationObserver(collect);
  observer.observe(root, { childList: true, subtree: true });

  return {
    stop: () => {
      collect(observer.takeRecords());
      observer.disconnect();

      return removed;
    },
  };
}

/** The wide-table measurement jsdom cannot make (it reports 0 widths), copied from index.dom.test.tsx. */
function stubWideTables() {
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 300 });

  return () => {
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  };
}

beforeEach(async () => {
  await i18next.changeLanguage('en');
  vi.mocked(renderMarkdownToHtml).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearMentionIndex();
  clearSotaiLinkIndex();
  clearPageLinksCache();
  localStorage.clear();
  document.getSelection()?.removeAllRanges();
  document.body.querySelectorAll('.sotai-glossary-tip').forEach((tip) => tip.remove());
});

describe('<Markdown> keeps its DOM while the HTML is unchanged', () => {
  const TEXT = 'Finance needs the revised travel numbers before Friday.\n\nBudget sign-off is due on Friday.';

  it('1: the mentionable list landing, with no @handle in the text, replaces no paragraph', async () => {
    const api = stubApi();
    const { container } = mount({ markdown: TEXT });
    const before = paragraphs(container);
    expect(before).toHaveLength(2);
    const runs = memoRuns();
    const removals = watchRemovals(container);

    await api.landMentions();

    expect(memoRuns()).toBeGreaterThan(runs); // the memo did rerun
    expect(removals.stop().filter((el) => el.tagName === 'P')).toEqual([]);
    expect(before.every((p) => p.isConnected)).toBe(true);
    expect(paragraphs(container)).toEqual(before);
  });

  it('2: a text selection inside the first paragraph survives the mentionable list landing', async () => {
    const api = stubApi();
    const { container } = mount({ markdown: TEXT });
    const text = paragraphs(container)[0]!.firstChild as Text;
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(text, 14, text, 40);
    const phrase = selection.toString();
    expect(phrase).toBe('the revised travel numbers');

    await api.landMentions();

    expect(selection.anchorNode).toBe(text);
    expect(selection.anchorNode!.isConnected).toBe(true);
    expect([selection.anchorOffset, selection.focusOffset]).toEqual([14, 40]);
    expect(selection.toString()).toBe(phrase);
  });

  it('3: a Sotai link title settling for a link that is not in the text replaces no paragraph', async () => {
    stubApi({ '/api/pages/other': () => ({ title: 'Some other page' }) });
    const { container } = mount({ markdown: TEXT });
    const before = paragraphs(container);
    const runs = memoRuns();

    // Another <Markdown> on the screen resolved a link: every instance is told when any link settles.
    ensureSotaiLinkResolved({ space: 'eng', kind: 'page', id: 'other' });
    await waitFor(() => expect(memoRuns()).toBeGreaterThan(runs)); // the memo did rerun

    expect(before.every((p) => p.isConnected)).toBe(true);
    expect(paragraphs(container)).toEqual(before);
  });

  it('4: a parent re-render with byte-equal markdown and the same props keeps the paragraphs', () => {
    stubApi();
    const { container, update } = mount({ markdown: TEXT });
    const before = paragraphs(container);

    update({ markdown: `${TEXT.slice(0, 20)}${TEXT.slice(20)}` });

    expect(before.every((p) => p.isConnected)).toBe(true);
    expect(paragraphs(container)).toEqual(before);
  });

  it('5: a collapsed section stays collapsed and keeps its element after the list lands', async () => {
    localStorage.setItem('sotai:collapsed:P1', JSON.stringify(['budget']));
    const api = stubApi();
    const { container } = mount({ markdown: '## Budget\n\nTravel is capped.\n\n## Hiring\n\nTwo roles open.', pageId: 'P1' });
    const sections = () => [...container.querySelectorAll<HTMLElement>('.sotai-collapsible')];
    const before = sections();
    const budget = before.find((s) => s.dataset.collapseSlug === 'budget')!;
    expect(budget.classList.contains('sotai-collapsible--collapsed')).toBe(true);
    const runs = memoRuns();

    await api.landMentions();

    expect(memoRuns()).toBeGreaterThan(runs);
    expect(sections()).toEqual(before);
    expect(before.every((s) => s.isConnected)).toBe(true);
    expect(budget.classList.contains('sotai-collapsible--collapsed')).toBe(true);
    expect(before.find((s) => s.dataset.collapseSlug === 'hiring')!.classList.contains('sotai-collapsible--collapsed')).toBe(false);
  });

  it('5: a table the reader switched to scroll keeps its toggle button and its scroll state after the list lands', async () => {
    const restore = stubWideTables();

    try {
      const api = stubApi();
      const { container } = mount({ markdown: '| A | B |\n| --- | --- |\n| 1 | 2 |', pageId: 'P2' });
      const button = container.querySelector<HTMLButtonElement>('[data-table-toggle]')!;
      const wrap = button.closest('.sotai-table-wrap')!;
      expect(wrap.classList.contains('sotai-table-wrap--fit')).toBe(true);
      fireEvent.click(button);
      expect(wrap.classList.contains('sotai-table-wrap--fit')).toBe(false);

      await api.landMentions();

      expect(button.isConnected).toBe(true);
      expect(container.querySelector('[data-table-toggle]')).toBe(button);
      expect(wrap.isConnected).toBe(true);
      expect(wrap.classList.contains('sotai-table-wrap--fit')).toBe(false);
    } finally {
      restore();
    }
  });

  it('6: with a mermaid fence between two text segments, both text segments keep their nodes', async () => {
    const api = stubApi();
    const { container } = mount({ markdown: `First part of the page.\n\n${MERMAID}\n\nLast part of the page.` });
    const segments = [...container.querySelectorAll<HTMLElement>('.sotai-md-segment')];
    expect(segments).toHaveLength(2);
    const before = paragraphs(container);
    expect(before).toHaveLength(2);
    const removals = watchRemovals(container);

    await api.landMentions();

    expect(removals.stop().filter((el) => el.tagName === 'P')).toEqual([]);
    expect([...container.querySelectorAll('.sotai-md-segment')]).toEqual(segments);
    expect(paragraphs(container)).toEqual(before);
    expect(before.every((p) => p.isConnected)).toBe(true);
  });
});

describe('<Markdown> shows the new HTML when it changes', () => {
  it('7: a changed paragraph shows its new text and not the old', () => {
    stubApi();
    const { container, update } = mount({ markdown: 'The launch is on Monday.\n\nBudget is approved.' });
    update({ markdown: 'The launch moved to Thursday.\n\nBudget is approved.' });

    const text = container.querySelector('.sotai-markdown')!.textContent!;
    expect(text).toContain('The launch moved to Thursday.');
    expect(text).not.toContain('Monday');
  });

  it('8: @ann becomes a resolved mention once the list lands', async () => {
    const api = stubApi();
    const { container } = mount({ markdown: 'Ask @ann about the roadmap.' });
    expect(container.querySelector('.sotai-mention')).toBeNull();

    await api.landMentions();

    const pill = container.querySelector('.sotai-mention');
    expect(pill?.textContent).toBe('@ann');
    expect(pill?.getAttribute('title')).toBe('Ann Lee');
  });

  it('9: a Sotai link shows its page title once the title settles', async () => {
    stubApi({ '/api/pages/abc': () => ({ title: 'Quarterly plan' }) });
    const url = `${window.location.origin}/s/eng/p/abc`;
    const { container } = mount({ markdown: `Read ${url} before the meeting.` });
    expect(container.querySelector('a')?.textContent).toContain('/s/eng/p/abc');

    await waitFor(() => expect(container.querySelector('a')?.textContent).toContain('Quarterly plan'));
    expect(container.querySelector('a')?.textContent).not.toContain('/s/eng/p/abc');
  });

  it('10: an alert label is shown in the new language after the language changes', async () => {
    stubApi();
    const { container } = mount({ markdown: '> [!NOTE]\n> Remember the deadline.' });
    const label = () => container.querySelector('[data-alert]')?.getAttribute('data-alert-label');
    expect(label()).toBe('Note');

    await act(async () => {
      await loadLanguage('de');
      await i18next.changeLanguage('de');
    });

    expect(german.alerts.note).not.toBe('Note');
    await waitFor(() => expect(label()).toBe(german.alerts.note));
  });

  it('11: when the segment count changes, every segment shows its own current HTML', () => {
    stubApi();
    const { container, update } = mount({ markdown: `Alpha text.\n\n${MERMAID}\n\nBeta text.` });
    const texts = () => [...container.querySelectorAll('.sotai-md-segment')].map((s) => s.textContent?.trim());
    expect(texts()).toEqual(['Alpha text.', 'Beta text.']);

    // A fence is added in front: the text segments move one index to the right.
    update({ markdown: `${MERMAID}\n\nAlpha text.\n\n${MERMAID}\n\nBeta text.` });
    expect(texts()).toEqual(['Alpha text.', 'Beta text.']);
    expect(container.querySelectorAll('.sotai-mermaid-segment')).toHaveLength(2);

    // Same indexes, swapped contents: no segment keeps the HTML that was at its index before.
    update({ markdown: `${MERMAID}\n\nBeta text.\n\n${MERMAID}\n\nAlpha text.` });
    expect(texts()).toEqual(['Beta text.', 'Alpha text.']);
  });

  it('12: a segment that turns into a mermaid fence and back shows the right HTML again', () => {
    stubApi();
    const { container, update } = mount({ markdown: 'Hello from the first draft.' });
    expect(container.querySelector('.sotai-md-segment')?.textContent).toBe('Hello from the first draft.');

    update({ markdown: MERMAID });
    expect(container.querySelector('.sotai-md-segment')).toBeNull();
    expect(container.querySelectorAll('.sotai-mermaid-segment')).toHaveLength(1);

    update({ markdown: 'Hello again, after the diagram.' });
    expect(container.querySelector('.sotai-md-segment')?.textContent?.trim()).toBe('Hello again, after the diagram.');
    expect(container.querySelector('.sotai-mermaid-segment')).toBeNull();
  });
});

describe('<Markdown> effects that run again on an unchanged DOM stay idempotent', () => {
  it('13: glossary hover cards show one tip, headings keep one id, math is drawn once, wikilinks resolve', async () => {
    const md = ['## Plan', 'The Octopus team reviews $E=mc^2$ and see [[Roadmap]].', '', '*[Octopus]: An eight-armed sea animal'].join('\n');

    const api = stubApi({
      '/api/pages/P1/meta': () => ({
        links: [
          {
            linkPath: 'Roadmap',
            targetPath: 'Roadmap.md',
            targetPageId: 'P9',
            syntax: 'wikilink',
            kind: 'page',
            fragment: null,
            fragmentKind: null,
            fragmentResolved: null,
            displayText: null,
            line: 2,
            context: '',
          },
        ],
      }),
    });

    const { container } = mount({ markdown: md, pageId: 'P1' });
    const root = container.querySelector<HTMLElement>('.sotai-markdown')!;

    await waitFor(() => expect(root.querySelectorAll('[data-math-done]')).toHaveLength(1));
    await waitFor(() => expect(root.querySelector('a[data-wikilink-state="page"]')?.textContent).toBe('Roadmap'));
    await api.landMentions();
    await act(async () => {});

    // Math: still one formula, not drawn into itself again.
    expect(root.querySelectorAll('[data-math]')).toHaveLength(1);
    expect(root.querySelectorAll('.katex')).toHaveLength(1);
    // Heading anchors.
    expect(root.querySelectorAll('h2')).toHaveLength(1);
    expect([...root.querySelectorAll('h2[id]')].map((h) => h.id.replace(/^user-content-/, ''))).toEqual(['plan']);
    // Wikilink decoration.
    expect(root.querySelectorAll('a[data-wikilink-state="page"]')).toHaveLength(1);
    // Glossary: one hover card, with the description, not one per attach.
    const term = root.querySelector<HTMLElement>('.sotai-glossary-term')!;
    fireEvent.pointerOver(term);
    await waitFor(() => expect(document.body.querySelector('.sotai-glossary-tip')?.textContent).toBe('An eight-armed sea animal'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.body.querySelectorAll('.sotai-glossary-tip')).toHaveLength(1);
  });
});

describe('<Markdown> instances do not share rendered HTML', () => {
  it('14: changing one instance leaves the other showing its own text and keeps its nodes', async () => {
    const api = stubApi();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const pair = (a: string, b: string) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <div data-testid="page">
            <Markdown markdown={a} space="eng" pagePath="a.md" />
          </div>
          <div data-testid="note">
            <Markdown markdown={b} space="eng" pagePath="b.md" />
          </div>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const { getByTestId, rerender } = render(pair('Page text with @ann.', 'Note text with @ann.'));
    await api.landMentions();
    const noteParagraph = paragraphs(getByTestId('note'))[0]!;
    expect(getByTestId('note').textContent).toContain('Note text with @ann.');

    rerender(pair('Page text, edited.', 'Note text with @ann.'));

    expect(getByTestId('page').textContent).toContain('Page text, edited.');
    expect(getByTestId('page').textContent).not.toContain('Note text');
    expect(getByTestId('note').textContent).toContain('Note text with @ann.');
    expect(getByTestId('note').textContent).not.toContain('Page text');
    expect(noteParagraph.isConnected).toBe(true);
    expect(paragraphs(getByTestId('note'))[0]).toBe(noteParagraph);
  });

  it('15: mounting again after an unmount shows the current HTML', async () => {
    const api = stubApi();
    const first = mount({ markdown: 'Page one, the old text.' });
    await api.landMentions();
    first.unmount();

    const second = mount({ markdown: 'Page two, the current text with @ann.' });

    const text = second.container.querySelector('.sotai-markdown')!.textContent!;
    expect(text).toContain('Page two, the current text');
    expect(text).not.toContain('old text');
    expect(second.container.querySelector('.sotai-mention')?.textContent).toBe('@ann'); // the cached list applies at once
  });
});
