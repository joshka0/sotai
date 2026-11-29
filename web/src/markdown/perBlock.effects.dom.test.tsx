// @vitest-environment jsdom
/**
 * Cases 20 to 27 of FAILURE-LIST-reading-per-block.md: what math, collapse, table fit, embeds, glossary tooltips and late mention or link loads draw into a block survives an edit elsewhere.
 *
 * The design (DESIGN-reading-per-block.md, ADR 0024) states its limits: the edited block is replaced, a counter shift or
 * a mermaid fence may replace or remount later blocks. Cases about those limits check the shown HTML, not node identity.
 * Every test mounts the real <Markdown> and stubs only `fetch`; set-up is in perBlock.support.tsx.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, waitFor } from '@testing-library/react';
import type { EmbedPayload, PageLinkRef } from '@shared/contracts';
import { stubApi, mount, paragraphs, settle, expectSameAsFresh, stubWideTables, doc, installPerBlockHooks, type Route } from './perBlock.support';

installPerBlockHooks();

describe('effect-made DOM survives an edit elsewhere', () => {
  it('20: math in paragraph 1 keeps its KaTeX node and is not drawn twice after an edit of paragraph 3', async () => {
    stubApi();
    const md = doc('Energy is $E=mc^2$ in the first line.', 'Second block of text.', 'Third block of text.');
    const view = mount({ markdown: md });
    await settle(view.container);
    const host = view.container.querySelector<HTMLElement>('[data-math]')!;
    const katex = host.querySelector('.katex')!;
    expect(katex).not.toBeNull();

    view.edit(md.replace('Third block of text.', 'Third block, edited.'));
    await settle(view.container);

    expect(view.container.querySelector('[data-math]')).toBe(host);
    expect(host.querySelector('.katex')).toBe(katex);
    expect(host.querySelectorAll('.katex')).toHaveLength(1);
    expect(view.container.querySelectorAll('.katex')).toHaveLength(1);
    expect(host.querySelector('.katex .katex')).toBeNull();
    expect(host.hasAttribute('data-math-done')).toBe(true);
    expect(paragraphs(view.container)[2]!.textContent).toBe('Third block, edited.');
  });

  it('21: math in the edited block renders the new formula', async () => {
    stubApi();
    const before = doc('Energy is $E=mc^2$ in the first line.', 'The area is $a^2$.', 'No formula in this one.');
    const after = doc('Energy is $E=mc^2$ in the first line.', 'The area is $b^2+c^2$.', 'Now a formula: $y+z$.');
    const view = mount({ markdown: before });
    await settle(view.container);
    const first = view.container.querySelector('[data-math]')!;

    view.edit(after);
    await settle(view.container);

    const tex = [...view.container.querySelectorAll('annotation[encoding="application/x-tex"]')].map((a) => a.textContent);
    expect(tex).toEqual(['E=mc^2', 'b^2+c^2', 'y+z']);
    expect(view.container.querySelectorAll('.katex')).toHaveLength(3);
    expect(view.container.querySelector('[data-math]')).toBe(first);
    expect(view.container.textContent).not.toContain('a^2');
  });

  describe('22: a collapsed section stays collapsed', () => {
    const md = '## Budget\n\nTravel is capped.\n\n## Hiring\n\nTwo roles are open.';
    const section = (root: HTMLElement, slug: string) => root.querySelector<HTMLElement>(`.sotai-collapsible[data-collapse-slug="${slug}"]`)!;

    it('after an edit inside another section', () => {
      localStorage.setItem('sotai:collapsed:P22', JSON.stringify(['budget']));
      stubApi();
      const view = mount({ markdown: md, pageId: 'P22' });
      const budget = section(view.container, 'budget');
      expect(budget.classList.contains('sotai-collapsible--collapsed')).toBe(true);

      view.edit(md.replace('Two roles are open.', 'Three roles are open.'));

      expect(section(view.container, 'budget')).toBe(budget);
      expect(budget.classList.contains('sotai-collapsible--collapsed')).toBe(true);
      expect(section(view.container, 'hiring').classList.contains('sotai-collapsible--collapsed')).toBe(false);
      expect(section(view.container, 'hiring').textContent).toContain('Three roles');
    });

    it('after an edit inside its own body', () => {
      localStorage.setItem('sotai:collapsed:P22', JSON.stringify(['budget']));
      stubApi();
      const view = mount({ markdown: md, pageId: 'P22' });

      view.edit(md.replace('Travel is capped.', 'Travel is capped at 5000 euro.'));

      const budget = section(view.container, 'budget');
      expect(budget.classList.contains('sotai-collapsible--collapsed')).toBe(true);
      expect(budget.textContent).toContain('5000 euro');
      expect(section(view.container, 'hiring').classList.contains('sotai-collapsible--collapsed')).toBe(false);
    });
  });

  describe('23: table fit/scroll state', () => {
    let restore = () => {};

    beforeEach(() => { restore = stubWideTables(); });
    afterEach(() => { restore(); });

    const TABLE = '| Region | Q1 | Q2 |\n| --- | --- | --- |\n| North | 10 | 12 |';
    const md = doc('Intro line.', TABLE, 'Closing line.');
    const wrapOf = (root: HTMLElement) => root.querySelector<HTMLElement>('.sotai-table-wrap')!;
    const isFit = (wrap: HTMLElement) => wrap.classList.contains('sotai-table-wrap--fit');

    it('a table the reader switched to scroll keeps that state after an edit elsewhere', () => {
      stubApi();
      const view = mount({ markdown: md, pageId: 'P23' });
      const button = view.container.querySelector<HTMLButtonElement>('[data-table-toggle]')!;
      const wrap = wrapOf(view.container);
      expect(isFit(wrap)).toBe(true);
      fireEvent.click(button);
      expect(isFit(wrap)).toBe(false);
      const scrollLabel = button.getAttribute('aria-label');

      view.edit(md.replace('Closing line.', 'A new closing line.'));

      expect(wrapOf(view.container)).toBe(wrap);
      expect(view.container.querySelector('[data-table-toggle]')).toBe(button);
      expect(isFit(wrap)).toBe(false);
      expect(button.getAttribute('aria-label')).toBe(scrollLabel);
    });

    it('a table in the edited block gets its fit state again', async () => {
      stubApi();
      const view = mount({ markdown: md, pageId: 'P23' });
      const first = wrapOf(view.container);
      expect(isFit(first)).toBe(true);
      const fitLabel = first.querySelector('[data-table-toggle]')!.getAttribute('aria-label');

      view.edit(md.replace('| North | 10 | 12 |', '| North | 10 | 15 |'));

      const wrap = wrapOf(view.container);
      expect(wrap.textContent).toContain('15');
      expect(wrap.textContent).not.toContain('12');
      expect(wrap.classList.contains('sotai-table-wrap--wide')).toBe(true);
      expect(isFit(wrap)).toBe(true);
      expect(wrap.querySelector('[data-table-toggle]')!.getAttribute('aria-label')).toBe(fitLabel);
      await expectSameAsFresh(view.container, { markdown: md.replace('| North | 10 | 12 |', '| North | 10 | 15 |'), pageId: 'P23' });
    });

    it('an edited table the reader had switched to scroll stays in scroll', () => {
      stubApi();
      const view = mount({ markdown: md, pageId: 'P23' });
      fireEvent.click(view.container.querySelector('[data-table-toggle]')!);
      expect(isFit(wrapOf(view.container))).toBe(false);

      view.edit(md.replace('| North | 10 | 12 |', '| North | 10 | 15 |'));

      const wrap = wrapOf(view.container);
      expect(wrap.textContent).toContain('15');
      expect(isFit(wrap)).toBe(false);
    });
  });

  it('24: inserting a table above an existing table gives each table the state of its new index', async () => {
    const restore = stubWideTables();

    try {
      stubApi();
      const old = '| A | B |\n| --- | --- |\n| 1 | 2 |';
      const inserted = '| X | Y |\n| --- | --- |\n| 9 | 8 |';
      const before = doc('Intro line.', old);
      const after = doc('Intro line.', inserted, old);
      const view = mount({ markdown: before, pageId: 'P24' });
      fireEvent.click(view.container.querySelector('[data-table-toggle]')!); // table 0 -> scroll
      expect(JSON.parse(localStorage.getItem('sotai:tableScroll:P24')!)).toEqual([0]);

      view.edit(after);

      const wraps = [...view.container.querySelectorAll<HTMLElement>('.sotai-table-wrap')];
      expect(wraps).toHaveLength(2);
      expect(wraps.map((wrap) => wrap.querySelector('th')!.textContent)).toEqual(['X', 'A']);
      expect(wraps.map((wrap) => wrap.querySelector('[data-table-toggle]')!.getAttribute('data-table-toggle'))).toEqual(['0', '1']);
      // The override belongs to index 0 (now the inserted table); the old table, now index 1, is fit again.
      expect(wraps.map((wrap) => wrap.classList.contains('sotai-table-wrap--fit'))).toEqual([false, true]);
      const labels = wraps.map((wrap) => wrap.querySelector('[data-table-toggle]')!.getAttribute('aria-label'));
      expect(labels[0]).not.toBe(labels[1]);
      await expectSameAsFresh(view.container, { markdown: after, pageId: 'P24' });
    } finally {
      restore();
    }
  });

  describe('25: embedded notes', () => {
    const links: PageLinkRef[] = ['Roadmap:P9', 'Budget:P8'].map((entry) => {
      const [linkPath, targetPageId] = entry.split(':') as [string, string];

      return {
        linkPath, syntax: 'embed', kind: 'page', targetPageId, targetPath: `${linkPath}.md`,
        fragment: null, fragmentKind: null, fragmentResolved: null, displayText: null, line: 1, context: '',
      } as PageLinkRef;
    });

    const note = (id: string, title: string, markdown: string): EmbedPayload => ({ id, space: 'eng', path: `${title}.md`, title, markdown });

    const routes = (): Record<string, Route> => ({
      '/api/pages/HOST/meta': () => ({ links }),
      '/api/pages/P9/embed': () => note('P9', 'Roadmap', 'The roadmap note body.'),
      '/api/pages/P8/embed': () => note('P8', 'Budget', 'The budget note body.'),
    });

    const embedCalls = (api: ReturnType<typeof stubApi>) => api.fetchMock.mock.calls.filter(([url]) => String(url).includes('/embed')).length;
    const host = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-sotai-embed]')!;

    const shown = async (root: HTMLElement, body: string) => {
      await waitFor(() => expect(host(root)?.textContent).toContain(body));
    };

    it('an embed in an untouched block keeps its mounted content, with no refetch, after an edit elsewhere', async () => {
      const api = stubApi(routes());
      const md = doc('Embedding below.', '![[Roadmap]]', 'First closing line.', 'Second closing line.');
      const view = mount({ markdown: md, pageId: 'HOST' });
      await shown(view.container, 'The roadmap note body.');
      const embedHost = host(view.container);
      const body = embedHost.querySelector('p')!;
      const title = embedHost.querySelector('.sotai-embed__title')!;
      const calls = embedCalls(api);
      expect(calls).toBeGreaterThan(0);

      view.edit(md.replace('Second closing line.', 'Second closing line, edited.'));
      await act(async () => {});
      await act(async () => {});

      expect(host(view.container)).toBe(embedHost);
      expect(embedHost.querySelector('p')).toBe(body);
      expect(embedHost.querySelector('.sotai-embed__title')).toBe(title);
      expect(embedHost.querySelectorAll('.sotai-embed__title')).toHaveLength(1);
      expect(embedHost.textContent).toContain('The roadmap note body.');
      expect(embedCalls(api)).toBe(calls);
      expect(view.container.textContent).toContain('Second closing line, edited.');
    });

    it('an embed in the edited block shows the right note', async () => {
      stubApi(routes());
      const view = mount({ markdown: doc('![[Roadmap]]', 'Closing line.'), pageId: 'HOST' });
      await shown(view.container, 'The roadmap note body.');

      view.edit(doc('![[Budget]]', 'Closing line.'));

      await shown(view.container, 'The budget note body.');
      const hosts = view.container.querySelectorAll('[data-sotai-embed]');
      expect(hosts).toHaveLength(1);
      expect(host(view.container).textContent).not.toContain('roadmap note body');
      expect(host(view.container).querySelectorAll('.sotai-embed__title')).toHaveLength(1);
    });
  });

  it('26: glossary tooltips open on hover after edits, one tooltip per hover', async () => {
    stubApi();

    const md = doc(
      'The Octopus team reviews the vendor plan.',
      'A second block about the Octopus rollout.',
      'Closing line.',
      '*[Octopus]: An eight-armed sea animal',
    );

    const view = mount({ markdown: md });
    view.edit(md.replace('Closing line.', 'Closing line, edited once.'));
    view.edit(md.replace('A second block about the Octopus rollout.', 'A second block about the Octopus launch.').replace('Closing line.', 'Closing line, edited once.'));
    await act(async () => {});

    const terms = [...view.container.querySelectorAll<HTMLElement>('.sotai-glossary-term')];
    expect(terms).toHaveLength(2);

    for (const term of terms) {
      fireEvent.pointerOver(term);
      await waitFor(() => expect(document.body.querySelector('.sotai-glossary-tip')?.textContent).toBe('An eight-armed sea animal'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(document.body.querySelectorAll('.sotai-glossary-tip')).toHaveLength(1);
      fireEvent.pointerOut(term);
      expect(document.body.querySelectorAll('.sotai-glossary-tip')).toHaveLength(0);
    }
  });

  describe('27: a late mention list or link title updates only the blocks it changes', () => {
    it('the mentionable list landing', async () => {
      const api = stubApi();
      const view = mount({ markdown: doc('Plain line one.', 'Ask @ann about the roadmap.', 'Plain line two.') });
      const before = paragraphs(view.container);
      expect(view.container.querySelector('.sotai-mention')).toBeNull();

      await api.landMentions();

      const after = paragraphs(view.container);
      expect(view.container.querySelector('.sotai-mention')?.textContent).toBe('@ann');
      expect(view.container.querySelector('.sotai-mention')?.getAttribute('title')).toBe('Ann Lee');
      expect(after[0]).toBe(before[0]);
      expect(after[2]).toBe(before[2]);
      expect(before[0]!.isConnected && before[2]!.isConnected).toBe(true);
    });

    it('a Sotai link title settling', async () => {
      stubApi({ '/api/pages/abc': () => ({ title: 'Quarterly plan' }) });
      const url = `${window.location.origin}/s/eng/p/abc`;
      const view = mount({ markdown: doc('Plain line one.', `Read ${url} before the meeting.`, 'Plain line two.') });
      const before = paragraphs(view.container);
      expect(view.container.querySelector('a')?.textContent).toContain('/s/eng/p/abc');

      await waitFor(() => expect(view.container.querySelector('a')?.textContent).toContain('Quarterly plan'));

      const after = paragraphs(view.container);
      expect(after[0]).toBe(before[0]);
      expect(after[2]).toBe(before[2]);
      expect(before[0]!.isConnected && before[2]!.isConnected).toBe(true);
    });
  });
});
