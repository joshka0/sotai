/**
 * The pure tag rewriters of the space-wide tag rename (Obsidian brief wave 3):
 * body tokens and front matter renamed in place, no PG, no files, no git. The
 * real-PG rename and tag pages are in tags.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { parsePageMeta } from './indexV2/parse.js';
import { findBodyTagTokens, renameTagInBody, renameTagInFrontmatter } from './tags.js';

describe('renameTagInBody (pure)', () => {
  it('replaces each indexed #tag token under the tag in place and nothing else', () => {
    const body = '# Title\n\nSee #work and #Work/Alpha, then #workflow and #network, a #work/alpha/sub: end.\r\nLast line #work';
    const out = renameTagInBody(body, 'work', 'projects');
    expect(out.renamed).toBe(4);
    expect(out.body).toBe('# Title\n\nSee #projects and #projects/Alpha, then #workflow and #network, a #projects/alpha/sub: end.\r\nLast line #projects');
  });

  it('keeps a trailing slash and the case of what follows the prefix; a messy token is normalized', () => {
    expect(renameTagInBody('a #Work/Deep/Sub b #work/ c', 'work', 'x').body).toBe('a #x/Deep/Sub b #x/ c');
    expect(renameTagInBody('#work//a', 'work', 'x').body).toBe('#x/a');
  });

  it('never touches code, links, html, escapes, a word that merely contains #, or a hex colour', () => {
    const body = [
      'real #work',
      '',
      '`#work in code` and [link #work](https://x.io/#work) and <span title="#work">#work</span> and \\#work and C#work and http://x.io/#work',
      '',
      '```',
      '#work in a fence',
      '```',
      '',
      '    #work in an indented block',
      '',
      '[ref #work][r]',
      '',
      '[r]: https://x.io/#work',
    ].join('\n');

    const out = renameTagInBody(body, 'work', 'x');
    expect(out.renamed).toBe(1);
    expect(out.body).toBe(body.replace('real #work', 'real #x'));
  });

  it('finds exactly the tags the page parser indexes (guard against the two rules drifting apart)', () => {
    const bodies = [
      '# H\n\n#a #B/c text #d_e-f\n',
      'x #1 #123 #fff #a1b2c3 #beef #e0e0e0 y',
      '`#c` and ```#d``` \\#e &#35;f #g\n\n```\n#h\n```\n\n    #i\n',
      '[#a](u) [b #b](u) ![#c](u) <b>#d</b> <https://x.io/#e> https://x.io/#f #ok',
      '| #cell | b |\n|---|---|\n| #x | #y/z |\n\n- #list\n  - #nested\n\n> #quote\n',
      '## Heading #intag\n\n#nospace-heading\n\n#Ünï/çode ok\n',
      'a#b a #b#c #d/ /#e #/f\n',
    ];

    for (const body of bodies) {
      const indexed = parsePageMeta(body, null).tags.map((t) => t.tag);
      expect(findBodyTagTokens(body).map((t) => t.tag), body).toEqual(indexed);
    }
  });
});

describe('renameTagInFrontmatter (pure)', () => {
  const doc = (fm: string): string => `---\n${fm}\n---\n# Page\n\nBody #work stays for the body renamer.\n`;

  it('renames in a flow list, keeping every other line and the body byte for byte', () => {
    const raw = doc('title: Keep me   # a comment\ntags: [Work, ideas, work/alpha]\nowner: Ada');
    expect(renameTagInFrontmatter(raw, 'work', 'projects')).toBe(doc('title: Keep me   # a comment\ntags: [projects, ideas, projects/alpha]\nowner: Ada'));
  });

  it('renames only the changed items of a block list, comments and quoting of the others kept', () => {
    const raw = doc('tags:\n  - Work/Beta   # why\n  - "other"   # untouched\n  - "#work"\nowner: Ada');
    expect(renameTagInFrontmatter(raw, 'work', 'projects')).toBe(doc('tags:\n  - projects/Beta   # why\n  - "other"   # untouched\n  - "#projects"\nowner: Ada'));
  });

  it('renames in a comma / space separated string', () => {
    expect(renameTagInFrontmatter(doc('tags: work, personal'), 'work', 'x')).toBe(doc('tags: x, personal'));
    expect(renameTagInFrontmatter(doc('tags: "work personal"'), 'work', 'x')).toBe(doc('tags: "x personal"'));
  });

  it('a labels: entry is renamed in place under labels:, with its own style, other keys untouched', () => {
    expect(renameTagInFrontmatter(doc('title: T\nlabels: [Work, ideas]\nowner: Ada'), 'work', 'x')).toBe(doc('title: T\nlabels: [x, ideas]\nowner: Ada'));
    expect(renameTagInFrontmatter(doc('labels:\n  - Work/Sub   # why\n  - other\nowner: Ada'), 'work', 'x')).toBe(doc('labels:\n  - x/Sub   # why\n  - other\nowner: Ada'));
    expect(renameTagInFrontmatter(doc('labels: work, z'), 'work', 'x')).toBe(doc('labels: x, z'));
    expect(renameTagInFrontmatter(doc('labels: "work z"'), 'work', 'x')).toBe(doc('labels: "x z"'));
    // An empty tags: stays as it is.
    expect(renameTagInFrontmatter(doc('tags:\nlabels: [work]'), 'work', 'x')).toBe(doc('tags:\nlabels: [x]'));
  });

  it('with both keys each is renamed in place; a key without the tag is not touched, labels: is never moved or removed', () => {
    expect(renameTagInFrontmatter(doc('labels: [work]\ntags: [keep]'), 'work', 'x')).toBe(doc('labels: [x]\ntags: [keep]'));
    expect(renameTagInFrontmatter(doc('tags: [work]\nlabels: [Work/Sub, other]'), 'work', 'x')).toBe(doc('tags: [x]\nlabels: [x/Sub, other]'));
    expect(renameTagInFrontmatter(doc('tags:\n  - a   # c1\n  - work\nowner: Ada\nlabels:\n  - Work/Sub\n  - other'), 'work', 'x')).toBe(
      doc('tags:\n  - a   # c1\n  - x\nowner: Ada\nlabels:\n  - x/Sub\n  - other'),
    );
    // Only one of the keys holds the tag: the other one stays byte for byte.
    expect(renameTagInFrontmatter(doc('tags: [work]\nlabels: [other]'), 'work', 'x')).toBe(doc('tags: [x]\nlabels: [other]'));
    expect(renameTagInFrontmatter(doc('tags: [keep]\nlabels: work'), 'work', 'x')).toBe(doc('tags: [keep]\nlabels: x'));
    expect(renameTagInFrontmatter(doc('tags: [a, b]\nlabels: [x, y]\neffort: 3'), 'a', 'z')).toBe(doc('tags: [z, b]\nlabels: [x, y]\neffort: 3'));
    // No rename in this page: nothing is touched.
    expect(renameTagInFrontmatter(doc('labels: [keep]\ntags: [also]'), 'work', 'x')).toBeUndefined();
    expect(renameTagInFrontmatter(doc('labels: [keep]'), 'work', 'x')).toBeUndefined();
    expect(renameTagInFrontmatter('---\r\ntags: [a]\r\nlabels: [work]\r\n---\r\n# P\r\n', 'work', 'x')).toBe('---\r\ntags: [a]\r\nlabels: [x]\r\n---\r\n# P\r\n');
  });

  it('keeps CRLF', () => {
    const raw = '---\r\ntags: [work]\r\nowner: Ada\r\n---\r\n# P\r\n';
    expect(renameTagInFrontmatter(raw, 'work', 'x')).toBe('---\r\ntags: [x]\r\nowner: Ada\r\n---\r\n# P\r\n');
  });

  it('leaves a file alone when nothing is under the tag, there is no block, or the block is not YAML', () => {
    expect(renameTagInFrontmatter(doc('tags: [workflow, network]'), 'work', 'x')).toBeUndefined();
    expect(renameTagInFrontmatter('# No front matter #work\n', 'work', 'x')).toBeUndefined();
    expect(renameTagInFrontmatter('---\ntags: [work\nbroken: : :\n---\nbody\n', 'work', 'x')).toBeUndefined();
    expect(renameTagInFrontmatter(doc('title: x'), 'work', 'x')).toBeUndefined();
  });
});
