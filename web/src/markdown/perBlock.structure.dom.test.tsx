// @vitest-environment jsdom
/**
 * Cases 28 to 31 of FAILURE-LIST-reading-per-block.md: mermaid fences coming and going, blocks that change type, footnote renumbering.
 *
 * The design (DESIGN-reading-per-block.md, ADR 0024) states its limits: the edited block is replaced, a counter shift or
 * a mermaid fence may replace or remount later blocks. Cases about those limits check the shown HTML, not node identity.
 * Every test mounts the real <Markdown> and stubs only `fetch`; set-up is in perBlock.support.tsx.
 */
import { describe, expect, it } from 'vitest';
import { stubApi, mount, segments, paragraphs, texts, expectSameAsFresh, MERMAID, doc, installPerBlockHooks } from './perBlock.support';

installPerBlockHooks();

/** The page's top-level segments in order, as 'html' or 'mermaid'. */
const layout = (root: HTMLElement) =>
  [...root.querySelector('.sotai-markdown')!.children]
    .map((el) => (el.classList.contains('sotai-md-segment') ? 'html' : el.classList.contains('sotai-mermaid-segment') ? 'mermaid' : null))
    .filter((kind) => kind !== null);

describe('segments and structure', () => {
  it('28: adding a mermaid fence between two text blocks shows both text segments and the diagram in order', () => {
    stubApi();
    const view = mount({ markdown: doc('Alpha text.', 'Beta text.') });
    expect(layout(view.container)).toEqual(['html']);

    view.edit(doc('Alpha text.', MERMAID, 'Beta text.'));

    expect(layout(view.container)).toEqual(['html', 'mermaid', 'html']);
    expect(segments(view.container).map((s) => s.textContent?.trim())).toEqual(['Alpha text.', 'Beta text.']);
    expect(texts(paragraphs(view.container))).toEqual(['Alpha text.', 'Beta text.']);
  });

  it('28: adding a fence in front of two text segments shows each segment its own HTML', () => {
    stubApi();
    const view = mount({ markdown: doc('Alpha text.', MERMAID, 'Beta text.') });

    view.edit(doc(MERMAID, 'Alpha text.', MERMAID, 'Beta text.'));

    expect(layout(view.container)).toEqual(['mermaid', 'html', 'mermaid', 'html']);
    expect(segments(view.container).map((s) => s.textContent?.trim())).toEqual(['Alpha text.', 'Beta text.']);
  });

  it('29: removing a mermaid fence shows the text before and after it once each, with no diagram', () => {
    stubApi();
    const view = mount({ markdown: doc('Alpha text.', MERMAID, 'Beta text.') });
    expect(layout(view.container)).toEqual(['html', 'mermaid', 'html']);

    view.edit(doc('Alpha text.', 'Beta text.'));

    expect(layout(view.container)).toEqual(['html']);
    expect(texts(paragraphs(view.container))).toEqual(['Alpha text.', 'Beta text.']);
    expect(view.container.querySelector('.sotai-mermaid-segment')).toBeNull();
    expect(view.container.textContent!.match(/Alpha text\./g)).toHaveLength(1);
    expect(view.container.textContent!.match(/Beta text\./g)).toHaveLength(1);
  });

  it('29: removing one of two fences keeps every text block once, in order', () => {
    stubApi();
    const view = mount({ markdown: doc('Alpha text.', MERMAID, 'Beta text.', MERMAID, 'Gamma text.') });
    expect(layout(view.container)).toEqual(['html', 'mermaid', 'html', 'mermaid', 'html']);

    view.edit(doc('Alpha text.', MERMAID, 'Beta text.', 'Gamma text.'));

    expect(layout(view.container)).toEqual(['html', 'mermaid', 'html']);
    expect(texts(paragraphs(view.container))).toEqual(['Alpha text.', 'Beta text.', 'Gamma text.']);
    expect(view.container.querySelectorAll('.sotai-mermaid-segment')).toHaveLength(1);
  });

  describe('30: a block that changes type shows the new type', () => {
    it('a paragraph becomes a heading', async () => {
      stubApi();
      const view = mount({ markdown: doc('Intro line.', 'Budget summary line.', 'Outro line.') });
      const intro = paragraphs(view.container)[0];

      const after = doc('Intro line.', '### Budget summary line.', 'Outro line.');
      view.edit(after);

      expect(view.container.querySelector('h3')?.textContent).toContain('Budget summary line.');
      expect(texts(paragraphs(view.container))).not.toContain('Budget summary line.');
      expect(paragraphs(view.container)[0]).toBe(intro);
      await expectSameAsFresh(view.container, { markdown: after });
    });

    it('a list becomes a paragraph', async () => {
      stubApi();
      const view = mount({ markdown: doc('- one\n- two', 'After the list.') });
      expect(view.container.querySelectorAll('li')).toHaveLength(2);

      const after = doc('one two', 'After the list.');
      view.edit(after);

      expect(view.container.querySelector('ul')).toBeNull();
      expect(view.container.querySelector('li')).toBeNull();
      expect(texts(paragraphs(view.container))).toEqual(['one two', 'After the list.']);
      await expectSameAsFresh(view.container, { markdown: after });
    });

    it('a heading becomes a paragraph', async () => {
      stubApi();
      const view = mount({ markdown: doc('### Budget summary line.', 'Outro line.') });
      expect(view.container.querySelector('h3')).not.toBeNull();

      const after = doc('Budget summary line.', 'Outro line.');
      view.edit(after);

      expect(view.container.querySelector('h3')).toBeNull();
      expect(texts(paragraphs(view.container))).toEqual(['Budget summary line.', 'Outro line.']);
      await expectSameAsFresh(view.container, { markdown: after });
    });
  });

  it('31: adding a footnote reference earlier in the text renumbers the references and the footnote list', async () => {
    stubApi();
    const before = doc('Intro.[^1]', 'Second.[^2]', '[^1]: First note.', '[^2]: Second note.');
    const after = doc('Prelude.[^3]', 'Intro.[^1]', 'Second.[^2]', '[^1]: First note.', '[^2]: Second note.', '[^3]: Prelude note.');
    const view = mount({ markdown: before });
    expect(view.container.querySelectorAll('[data-footnote-ref]')).toHaveLength(2);

    view.edit(after);

    const root = view.container;
    expect(texts([...root.querySelectorAll('[data-footnote-ref]')])).toEqual(['1', '2', '3']);
    expect(root.querySelectorAll('section[data-footnotes]')).toHaveLength(1);
    const notes = [...root.querySelectorAll('section[data-footnotes] li')].map((li) => li.textContent!.replace('↩', '').trim());
    expect(notes).toEqual(['Prelude note.', 'First note.', 'Second note.']);
    expect(texts(paragraphs(root)).slice(0, 3)).toEqual(['Prelude.1', 'Intro.2', 'Second.3']);
    await expectSameAsFresh(root, { markdown: after });
  });
});
