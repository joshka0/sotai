// @vitest-environment jsdom
/**
 * Cases 14 to 19 of FAILURE-LIST-reading-per-block.md: after a peer edit the page shows exactly the new HTML.
 *
 * The design (DESIGN-reading-per-block.md, ADR 0024) states its limits: the edited block is replaced, a counter shift or
 * a mermaid fence may replace or remount later blocks. Cases about those limits check the shown HTML, not node identity.
 * Every test mounts the real <Markdown> and stubs only `fetch`; set-up is in perBlock.support.tsx.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { stubApi, mount, segments, paragraphs, texts, expectSameAsFresh, P, doc, SCENARIOS, installPerBlockHooks } from './perBlock.support';

installPerBlockHooks();

describe('the page shows exactly the new HTML', () => {
  it.each(Object.entries(SCENARIOS))('14: after "%s" the segments equal a fresh render of the new markdown', async (_name, [beforeMd, afterMd]) => {
    stubApi();
    const props = { pageId: 'P14' };
    const view = mount({ markdown: beforeMd, ...props });
    view.edit(afterMd);
    await expectSameAsFresh(view.container, { markdown: afterMd, ...props });
  });

  describe('15: a change only in an attribute updates the DOM', () => {
    it('a link target', async () => {
      stubApi();
      const before = doc('Read [the budget sheet](https://sheets.example.com/budget) today.', 'An untouched line.');
      const after = before.replace('/budget)', '/budget-v2)');
      const view = mount({ markdown: before });
      const untouched = paragraphs(view.container)[1];

      view.edit(after);

      const link = view.container.querySelector('a')!;
      expect(link.getAttribute('href')).toBe('https://sheets.example.com/budget-v2');
      expect(link.textContent).toBe('the budget sheet');
      expect(paragraphs(view.container)[1]).toBe(untouched);
      await expectSameAsFresh(view.container, { markdown: after });
    });

    it('a heading level, from ## to ###', async () => {
      stubApi();
      const before = '## Plan\n\nThe plan has three steps.';
      const after = '### Plan\n\nThe plan has three steps.';
      const view = mount({ markdown: before });
      expect(view.container.querySelector('h2')?.textContent).toContain('Plan');

      view.edit(after);

      expect(view.container.querySelector('h2')).toBeNull();
      expect(view.container.querySelector('h3')?.textContent).toContain('Plan');
      expect(view.container.querySelector('h3')?.id).toBe('user-content-plan');
      await expectSameAsFresh(view.container, { markdown: after });
    });

    it('a task list check, [ ] to [x] and back', async () => {
      stubApi();
      const open = '- [ ] Ship the release\n- [x] Write the notes';
      const done = '- [x] Ship the release\n- [x] Write the notes';
      const view = mount({ markdown: open });
      const boxes = () => [...view.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
      expect(boxes().map((box) => box.checked)).toEqual([false, true]);

      view.edit(done);
      expect(boxes().map((box) => box.checked)).toEqual([true, true]);
      expect(boxes().map((box) => box.hasAttribute('checked'))).toEqual([true, true]);
      await expectSameAsFresh(view.container, { markdown: done });

      view.edit(open);
      expect(boxes().map((box) => box.checked)).toEqual([false, true]);
      expect(boxes().map((box) => box.hasAttribute('checked'))).toEqual([false, true]);
      await expectSameAsFresh(view.container, { markdown: open });
    });
  });

  it('16: a change of inline markup only (word to **word**) updates the block', async () => {
    stubApi();
    const before = doc('A single word here.', 'An untouched line.');
    const after = doc('A single **word** here.', 'An untouched line.');
    const view = mount({ markdown: before });
    const untouched = paragraphs(view.container)[1];
    expect(view.container.querySelector('strong')).toBeNull();

    view.edit(after);

    expect(view.container.querySelector('strong')?.textContent).toBe('word');
    expect(paragraphs(view.container)[0]!.textContent).toBe('A single word here.');
    expect(paragraphs(view.container)[1]).toBe(untouched);
    await expectSameAsFresh(view.container, { markdown: after });
  });

  describe('17: a heading text change updates its id and what points at it', () => {
    const before = '## Budget plan\n\nTravel is capped.\n\n## Hiring\n\nTwo roles are open.';
    const after = before.replace('## Budget plan', '## Budget outlook');

    it('the id, the section slug and the collapse toggle follow the new text', async () => {
      stubApi();
      const view = mount({ markdown: before, pageId: 'P17' });
      expect(view.container.querySelector('h2')?.id).toBe('user-content-budget-plan');

      view.edit(after);

      const headings = [...view.container.querySelectorAll('h2')];
      expect(headings.map((h) => h.id)).toEqual(['user-content-budget-outlook', 'user-content-hiring']);
      expect(view.container.querySelector('#user-content-budget-plan')).toBeNull();
      const section = view.container.querySelector<HTMLElement>('.sotai-collapsible')!;
      expect(section.dataset.collapseSlug).toBe('budget-outlook');
      const toggle = section.querySelector<HTMLButtonElement>('[data-collapse-toggle]')!;
      expect(toggle.dataset.collapseToggle).toBe('budget-outlook');
      fireEvent.click(toggle);
      expect(section.classList.contains('sotai-collapsible--collapsed')).toBe(true);
      expect(JSON.parse(localStorage.getItem('sotai:collapsed:P17')!)).toEqual(['budget-outlook']);
      await expectSameAsFresh(view.container, { markdown: after, pageId: 'P17' });
    });

    it('a link to #budget-outlook scrolls to the new heading once the text changes', async () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;

      try {
        stubApi();
        const view = mount({ markdown: before, pageId: 'P17', hash: '#budget-outlook' });
        await act(async () => {});
        expect(scrollIntoView).not.toHaveBeenCalled();

        view.edit(after);
        await act(async () => {});

        expect(scrollIntoView).toHaveBeenCalled();
        const target = scrollIntoView.mock.contexts.at(-1) as HTMLElement;
        expect(target.id).toBe('user-content-budget-outlook');
        expect(target.isConnected).toBe(true);
      } finally {
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      }
    });
  });

  describe('18: mount and mount again', () => {
    const PAGE = doc(
      '## Quarterly plan',
      'Intro with a [link](https://example.com/plan) and **bold** text.',
      '- apples\n- pears',
      '| Region | Q1 |\n| --- | --- |\n| North | 10 |',
      '```ts\nconst total = 3;\n```',
      'Closing line.',
    );

    it('the first render shows the full HTML', () => {
      stubApi();
      const view = mount({ markdown: PAGE });
      const root = view.container.querySelector('.sotai-markdown')!;
      expect(root.querySelector('h2')?.textContent).toContain('Quarterly plan');
      expect(root.querySelector('a[href="https://example.com/plan"]')?.textContent).toBe('link');
      expect(root.querySelector('strong')?.textContent).toBe('bold');
      expect(texts([...root.querySelectorAll('li')])).toEqual(['apples', 'pears']);
      expect(texts([...root.querySelectorAll('td')])).toEqual(['North', '10']);
      expect(root.querySelector('pre code')?.textContent).toContain('const total = 3;');
      expect(texts(paragraphs(root)).at(-1)).toBe('Closing line.');
    });

    it('mounting again after an unmount shows the current HTML, not the old', () => {
      stubApi();
      const first = mount({ markdown: PAGE });
      first.edit(PAGE.replace('Closing line.', 'Edited closing line.'));
      first.unmount();

      const second = mount({ markdown: PAGE.replace('Closing line.', 'Edited closing line.').replace('apples', 'apricots') });

      const root = second.container.querySelector('.sotai-markdown')!;
      expect(texts([...root.querySelectorAll('li')])).toEqual(['apricots', 'pears']);
      expect(texts(paragraphs(root)).at(-1)).toBe('Edited closing line.');
      expect(root.textContent).not.toContain('apples');
      expect(root.textContent).not.toContain('Closing line.');
      expect(segments(root)).toHaveLength(1);
    });
  });

  describe('19: empty markdown', () => {
    it('empty, then text: the text shows', () => {
      stubApi();
      const view = mount({ markdown: '' });
      expect(view.container.querySelector('.sotai-markdown')!.textContent).toBe('');

      view.edit('The first sentence arrived.');

      expect(texts(paragraphs(view.container))).toEqual(['The first sentence arrived.']);
    });

    it('text, then empty: no stale block stays', () => {
      stubApi();
      const view = mount({ markdown: doc('## Plan', P[0]!, '- one\n- two') });
      expect(view.container.querySelectorAll('.sotai-md-segment p, li, h2').length).toBeGreaterThan(3);

      view.edit('');

      const root = view.container.querySelector('.sotai-markdown')!;
      expect(root.querySelectorAll('p, li, h2, ul')).toHaveLength(0);
      expect(root.textContent).toBe('');
    });

    it('text, then empty, then text again shows only the new text', () => {
      stubApi();
      const view = mount({ markdown: P[0]! });
      view.edit('');
      view.edit(P[1]!);
      expect(texts(paragraphs(view.container))).toEqual([P[1]]);
    });
  });
});
