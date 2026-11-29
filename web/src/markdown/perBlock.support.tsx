/**
 * Shared set-up for the Reading per-block tests (FAILURE-LIST-reading-per-block.md, cases 1 to 31): the real
 * <Markdown> with only `fetch` stubbed, `mount(...).edit(markdown)` for a peer's change, node-identity and
 * "equals a fresh render" checks, and the page fixtures of cases 1 to 13. The test files are
 * perBlock.untouchedBlocks / exactHtml / effects / structure .dom.test.tsx.
 */
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { EmbedPayload, MentionableUser, PageLinkRef } from '@shared/contracts';
import { Markdown } from './index';
import { clearMentionIndex, onMentionsLoaded } from './mentionIndex';
import { clearSotaiLinkIndex } from './sotaiLinkIndex';
import { clearPageLinksCache } from './wikilinks';
import { clearEmbedCache } from './EmbedView';

const USERS: MentionableUser[] = [{ username: 'ann', name: 'Ann Lee' }];

export const MERMAID = '```mermaid\ngraph TD\nA-->B\n```';

export type Route = (url: string) => unknown | Promise<unknown>;

/** Answers `fetch` by URL. `gate` holds the mentionable list back until `landMentions` releases it. */
export function stubApi(extra: Record<string, Route> = {}) {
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

export type Props = { markdown: string; pageId?: string; hash?: string };

function tree({ markdown, pageId, hash = '' }: Props, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/s/eng/p/${pageId ?? 'none'}${hash}`]}>
        <Markdown markdown={markdown} space="eng" pagePath="a.md" pageId={pageId} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

/** Mounts <Markdown>; `edit` is a peer's change: the same page with new markdown. */
export function mount(props: Props) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(tree(props, client));

  return { ...view, edit: (markdown: string) => view.rerender(tree({ ...props, markdown }, client)) };
}

export const segments = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.sotai-md-segment')];

export const paragraphs = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.sotai-md-segment p')];

export const texts = (els: Element[]) => els.map((el) => el.textContent?.trim());

/** Node identity, not `toEqual`: vitest compares DOM nodes by `isEqualNode`, which an equal copy also passes. */
export function expectSameNodes(actual: readonly Node[], expected: readonly Node[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((node, i) => expect(node).toBe(expected[i]));
}

/** Waits for the async effects (KaTeX) to finish drawing. */
export async function settle(root: HTMLElement) {
  await act(async () => {});
  await waitFor(() => expect(root.querySelectorAll('[data-math]:not([data-math-done])')).toHaveLength(0));
}

/**
 * The segments' HTML without what is allowed to differ between a patched page and a fresh one: the block stamps,
 * attribute order, and what the effects add (KaTeX output, embed contents, collapse and table-fit state).
 */
function normalized(container: HTMLElement): string {
  const root = container.querySelector('.sotai-markdown')!;

  return segments(root)
    .map((segment) => {
      const copy = segment.cloneNode(true) as HTMLElement;

      for (const el of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
        for (const name of el.getAttributeNames()) if (name.startsWith('data-block-')) el.removeAttribute(name);

        if (el.hasAttribute('data-math')) {
          el.textContent = '';
          el.removeAttribute('data-math-done');
        }

        if (el.hasAttribute('data-sotai-embed')) el.textContent = '';

        if (el.hasAttribute('data-table-toggle')) el.removeAttribute('aria-label');
        el.classList.remove('sotai-collapsible--collapsed', 'sotai-table-wrap--fit', 'sotai-table-wrap--wide');

        if (el.hasAttribute('class')) {
          const classes = [...el.classList].sort().join(' ');

          if (classes) el.setAttribute('class', classes);
          else el.removeAttribute('class');
        }

        const attributes = el
          .getAttributeNames()
          .sort()
          .map((name) => [name, el.getAttribute(name)!] as const);

        for (const [name] of attributes) el.removeAttribute(name);

        for (const [name, value] of attributes) el.setAttribute(name, value);
      }

      return copy.innerHTML;
    })
    .join('\n<!--segment-->\n');
}

/** Case 14: the patched page equals what a fresh mount of the same markdown shows. */
export async function expectSameAsFresh(container: HTMLElement, props: Props) {
  await settle(container);
  const fresh = mount(props);
  await settle(fresh.container);
  expect(normalized(container)).toBe(normalized(fresh.container));
  fresh.unmount();
}

export function stubWideTables() {
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 300 });

  return () => {
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Fixtures: a page of five paragraphs, and the other edits of cases 1 to 13.
// ---------------------------------------------------------------------------------------------------------------

export const P = [
  'Finance needs the revised travel numbers before Friday.',
  'Budget sign-off is due on Friday afternoon.',
  'The hiring plan keeps two engineering roles open.',
  'Legal reviews the vendor contract on Tuesday.',
  'The launch is scheduled for the first week of March.',
];

export const doc = (...parts: string[]) => parts.join('\n\n');

export const FIVE = doc(...P);

export const EDITED = {
  5: 'The launch moved to the second week of March.',
  1: 'Finance now needs the revised travel numbers before Thursday.',
  4: 'Legal reviews the vendor contract on Wednesday morning.',
};

export const LIST = '- Pack the tents\n- Book the venue\n- Order the catering';

export const NESTED = '- Plan the trip\n  - Book the flights\n  - Reserve the hotel\n- Prepare the talk';

export const SECTIONS = '## Budget\n\nTravel is capped.\n\nVendors need approval.\n\n## Hiring\n\nTwo roles are open.';

export const CALLOUT = '> [!NOTE]\n> First check the budget.\n>\n> Then call finance.';

export const QUOTE = '> The budget is final.\n>\n> Nobody reopens it.';

export const SAME = doc('Intro line.', 'Same.', 'Same.', 'Outro line.');

/** The scenarios of cases 1 to 13, as before and after markdown. */
export const SCENARIOS: Record<string, [string, string]> = {
  '1: edit paragraph 5 of five': [FIVE, doc(...P.slice(0, 4), EDITED[5])],
  '2: edit paragraph 1 of five': [FIVE, doc(EDITED[1], ...P.slice(1))],
  '3: insert a paragraph between 2 and 3': [FIVE, doc(P[0]!, P[1]!, 'Facilities confirms the room booking.', ...P.slice(2))],
  '4: delete paragraph 3': [FIVE, doc(P[0]!, P[1]!, P[3]!, P[4]!)],
  '5: edit paragraph 4': [FIVE, doc(...P.slice(0, 3), EDITED[4], P[4]!)],
  '7: edit item 3 of a list': [LIST, '- Pack the tents\n- Book the venue\n- Order the vegetarian catering'],
  '8: edit a child item': [NESTED, '- Plan the trip\n  - Book the flights\n  - Reserve the hotel near the station\n- Prepare the talk'],
  '9: edit a paragraph in a section body': [SECTIONS, SECTIONS.replace('Travel is capped.', 'Travel is capped at 5000 euro.')],
  '10: edit one paragraph of a callout': [CALLOUT, CALLOUT.replace('Then call finance.', 'Then call the travel desk.')],
  '10: edit one paragraph of a blockquote': [QUOTE, QUOTE.replace('Nobody reopens it.', 'Nobody reopens it before May.')],
  '11: edit the second of two equal paragraphs': [SAME, doc('Intro line.', 'Same.', 'Same, but changed.', 'Outro line.')],
  '12: delete the first of two equal paragraphs': [SAME, doc('Intro line.', 'Same.', 'Outro line.')],
  '13: swap two paragraphs': [FIVE, doc(P[0]!, P[2]!, P[1]!, P[3]!, P[4]!)],
};

export function installPerBlockHooks() {
  beforeEach(async () => {
    await i18next.changeLanguage('en');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    clearMentionIndex();
    clearSotaiLinkIndex();
    clearPageLinksCache();
    clearEmbedCache();
    localStorage.clear();
    document.getSelection()?.removeAllRanges();
    document.body.querySelectorAll('.sotai-glossary-tip').forEach((tip) => tip.remove());
  });
}
