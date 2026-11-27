// @vitest-environment jsdom
/**
 * Cases 1 to 13 of FAILURE-LIST-reading-per-block.md: after a peer edit, every block whose HTML did not change is the same DOM node.
 *
 * The design (DESIGN-reading-per-block.md, ADR 0024) states its limits: the edited block is replaced, a counter shift or
 * a mermaid fence may replace or remount later blocks. Cases about those limits check the shown HTML, not node identity.
 * Every test mounts the real <Markdown> and stubs only `fetch`; set-up is in perBlock.support.tsx.
 */
import { describe, expect, it } from 'vitest';
import { stubApi, mount, paragraphs, texts, expectSameNodes, stubWideTables, P, doc, FIVE, EDITED, SCENARIOS, installPerBlockHooks } from './perBlock.support';

installPerBlockHooks();

describe('untouched blocks keep their nodes', () => {
  it('1: editing paragraph 5 keeps paragraphs 1 to 4 and shows the new paragraph 5', () => {
    stubApi();
    const view = mount({ markdown: SCENARIOS['1: edit paragraph 5 of five']![0] });
    const before = paragraphs(view.container);
    expect(before).toHaveLength(5);

    view.edit(SCENARIOS['1: edit paragraph 5 of five']![1]);

    const after = paragraphs(view.container);
    expect(after).toHaveLength(5);

    for (let i = 0; i < 4; i++) {
      expect(after[i]).toBe(before[i]);
      expect(before[i]!.isConnected).toBe(true);
    }

    expect(after[4]!.textContent).toBe(EDITED[5]);
    expect(view.container.textContent).not.toContain('first week of March');
  });

  it('2: editing paragraph 1 keeps paragraphs 2 to 5, although they all move down one position', () => {
    stubApi();
    const view = mount({ markdown: FIVE });
    const before = paragraphs(view.container);

    view.edit(SCENARIOS['2: edit paragraph 1 of five']![1]);

    const after = paragraphs(view.container);
    expect(after[0]!.textContent).toBe(EDITED[1]);

    for (let i = 1; i < 5; i++) {
      expect(after[i]).toBe(before[i]);
      expect(before[i]!.isConnected).toBe(true);
    }

    expect(view.container.textContent).not.toContain('before Friday.');
  });

  it('3: inserting a paragraph between 2 and 3 keeps every old paragraph and puts the new one in place', () => {
    stubApi();
    const view = mount({ markdown: FIVE });
    const before = paragraphs(view.container);

    view.edit(SCENARIOS['3: insert a paragraph between 2 and 3']![1]);

    const after = paragraphs(view.container);
    expect(after).toHaveLength(6);
    expect(after[2]!.textContent).toBe('Facilities confirms the room booking.');
    expectSameNodes([after[0]!, after[1]!, after[3]!, after[4]!, after[5]!], before);
    expect(before.every((p) => p.isConnected)).toBe(true);
  });

  it('4: deleting paragraph 3 keeps paragraphs 1, 2, 4 and 5 and removes paragraph 3 from the DOM', () => {
    stubApi();
    const view = mount({ markdown: FIVE });
    const before = paragraphs(view.container);

    view.edit(SCENARIOS['4: delete paragraph 3']![1]);

    const after = paragraphs(view.container);
    expectSameNodes(after, [before[0]!, before[1]!, before[3]!, before[4]!]);
    expect(before[2]!.isConnected).toBe(false);
    expect(view.container.textContent).not.toContain('hiring plan');
  });

  it('5: a text selection inside paragraph 1 survives an edit of paragraph 4', () => {
    stubApi();
    const view = mount({ markdown: FIVE });
    const text = paragraphs(view.container)[0]!.firstChild as Text;
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(text, 14, text, 40);
    const phrase = selection.toString();
    expect(phrase).toBe('the revised travel numbers');

    view.edit(SCENARIOS['5: edit paragraph 4']![1]);

    expect(selection.anchorNode).toBe(text);
    expect(selection.focusNode).toBe(text);
    expect(selection.anchorNode!.isConnected).toBe(true);
    expect(selection.focusNode!.isConnected).toBe(true);
    expect([selection.anchorOffset, selection.focusOffset]).toEqual([14, 40]);
    expect(selection.toString()).toBe(phrase);
    expect(paragraphs(view.container)[3]!.textContent).toBe(EDITED[4]);
  });

  describe('6: a focused element inside an untouched block keeps focus after an edit elsewhere', () => {
    it('a link', () => {
      stubApi();
      const md = doc(P[0]!, 'Open [the budget sheet](https://sheets.example.com/budget) for details.', P[2]!, P[3]!);
      const view = mount({ markdown: md });
      const link = view.container.querySelector<HTMLAnchorElement>('a[href="https://sheets.example.com/budget"]')!;
      link.focus();
      expect(document.activeElement).toBe(link);

      view.edit(md.replace(P[3]!, EDITED[4]));

      expect(link.isConnected).toBe(true);
      expect(document.activeElement).toBe(link);
      expect(paragraphs(view.container)[3]!.textContent).toBe(EDITED[4]);
    });

    it('the table fit/scroll button', () => {
      const restore = stubWideTables();

      try {
        stubApi();
        const md = doc('| Region | Q1 | Q2 |\n| --- | --- | --- |\n| North | 10 | 12 |', P[0]!, P[1]!);
        const view = mount({ markdown: md, pageId: 'P6' });
        const button = view.container.querySelector<HTMLButtonElement>('[data-table-toggle]')!;
        button.focus();
        expect(document.activeElement).toBe(button);

        view.edit(md.replace(P[1]!, EDITED[1]));

        expect(button.isConnected).toBe(true);
        expect(view.container.querySelector('[data-table-toggle]')).toBe(button);
        expect(document.activeElement).toBe(button);
      } finally {
        restore();
      }
    });
  });

  it('7: editing item 3 of a list keeps items 1 and 2 and the list', () => {
    stubApi();
    const [beforeMd, afterMd] = SCENARIOS['7: edit item 3 of a list']!;
    const view = mount({ markdown: beforeMd });
    const list = view.container.querySelector('ul')!;
    const items = [...view.container.querySelectorAll('li')];
    expect(items).toHaveLength(3);

    view.edit(afterMd);

    expect(view.container.querySelector('ul')).toBe(list);
    const after = [...view.container.querySelectorAll('li')];
    expect(after).toHaveLength(3);
    expect(after[0]).toBe(items[0]);
    expect(after[1]).toBe(items[1]);
    expect(after[2]!.textContent).toBe('Order the vegetarian catering');
    expect(list.isConnected).toBe(true);
    expect(items[0]!.isConnected && items[1]!.isConnected).toBe(true);
  });

  it('8: editing a child item keeps the parent items, the sibling items and the lists', () => {
    stubApi();
    const [beforeMd, afterMd] = SCENARIOS['8: edit a child item']!;
    const view = mount({ markdown: beforeMd });
    const itemByText = (start: string) => [...view.container.querySelectorAll('li')].find((li) => li.textContent!.trim().startsWith(start))!;
    const lists = [...view.container.querySelectorAll('ul')];
    const parentA = itemByText('Plan the trip');
    const parentB = itemByText('Prepare the talk');
    const childA = itemByText('Book the flights');
    expect(lists).toHaveLength(2);

    view.edit(afterMd);

    expectSameNodes([...view.container.querySelectorAll('ul')], lists);
    expect(itemByText('Plan the trip')).toBe(parentA);
    expect(itemByText('Prepare the talk')).toBe(parentB);
    expect(itemByText('Book the flights')).toBe(childA);
    expect(itemByText('Reserve the hotel').textContent).toContain('near the station');
  });

  it('9: editing one paragraph in a section body keeps the section wrapper, its heading, the other paragraphs and the other section', () => {
    stubApi();
    const [beforeMd, afterMd] = SCENARIOS['9: edit a paragraph in a section body']!;
    const view = mount({ markdown: beforeMd, pageId: 'P9' });
    const section = (slug: string) => view.container.querySelector<HTMLElement>(`.sotai-collapsible[data-collapse-slug="${slug}"]`)!;
    const budget = section('budget');
    const hiring = section('hiring');
    const heading = budget.querySelector('h2')!;
    const vendors = [...budget.querySelectorAll('p')].find((p) => p.textContent === 'Vendors need approval.')!;
    const hiringParagraph = hiring.querySelector('p')!;

    view.edit(afterMd);

    expect(section('budget')).toBe(budget);
    expect(section('hiring')).toBe(hiring);
    expect(budget.querySelector('h2')).toBe(heading);
    expect([...budget.querySelectorAll('p')].find((p) => p.textContent === 'Vendors need approval.')).toBe(vendors);
    expect(hiring.querySelector('p')).toBe(hiringParagraph);
    expect(budget.textContent).toContain('Travel is capped at 5000 euro.');
    expect(budget.isConnected && heading.isConnected && vendors.isConnected).toBe(true);
  });

  describe('10: editing one paragraph of a callout or blockquote keeps the container and the other paragraph', () => {
    it.each([
      ['callout', '.md-alert', '10: edit one paragraph of a callout', 'Then call the travel desk.', 'First check the budget.'],
      ['blockquote', 'blockquote', '10: edit one paragraph of a blockquote', 'Nobody reopens it before May.', 'The budget is final.'],
    ])('%s', (_name, selector, scenario, changed, kept) => {
      stubApi();
      const [beforeMd, afterMd] = SCENARIOS[scenario]!;
      const view = mount({ markdown: beforeMd });
      const container = view.container.querySelector(selector)!;
      const keptParagraph = [...container.querySelectorAll('p')].find((p) => p.textContent === kept)!;

      view.edit(afterMd);

      expect(view.container.querySelector(selector)).toBe(container);
      expect(container.isConnected).toBe(true);
      expect([...container.querySelectorAll('p')].find((p) => p.textContent === kept)).toBe(keptParagraph);
      expect(container.textContent).toContain(changed);
    });
  });

  it('11: with two equal paragraphs, editing the second keeps the first and shows both in order', () => {
    stubApi();
    const [beforeMd, afterMd] = SCENARIOS['11: edit the second of two equal paragraphs']!;
    const view = mount({ markdown: beforeMd });
    const before = paragraphs(view.container);

    view.edit(afterMd);

    const after = paragraphs(view.container);
    expect(texts(after)).toEqual(['Intro line.', 'Same.', 'Same, but changed.', 'Outro line.']);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(after[3]).toBe(before[3]);
  });

  it('12: with two equal paragraphs, deleting the first leaves one "Same." and the other blocks in order', () => {
    stubApi();
    const [beforeMd, afterMd] = SCENARIOS['12: delete the first of two equal paragraphs']!;
    const view = mount({ markdown: beforeMd });
    const before = paragraphs(view.container);

    view.edit(afterMd);

    const after = paragraphs(view.container);
    expect(texts(after)).toEqual(['Intro line.', 'Same.', 'Outro line.']);
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBe(before[3]);
    expect([before[1], before[2]]).toContain(after[1]);
    expect(view.container.querySelectorAll('.sotai-md-segment p')).toHaveLength(3);
  });

  it('13: swapping two paragraphs shows the new order, each paragraph once', () => {
    stubApi();
    const view = mount({ markdown: FIVE });

    view.edit(SCENARIOS['13: swap two paragraphs']![1]);

    expect(texts(paragraphs(view.container))).toEqual([P[0], P[2], P[1], P[3], P[4]]);
  });
});
