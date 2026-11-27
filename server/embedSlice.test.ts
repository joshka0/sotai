/**
 * The embed slicing rules (heading sections, ^block ids, depth) pinned without a
 * database. The routes that use them are in embed.test.ts and
 * embedPublicSite.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { sliceEmbedFragment, parseEmbedDepth } from './embed.js';
import { HttpError } from './errors.js';

describe('sliceEmbedFragment (pure)', () => {
  const notFoundAt = (body: string, fragment: string) => {
    try {
      sliceEmbedFragment(body, fragment);
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError);
      expect((err as HttpError).status).toBe(404);
      expect((err as HttpError).message).toBe('fragment not found');

      return;
    }

    throw new Error(`expected 404 for ${fragment}`);
  };

  it('no fragment returns the body untouched, including its final newline', () => {
    expect(sliceEmbedFragment('# A\n\ntext\n', null)).toBe('# A\n\ntext\n');
    expect(sliceEmbedFragment('# A\n\ntext\n', '  ')).toBe('# A\n\ntext\n');
    expect(sliceEmbedFragment('', null)).toBe('');
  });

  it('a heading inside a code fence is not a heading; a quoted heading still counts for the slugs', () => {
    const body = '# A\n\n```\n## Not a heading\n```\n\n## Real\n\ntext\n';
    notFoundAt(body, 'not-a-heading');
    expect(sliceEmbedFragment(body, 'real')).toBe('## Real\n\ntext');
    expect(sliceEmbedFragment(body, 'a')).toBe(body.trimEnd());
  });

  it('setext headings, Cyrillic headings and CRLF line endings', () => {
    const setext = 'Title\n=====\n\nIntro\n\nSub\n---\n\nunder sub\n';
    expect(sliceEmbedFragment(setext, 'sub')).toBe('Sub\n---\n\nunder sub');
    expect(sliceEmbedFragment('# \u041f\u0440\u0438\u0432\u0456\u0442\n\n\u0442\u0435\u043a\u0441\u0442\n\n# \u0414\u0430\u043b\u0456\n\n\u0449\u0435\n', '\u041f\u0440\u0438\u0432\u0456\u0442')).toBe('# \u041f\u0440\u0438\u0432\u0456\u0442\n\n\u0442\u0435\u043a\u0441\u0442');
    expect(sliceEmbedFragment('# A\r\n\r\n## B\r\n\r\nbee\r\n\r\n## C\r\n', 'b')).toBe('## B\r\n\r\nbee');
  });

  it('a block id: a paragraph in a quote, a later paragraph of a list item, the first paragraph of an item, a quote above an id', () => {
    expect(sliceEmbedFragment('> a quoted line ^q1\n', '^q1')).toBe('a quoted line');
    expect(sliceEmbedFragment('> first\n> second ^q2\n', '^q2')).toBe('first\nsecond');
    expect(sliceEmbedFragment('- item\n\n  second paragraph ^later\n', '^later')).toBe('second paragraph');
    expect(sliceEmbedFragment('1. numbered ^n1\n2. next\n', '^n1')).toBe('1. numbered');
    expect(sliceEmbedFragment('- [ ] task ^t1\n', '^t1')).toBe('- [ ] task');
    // the id stands alone under a list: the whole list
    expect(sliceEmbedFragment('- a\n- b\n\n^lst\n', '^lst')).toBe('- a\n- b');
    // a code block above an id
    expect(sliceEmbedFragment('```js\nlet x = 1;\n```\n\n^code\n', '^code')).toBe('```js\nlet x = 1;\n```');
    // an id with nothing above it names nothing
    notFoundAt('^lonely\n', '^lonely');
    notFoundAt('# H\n\ntext ^other\n', '^missing');
  });

  it('a `^id` in the middle of a paragraph or inside code is not a block', () => {
    notFoundAt('text ^mid and more\n', '^mid');
    notFoundAt('```\ncode ^incode\n```\n', '^incode');
  });

  it('parseEmbedDepth', () => {
    expect(parseEmbedDepth('')).toBe(1);
    expect(parseEmbedDepth(undefined)).toBe(1);
    expect(parseEmbedDepth(' 3 ')).toBe(3);
    expect(() => parseEmbedDepth('4')).toThrow('embed depth limit exceeded');

    for (const bad of ['0', 'x', '-2', '1.5', '99999999999999999999']) expect(() => parseEmbedDepth(bad), bad).toThrow(HttpError);
  });
});

describe('block embed of a callout', () => {
  it('gives the whole callout, marker included, not the bare paragraph', () => {
    const body = '# Doc\n\nintro\n\n> [!hint] Tip title\n> the body ^tip1\n\nafter\n';
    expect(sliceEmbedFragment(body, '^tip1')).toBe('> [!hint] Tip title\n> the body');
    const single = 'x\n\n> [!hint] one line ^h2\n';
    expect(sliceEmbedFragment(single, '^h2')).toBe('> [!hint] one line');
  });
});
