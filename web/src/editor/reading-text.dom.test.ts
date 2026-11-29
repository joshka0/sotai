// @vitest-environment jsdom
/**
 * Items D1-D6 of the reading-text failure list: the DOM half of comment marks in Reading mode. The rendered
 * prose becomes one string, and an offset span of that string becomes a DOM Range over the right text nodes.
 *
 * D3 states the behaviour the code documents: `rangeForOffsets` returns null (it never clamps and never throws)
 * for an empty span, a reversed span, a negative start, or an end past the text.
 *
 * D6 mounts the real <Markdown>, as readingPerBlock.dom.test.tsx does, and joins the two halves.
 */
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Markdown } from '../markdown';
import { clearMentionIndex } from '../markdown/mentionIndex';
import { clearPageLinksCache } from '../markdown/wikilinks';
import { locateInRendered } from './reading-anchors';
import { collectRenderedText, rangeForOffsets } from './reading-text';
import './i18n';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  clearMentionIndex();
  clearPageLinksCache();
});

/** A container whose paragraph holds the given text nodes, side by side, with no element between them. */
function prose(...pieces: string[]): HTMLElement {
  const container = document.createElement('div');
  const p = document.createElement('p');

  for (const piece of pieces) p.appendChild(document.createTextNode(piece));
  container.appendChild(p);
  document.body.appendChild(container);

  return container;
}

function html(markup: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = markup;
  document.body.appendChild(container);

  return container;
}

/** The Range for the first occurrence of `words` in the collected text. */
function rangeOf(container: HTMLElement, words: string): Range {
  const rendered = collectRenderedText(container);
  const from = rendered.text.indexOf(words);
  expect(from, `"${words}" is in the collected text`).toBeGreaterThanOrEqual(0);
  const range = rangeForOffsets(rendered, from, from + words.length);
  expect(range).not.toBeNull();

  return range!;
}

describe('collectRenderedText and rangeForOffsets', () => {
  describe('D1 offsets on a text-node boundary', () => {
    it('a span from one boundary to the next lies inside the middle node: it starts in the later node and ends in the earlier one', () => {
      const container = prose('Hello ', 'brave ', 'new world');
      const rendered = collectRenderedText(container);
      const range = rangeForOffsets(rendered, 6, 12)!;
      expect(range.toString()).toBe('brave ');
      expect(range.startContainer).toBe(rendered.nodes[1]);
      expect(range.startOffset).toBe(0);
      expect(range.endContainer).toBe(rendered.nodes[1]);
      expect(range.endOffset).toBe(6);
    });

    it('a span that ends on a boundary ends at the end of the earlier node', () => {
      const container = prose('Finance signs ', 'off on Friday');
      const rendered = collectRenderedText(container);
      const range = rangeForOffsets(rendered, 8, 14)!;
      expect(range.toString()).toBe('signs ');
      expect(range.endContainer).toBe(rendered.nodes[0]);
    });

    it('a span that starts on a boundary starts at the beginning of the later node', () => {
      const container = prose('Finance signs ', 'off on Friday');
      const rendered = collectRenderedText(container);
      const range = rangeForOffsets(rendered, 14, 20)!;
      expect(range.toString()).toBe('off on');
      expect(range.startContainer).toBe(rendered.nodes[1]);
    });

    it('a span across a boundary covers the end of one node and the start of the next', () => {
      const container = prose('Hello ', 'brave ', 'new world');
      expect(rangeForOffsets(collectRenderedText(container), 3, 9)!.toString()).toBe('lo bra');
    });

    it('the whole text, from the first boundary to the last', () => {
      const container = prose('Hello ', 'brave ', 'new world');
      const rendered = collectRenderedText(container);
      expect(rangeForOffsets(rendered, 0, rendered.text.length)!.toString()).toBe('Hello brave new world');
    });
  });

  describe('D2 a span inside one text node', () => {
    it('is that span, in that node', () => {
      const container = prose('The hiring plan keeps two engineering roles open.');
      const rendered = collectRenderedText(container);
      const range = rangeForOffsets(rendered, 22, 43)!;
      expect(range.toString()).toBe('two engineering roles');
      expect(range.startContainer).toBe(range.endContainer);
      expect(range.startContainer).toBe(rendered.nodes[0]);
    });

    it('a span in a later node uses offsets relative to that node', () => {
      const container = prose('First node. ', 'Second node holds the phrase.');
      const range = rangeForOffsets(collectRenderedText(container), 12 + 18, 12 + 28)!;
      expect(range.toString()).toBe('the phrase');
      expect(range.startOffset).toBe(18);
    });
  });

  describe('D3 offsets outside the text: null, never a throw, never a clamped range', () => {
    const container = prose('Finance signs off ', 'on Friday.');
    const length = 'Finance signs off on Friday.'.length;
    it.each([
      ['an end past the text', 5, length + 1],
      ['an end far past the text', 5, 10_000],
      ['a start past the text', length + 3, length + 9],
      ['from greater than to', 12, 5],
      ['an empty span', 7, 7],
      ['a negative start', -3, 4],
    ])('%s', (_name, from, to) => {
      const rendered = collectRenderedText(container);
      expect(() => rangeForOffsets(rendered, from, to)).not.toThrow();
      expect(rangeForOffsets(rendered, from, to)).toBeNull();
    });

    it('the last offset of the text is still valid', () => {
      expect(rangeForOffsets(collectRenderedText(container), length - 4, length)!.toString()).toBe('day.');
    });

    it('a container with no text gives null', () => {
      const rendered = collectRenderedText(html('<p></p>'));
      expect(rendered.text).toBe('');
      expect(rangeForOffsets(rendered, 0, 1)).toBeNull();
      expect(rangeForOffsets(rendered, 0, 0)).toBeNull();
    });
  });

  describe('D4 empty text nodes and nested inline elements', () => {
    const markup = '<p>Read the <strong>very <em>careful</em></strong> <a href="/p/plan">plan</a> and <code>run</code> it.</p>';

    it('the collected text is the words as a reader sees them, with no markup', () => {
      expect(collectRenderedText(html(markup)).text).toBe('Read the very careful plan and run it.');
    });

    it.each([
      ['inside one element', 'careful'],
      ['from a strong into its em', 'very careful'],
      ['from text into a strong', 'the very'],
      ['across a link', 'careful plan and'],
      ['across a link and code', 'plan and run it'],
      ['the whole paragraph', 'Read the very careful plan and run it.'],
    ])('a span %s: %s', (_name, words) => {
      expect(rangeOf(html(markup), words).toString()).toBe(words);
    });

    it('empty text nodes between the words are not part of the collected text, and do not shift a span', () => {
      const container = html('<p>Budget </p>');
      const p = container.firstElementChild!;
      p.appendChild(document.createTextNode(''));
      p.appendChild(document.createTextNode('sign-off '));
      p.insertBefore(document.createTextNode(''), p.firstChild);
      p.appendChild(document.createTextNode(''));
      p.appendChild(document.createTextNode('is due.'));
      const rendered = collectRenderedText(container);
      expect(rendered.text).toBe('Budget sign-off is due.');
      expect(rendered.nodes.every((node) => node.data.length > 0)).toBe(true);
      expect(rangeOf(container, 'sign-off is').toString()).toBe('sign-off is');
      expect(rangeOf(container, 'Budget sign-off is due.').toString()).toBe('Budget sign-off is due.');
    });

    it('an empty element between the words changes nothing', () => {
      const container = html('<p>Budget <span></span><em></em>is <b></b>due.</p>');
      expect(collectRenderedText(container).text).toBe('Budget is due.');
      expect(rangeOf(container, 'Budget is due').toString()).toBe('Budget is due');
    });
  });

  describe('D5 interface text is not part of the rendered text', () => {
    it('text under a button is skipped, and offsets after it are those of the page text', () => {
      const container = html('<p>Pick <button type="button">Comment</button>some words here.</p>');
      const rendered = collectRenderedText(container);
      expect(rendered.text).toBe('Pick some words here.');
      expect(rangeOf(container, 'some words').toString()).toBe('some words');
    });

    it('text inside an element nested in a button is skipped too', () => {
      const container = html('<p>Pick <button><span>Add <b>a comment</b></span></button>some words.</p>');
      expect(collectRenderedText(container).text).toBe('Pick some words.');
    });

    it('a span that crosses the button starts and ends in page text, never in the button', () => {
      const container = html('<p>Pick <button type="button">Comment</button>some words.</p>');
      const range = rangeOf(container, 'Pick some');
      expect(range.startContainer.parentElement?.closest('button')).toBeNull();
      expect(range.endContainer.parentElement?.closest('button')).toBeNull();
      expect(range.startContainer.nodeValue).toBe('Pick ');
      expect(range.endContainer.nodeValue).toBe('some words.');
    });

    it('a span that covers only the text after the button never starts in the button', () => {
      const container = html('<p>Pick <button type="button">Comment</button>some words.</p>');
      const range = rangeOf(container, 'some');
      expect(range.startContainer.nodeValue).toBe('some words.');
      expect(range.toString()).toBe('some');
    });

    it('scripts and styles are not page text', () => {
      const container = html('<p>Visible <style>p { color: red }</style><script>var hidden = 1</script>words.</p>');
      expect(collectRenderedText(container).text).toBe('Visible words.');
    });
  });

  describe('D6 the collected text and locateInRendered find the right occurrence', () => {
    const source = [
      '# Quarterly plan',
      '',
      'The **budget review** is due on Friday.',
      '',
      'Read [the budget review notes](https://intranet.example.com/hr/notes) before the meeting.',
      '',
      'After that, the budget review moves to Legal.',
    ].join('\n');

    async function mount(markdown: string): Promise<HTMLElement> {
      const client = new QueryClient();

      const view = render(
        createElement(
          QueryClientProvider,
          { client },
          createElement(MemoryRouter, null, createElement('div', { 'data-testid': 'prose' }, createElement(Markdown, { markdown, space: 'eng', pagePath: 'a.md' }))),
        ),
      );

      const prose = view.getByTestId('prose');
      await waitFor(() => expect(prose.querySelector('p')).not.toBeNull());

      return prose;
    }

    /** The Range that Reading mode would mark for the `nth` occurrence of `phrase` in the source. */
    async function markFor(phrase: string, nth: number): Promise<Range> {
      const prose = await mount(source);
      let from = -1;

      for (let i = 0; i <= nth; i++) from = source.indexOf(phrase, from + 1);
      expect(from).toBeGreaterThanOrEqual(0);
      const rendered = collectRenderedText(prose);
      const found = locateInRendered(source, { from, to: from + phrase.length }, rendered.text);
      expect(found, `${phrase} #${nth} is placed`).not.toBeNull();
      const range = rangeForOffsets(rendered, found!.from, found!.to);
      expect(range).not.toBeNull();

      return range!;
    }

    it('the first copy is the one in bold', async () => {
      const range = await markFor('budget review', 0);
      expect(range.toString()).toBe('budget review');
      expect(range.startContainer.parentElement?.tagName).toBe('STRONG');
    });

    it('the second copy is the one in the link label', async () => {
      const range = await markFor('budget review', 1);
      expect(range.toString()).toBe('budget review');
      expect(range.startContainer.parentElement?.closest('a')).not.toBeNull();
    });

    it('the last copy is the one in the last paragraph', async () => {
      const range = await markFor('budget review', 2);
      expect(range.toString()).toBe('budget review');
      expect(range.startContainer.parentElement?.closest('p')?.textContent).toBe('After that, the budget review moves to Legal.');
    });

    it('a span across a heading and the paragraph below it covers text from both blocks', async () => {
      const prose = await mount(source);
      const from = source.indexOf('plan\n\nThe **budget');
      const to = source.indexOf('budget review') + 'budget review'.length + 2;
      const rendered = collectRenderedText(prose);
      const found = locateInRendered(source, { from, to }, rendered.text);
      expect(found).not.toBeNull();
      const range = rangeForOffsets(rendered, found!.from, found!.to)!;
      expect(range.toString().startsWith('plan')).toBe(true);
      expect(range.toString()).not.toContain('#');
      expect(range.toString()).toContain('The budget review');
    });

    it('text that the page does not show is not placed', async () => {
      const prose = await mount(`---\ntitle: Quarterly roadmap\n---\n\n${source}`);
      const text = `---\ntitle: Quarterly roadmap\n---\n\n${source}`;
      const from = text.indexOf('title: Quarterly roadmap');
      expect(locateInRendered(text, { from, to: from + 'title: Quarterly roadmap'.length }, collectRenderedText(prose).text)).toBeNull();
    });
  });
});
