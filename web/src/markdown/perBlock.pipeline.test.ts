// @vitest-environment jsdom
/**
 * Cases 32 to 34 of FAILURE-LIST-reading-per-block.md: the block keys that Reading's DOM morph needs must not leak
 * into any other caller of the pipeline, and must not open a way past the sanitizer.
 *
 * `perBlock.golden.json` is what commit 484ae2d9 returned for the corpus in `perBlock.corpus.ts`, so these tests
 * compare the branch with the commit it is stacked on, not with its own output.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import i18next from 'i18next';
import golden from './perBlock.golden.json';
import { CORPUS, CORPUS_OPTIONS, outputsOfCallersWithoutBlockKeys } from './perBlock.corpus';
import { renderMarkdownToHtml } from './pipeline';
import { extractHeadings } from './headings';
import { createHeadingIdCursor } from './headingIds';
import './i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

const expected = golden as Record<string, string>;

describe('callers that do not ask for block keys return what 484ae2d9 returned', () => {
  const actual = outputsOfCallersWithoutBlockKeys();

  it('the corpus covers the three callers for every entry', () => {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
    expect(Object.keys(CORPUS)).toEqual(
      expect.arrayContaining(['headings', 'lists', 'tables', 'callouts', 'math', 'footnotes', 'mentions', 'wikilinks', 'embeds']),
    );
  });

  // 32
  it.each(Object.keys(CORPUS))('32: renderMarkdownToHtml without blockKeys is byte-identical for %s', (name) => {
    expect(actual[`pipeline:${name}`]).toBe(expected[`pipeline:${name}`]);
    expect(actual[`pipeline:${name}`]).not.toContain('data-block-');
  });

  // 33
  it.each(Object.keys(CORPUS))('33: the editor copy HTML is byte-identical and carries no data-block- attribute for %s', (name) => {
    expect(actual[`copy-html:${name}`]).toBe(expected[`copy-html:${name}`]);
    expect(actual[`copy-html:${name}`]).not.toContain('data-block-');
  });

  it.each(Object.keys(CORPUS))('33: the assistant chat HTML is byte-identical and carries no data-block- attribute for %s', (name) => {
    expect(actual[`chat:${name}`]).toBe(expected[`chat:${name}`]);
    expect(actual[`chat:${name}`]).not.toContain('data-block-');
  });
});

/** The HTML parsed and re-serialised with the two stamp attributes removed from every element (text that spells them stays). */
function withoutStampAttributes(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body;

  for (const el of body.querySelectorAll('[data-block-hash], [data-block-key]')) {
    el.removeAttribute('data-block-hash');
    el.removeAttribute('data-block-key');
  }

  return body.innerHTML;
}

function renderWith(markdown: string, blockKeys: boolean): string {
  return renderMarkdownToHtml(markdown, { ...CORPUS_OPTIONS, blockKeys }, createHeadingIdCursor(extractHeadings(markdown)));
}

/** Hostile and awkward text, to find a value that reaches an attribute without being escaped. */
const HOSTILE = [
  '# Heading with "quotes" & <b>tags</b> and \'apostrophes\'',
  '## <img src=x onerror=alert(1)> "></p><script>alert(2)</script>',
  '## Заголовок з кирилицею та "лапками"',
  'A paragraph with "double" and \'single\' quotes, <u>markup</u>, & ampersands, and `</p><p onclick="x()">`.',
  '<p data-block-key="spoofed-key" data-block-hash="deadbeef" onclick="alert(3)">Raw paragraph that forges its own stamp.</p>',
  '<div data-block-key="spoofed-key" data-block-hash="deadbeef">Raw div that forges its own stamp.</div>',
  '- item with "quotes"\n- item with <script>alert(4)</script>',
  '> [!NOTE] Title with "quotes" & <i>tags</i>\n> Body.',
  '```html\n<p data-block-key="in-code">code</p>\n```',
].join('\n\n');

describe('with blockKeys, the stamp adds only data-block-hash and data-block-key, after the sanitizer', () => {
  const inputs: Record<string, string> = { ...CORPUS, hostile: HOSTILE };

  // 34
  it.each(Object.keys(inputs))('34: %s - without the two stamp attributes on its elements the HTML equals the unstamped render', (name) => {
    const plain = renderWith(inputs[name]!, false);
    const stamped = renderWith(inputs[name]!, true);
    expect(stamped).toContain('data-block-hash="');
    expect(withoutStampAttributes(stamped)).toBe(withoutStampAttributes(plain));
  });

  it('34: every paragraph carries both attributes, and a value never holds markup, quotes or spaces', () => {
    const doc = new DOMParser().parseFromString(renderWith(HOSTILE, true), 'text/html');
    const paragraphs = [...doc.querySelectorAll('p')];
    expect(paragraphs.length).toBeGreaterThan(2);

    for (const p of paragraphs) {
      expect(p.hasAttribute('data-block-hash')).toBe(true);
      expect(p.hasAttribute('data-block-key')).toBe(true);
    }

    for (const el of doc.querySelectorAll('[data-block-hash], [data-block-key]')) {
      for (const name of ['data-block-hash', 'data-block-key']) {
        expect(el.getAttribute(name) ?? '').toMatch(/^[^\s"'<>&]*$/);
      }
    }
  });

  it('34: attributes that the author wrote on raw HTML never become a stamp, with or without blockKeys', () => {
    const markdown = '<p data-block-key="spoofed-key" data-block-hash="deadbeef">Raw paragraph.</p>\n\nPlain paragraph.';
    const plain = renderWith(markdown, false);
    expect(plain).not.toContain('spoofed-key');
    expect(plain).not.toContain('deadbeef');
    const stamped = renderWith(markdown, true);
    expect(stamped).not.toContain('spoofed-key');
    expect(stamped).not.toContain('deadbeef');
    const doc = new DOMParser().parseFromString(stamped, 'text/html');
    const raw = doc.querySelector('p')!;
    expect(raw.getAttribute('data-block-hash')).toMatch(/^[0-9a-z]+$/);
    expect(raw.getAttribute('data-block-key')).toBeTruthy();
  });
});
