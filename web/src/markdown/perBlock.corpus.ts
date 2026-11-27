/**
 * Inputs for the "other callers stay byte-identical" cases of FAILURE-LIST-reading-per-block.md (32, 33).
 *
 * `outputsOfCallersWithoutBlockKeys()` renders every corpus entry through the three callers that must not change:
 * `renderMarkdownToHtml` without `blockKeys`, `editor/copy-html.ts` and `app/assistant/chatMarkdown.ts`.
 * `perBlock.golden.json` holds what commit 484ae2d9 (the commit this feature is stacked on) returned for the same
 * inputs. The golden file was produced by running this function in a clean checkout of 484ae2d9, never by the
 * code under test; do not regenerate it from a branch that changes these callers.
 */
import { clipboardHtml } from '../editor/copy-html';
import { renderChatMarkdown } from '../app/assistant/chatMarkdown';
import { extractHeadings } from './headings';
import { createHeadingIdCursor } from './headingIds';
import { renderMarkdownToHtml, type RenderOptions } from './pipeline';
import { wikilinkContextFromLinks } from './wikilinks';
import type { PageLinkRef } from '@shared/contracts';

const ORIGIN = 'https://wiki.example.com';

function row(partial: Partial<PageLinkRef> & Pick<PageLinkRef, 'linkPath' | 'syntax' | 'kind'>): PageLinkRef {
  return {
    targetPath: partial.linkPath,
    targetPageId: null,
    fragment: null,
    fragmentKind: null,
    fragmentResolved: null,
    displayText: null,
    line: 1,
    context: '',
    ...partial,
  };
}

const LINKS: PageLinkRef[] = [
  row({ linkPath: 'Roadmap', syntax: 'wikilink', kind: 'page', targetPageId: 'P9', targetPath: 'Roadmap.md' }),
  row({ linkPath: 'Roadmap', syntax: 'wikilink', kind: 'page', targetPageId: 'P9', fragment: 'Q4', fragmentKind: 'heading', fragmentResolved: true }),
  row({ linkPath: 'Ghost', syntax: 'wikilink', kind: 'unresolved', targetPath: 'Ghost.md' }),
  row({ linkPath: 'Roadmap', syntax: 'embed', kind: 'page', targetPageId: 'P9', targetPath: 'Roadmap.md' }),
  row({ linkPath: 'Ghost', syntax: 'embed', kind: 'unresolved', targetPath: 'Ghost.md' }),
];

const OPTIONS: RenderOptions = {
  space: 'eng',
  pagePath: 'notes/plan.md',
  origin: ORIGIN,
  mentionLookup: (handle) => (handle === 'ann' ? 'Ann Lee' : undefined),
  wikilinks: wikilinkContextFromLinks(LINKS),
  embedsEnabled: true,
  tagsClickable: true,
};

export const CORPUS: Record<string, string> = {
  headings:
    '# Quarterly plan\n\nIntro text.\n\n## Budget plan\n\nTravel is capped.\n\n### Detail\n\nMore detail.\n\n## Hiring\n\nTwo roles are open.',
  lists:
    '- apples\n- pears\n  - green pears\n  - yellow pears\n- plums\n\n1. first\n2. second\n3. third\n\n- [ ] ship the release\n- [x] write the notes',
  tables:
    '| Region | Q1 | Q2 |\n| --- | --- | --- |\n| North | 10 | 12 |\n| South | 7 | 9 |\n\nBetween the tables.\n\n| Name | Role |\n| :--- | ---: |\n| Ann | Lead |',
  callouts:
    '> [!NOTE]\n> Remember the deadline.\n>\n> It is Friday.\n\n> [!tip]+ Folded title\n> Open by default.\n\n> Plain quote line one.\n>\n> Plain quote line two.',
  math: 'Energy is $E=mc^2$ in a sentence.\n\n$$\\int_0^1 x^2 dx$$\n\nNo formula here.',
  footnotes: 'Intro.[^1]\n\nSecond paragraph.[^2]\n\n[^1]: First note.\n\n[^2]: Second note.',
  mentions: 'Ask @ann or @ghost about the roadmap.\n\nSee #planning for tags.',
  wikilinks: 'Read [[Roadmap]], [[Roadmap#Q4|the Q4 part]] and [[Ghost]] before Monday.',
  embeds: 'Before.\n\n![[Roadmap]]\n\n![[Ghost]]\n\nAfter.',
  inline:
    'A **bold** word, an *italic* word, ++underlined++, ==highlighted==, `code`, ~~gone~~ and a [link](https://example.com/a?b=1).\nSoft break line.',
  code: '```ts\nconst total = items.reduce((sum, item) => sum + item.price, 0);\n```\n\nAfter the fence.',
  glossary: 'The Octopus team meets today.\n\n*[Octopus]: An eight-armed sea animal',
  rawHtml: '<details><summary>More</summary>\n\nHidden text.\n\n</details>\n\n<p>Raw <b>paragraph</b>.</p>',
  everything:
    '# Page\n\nIntro with @ann and [[Roadmap]].[^1]\n\n## Plan\n\n- [ ] one\n- [x] two\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n> [!WARNING]\n> Careful.\n\n$x^2$\n\n![[Roadmap]]\n\n[^1]: A note.',
};

const PAGE = { space: 'eng', pagePath: 'notes/plan.md', pageId: 'P1' };

/** Everything the three unchanged callers return for the corpus, keyed `<caller>:<entry>`. */
export function outputsOfCallersWithoutBlockKeys(): Record<string, string> {
  const out: Record<string, string> = {};

  for (const [name, markdown] of Object.entries(CORPUS)) {
    const cursor = createHeadingIdCursor(extractHeadings(markdown));
    out[`pipeline:${name}`] = renderMarkdownToHtml(markdown, OPTIONS, cursor);
    out[`copy-html:${name}`] = clipboardHtml(markdown, PAGE, ORIGIN);
    out[`chat:${name}`] = renderChatMarkdown(markdown);
  }

  return out;
}

export { OPTIONS as CORPUS_OPTIONS };
