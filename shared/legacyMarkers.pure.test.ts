/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Rewriter" (W1 to W11).
 *
 * rewriteLegacyMarkers turns the Folio markers a stored page may carry into their Sotai form, and changes
 * nothing else. The expected strings are written by hand from the contract; the tests never ask the unit
 * what the output should be. Each case below is a way a stored page could be corrupted or left behind.
 */
import { describe, expect, it } from 'vitest';
import { rewriteLegacyMarkers } from './legacyMarkers.pure.js';

const unchanged = (text: string): void => {
  expect(rewriteLegacyMarkers(text)).toBe(text);
};

describe('W1: every old marker is rewritten to its sotai form', () => {
  it('rewrites the table frontmatter and both table comments', () => {
    const old = [
      '---', 'folio: table', 'version: 1', 'id: 01JD8K3MQ7', '---',
      '# Roadmap', '<!-- folio:table:begin -->', '', '| Item | Owner |', '| --- | --- |', '| Launch | Ines |', '', '<!-- folio:table:end -->', 'Notes below.', '',
    ].join('\n');

    const next = [
      '---', 'sotai: table', 'version: 1', 'id: 01JD8K3MQ7', '---',
      '# Roadmap', '<!-- sotai:table:begin -->', '', '| Item | Owner |', '| --- | --- |', '| Launch | Ines |', '', '<!-- sotai:table:end -->', 'Notes below.', '',
    ].join('\n');

    expect(rewriteLegacyMarkers(old)).toBe(next);
  });

  it('rewrites the form frontmatter', () => {
    const old = '---\nfolio: form\nversion: 1\nid: 01JD8K3MQ8\ntable: crm/leads.table.md\ntitle: Lead intake\n---\nFill in the form.\n';
    expect(rewriteLegacyMarkers(old)).toBe('---\nsotai: form\nversion: 1\nid: 01JD8K3MQ8\ntable: crm/leads.table.md\ntitle: Lead intake\n---\nFill in the form.\n');
  });

  it('rewrites the four board header lines and keeps the svg below them', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>\n';
    const old = `<!-- folio-id: 01JD8K3MQ9 -->\n<!-- folio-order: 3 -->\n<!-- folio-title: Um9hZG1hcA== -->\n<!-- folio-icon: 8J+Ukg== -->\n${svg}`;
    const next = `<!-- sotai-id: 01JD8K3MQ9 -->\n<!-- sotai-order: 3 -->\n<!-- sotai-title: Um9hZG1hcA== -->\n<!-- sotai-icon: 8J+Ukg== -->\n${svg}`;
    expect(rewriteLegacyMarkers(old)).toBe(next);
  });

  it('rewrites the table attribute line and keeps its settings', () => {
    const old = '| A | B |\n| --- | --- |\n| 1 | 2 |\n\n[//]: # (folio-table: bg=A1:blue,B2:yellow; w=1:30%,2:200px)\n';
    expect(rewriteLegacyMarkers(old)).toBe('| A | B |\n| --- | --- |\n| 1 | 2 |\n\n[//]: # (sotai-table: bg=A1:blue,B2:yellow; w=1:30%,2:200px)\n');
  });

  it.each([
    ['background class', '<td class="folio-bg-blue">Risk</td>', '<td class="sotai-bg-blue">Risk</td>'],
    ['status class with modifier', '<span class="folio-status folio-status--green">Done</span>', '<span class="sotai-status sotai-status--green">Done</span>'],
    ['highlight class', '<mark class="folio-hl folio-hl-yellow">Check</mark>', '<mark class="sotai-hl sotai-hl-yellow">Check</mark>'],
    ['raw table attribute', '<table data-folio-raw-table="1"><tr><td>x</td></tr></table>', '<table data-sotai-raw-table="1"><tr><td>x</td></tr></table>'],
    ['class among other classes', '<td class="wide folio-bg-red narrow">x</td>', '<td class="wide sotai-bg-red narrow">x</td>'],
    ['single-quoted class', "<td class='folio-bg-teal'>x</td>", "<td class='sotai-bg-teal'>x</td>"],
  ])('rewrites a raw HTML tag: %s', (_name, old, next) => {
    expect(rewriteLegacyMarkers(`Before.\n\n${old}\n\nAfter.\n`)).toBe(`Before.\n\n${next}\n\nAfter.\n`);
  });

  it('rewrites a marker that follows a closed code fence in the same page', () => {
    const old = '```\nplain\n```\n<!-- folio-id: 01JD8K3MQA -->\n';
    expect(rewriteLegacyMarkers(old)).toBe('```\nplain\n```\n<!-- sotai-id: 01JD8K3MQA -->\n');
  });
});

describe('W2: a fenced code block keeps its text', () => {
  const body = [
    '<!-- folio:table:begin -->',
    '[//]: # (folio-table: bg=A1:blue)',
    '<td class="folio-bg-blue">x</td>',
    '<!-- folio-id: 01JD8K3MQB -->',
  ].join('\n');

  it('keeps a backtick fence, and still rewrites the marker after it', () => {
    const doc = (marker: string) => `Example:\n\n\`\`\`html\n${body}\n\`\`\`\n\n${marker}\n`;
    expect(rewriteLegacyMarkers(doc('<!-- folio-order: 2 -->'))).toBe(doc('<!-- sotai-order: 2 -->'));
  });

  it('keeps a tilde fence, and still rewrites the marker after it', () => {
    const doc = (marker: string) => `~~~\n${body}\n~~~\n${marker}\n`;
    expect(rewriteLegacyMarkers(doc('<!-- folio-title: QQ== -->'))).toBe(doc('<!-- sotai-title: QQ== -->'));
  });

  it('keeps everything after an unclosed fence to the end of the page', () => {
    unchanged(`Intro.\n\n\`\`\`\n${body}\n`);
  });

  it('keeps a four-backtick fence that holds a three-backtick line', () => {
    unchanged(`\`\`\`\`md\n\`\`\`\n${body}\n\`\`\`\n\`\`\`\`\n`);
  });

  it('keeps a fence indented by three spaces', () => {
    unchanged(`   \`\`\`\n${body}\n   \`\`\`\n`);
  });

  it('keeps a table-file frontmatter shown inside a fence', () => {
    unchanged('# How to write a table\n\n```yaml\n---\nfolio: table\nversion: 1\n---\n```\n');
  });
});

describe('W3: inline code keeps its text', () => {
  it('keeps an HTML tag shown in inline code', () => {
    unchanged('Put `<td class="folio-bg-blue">` on the cell and `<span class="folio-status">` on the label.\n');
  });

  it('keeps a marker shown in inline code, in single and double backtick spans', () => {
    unchanged('Start with `<!-- folio:table:begin -->` and end with `<!-- folio:table:end -->`.\n');
    unchanged('The line is `` [//]: # (folio-table: bg=A1:blue) `` and nothing else.\n');
  });

  it('keeps a marker line that sits inside an inline code span across lines', () => {
    unchanged('Type `the header\n<!-- folio-id: 01JD8K3MQC -->\nends here` to see it.\n');
  });
});

describe('W4: prose keeps its text', () => {
  it('keeps the words folio-table, folio: table and a Folio page', () => {
    unchanged('The folio-table syntax is old.\nMy folio: table is on the shelf.\nOpen a Folio page and read about Folio.\n');
  });

  it('keeps marker-like comments that are not on the list', () => {
    unchanged('<!-- folio-note: remember to call Ines -->\n<!-- folio:chart:begin -->\n');
  });
});

describe('W5: names that stay are not touched', () => {
  const stay = [
    'Settings live in `.folio/site.css` and .folio/assets/logo.png.',
    'The token is folio_pat_abc123 and the secret is FOLIO_SECRET.',
    'The portfolio page belongs to the effect-folio repository.',
    'See Folio.Read and folio_oat_xyz and folio-offline.',
  ].join('\n');

  it('keeps those names in prose', () => {
    unchanged(`${stay}\n`);
  });

  it('keeps names that end like a marker, and still rewrites the real one', () => {
    const old = [
      '---', 'folio: table', 'portfolio: table', 'effect-folio: form', 'version: 1', '---',
      '<!-- portfolio-id: 01JD8K3MQD -->', '<!-- effect-folio-order: 4 -->', '[//]: # (portfolio-table: bg=A1:blue)',
      '<td class="portfolio-bg-blue">x</td>', '<span class="effect-folio-status">y</span>', stay, '',
    ].join('\n');

    const next = old.replace('---\nfolio: table', '---\nsotai: table');
    expect(next).not.toBe(old);
    expect(rewriteLegacyMarkers(old)).toBe(next);
  });
});

describe('W6: only "table" and "form" are frontmatter markers', () => {
  it.each(['folio: other', 'folio: tables', 'folio: tablet', 'folio: forms', 'folio: board'])('keeps %s', (line) => {
    unchanged(`---\n${line}\nversion: 1\n---\nBody.\n`);
  });
});

describe('W7: folio: table outside the leading frontmatter block is not a marker', () => {
  it('keeps the line in the body after the frontmatter, and still rewrites the real marker', () => {
    const old = '---\nfolio: table\nid: 01JD8K3MQE\n---\nfolio: table\nfolio: form\n';
    expect(rewriteLegacyMarkers(old)).toBe('---\nsotai: table\nid: 01JD8K3MQE\n---\nfolio: table\nfolio: form\n');
  });

  it('keeps a second block between rules later in the page', () => {
    unchanged('# Notes\n\nSome text.\n\n---\nfolio: table\nversion: 1\n---\n\nMore text.\n');
  });

  it('keeps a page whose first line is not the frontmatter fence', () => {
    unchanged('# Title\n---\nfolio: form\n---\n');
  });

  it('keeps a second frontmatter-like block after the real one', () => {
    const old = '---\nfolio: table\nid: 01JD8K3MQF\n---\nText.\n\n---\nfolio: table\n---\n';
    expect(rewriteLegacyMarkers(old)).toBe('---\nsotai: table\nid: 01JD8K3MQF\n---\nText.\n\n---\nfolio: table\n---\n');
  });
});

describe('W8: a marker comment that is not alone on its line is not a marker', () => {
  it.each([
    'Text before <!-- folio-id: 01JD8K3MQG -->',
    '<!-- folio:table:begin --> text after',
    '- <!-- folio-title: UXV1YXJ0ZXI= -->',
    '<!-- folio-id: 01JD8K3MQG --><!-- folio-order: 1 -->',
    '[//]: # (folio-table: bg=A1:blue) trailing words',
    'See [//]: # (folio-table: bg=A1:blue)',
  ])('keeps %s', (line) => {
    unchanged(`${line}\n`);
  });

  it('rewrites the marker on its own line next to one that is not alone', () => {
    expect(rewriteLegacyMarkers('Note <!-- folio-id: A1 -->\n<!-- folio-id: B2 -->\n')).toBe('Note <!-- folio-id: A1 -->\n<!-- sotai-id: B2 -->\n');
  });
});

describe('W9: a second run changes nothing', () => {
  const corpus = [
    '---\nfolio: table\nversion: 1\n---\n<!-- folio:table:begin -->\n| A |\n| --- |\n| 1 |\n<!-- folio:table:end -->\n[//]: # (folio-table: bg=A1:blue; w=1:30%)\n',
    '---\nfolio: form\ntable: a.table.md\n---\nBody\n',
    '<!-- folio-id: X -->\n<!-- folio-order: 2 -->\n<!-- folio-title: QQ== -->\n<!-- folio-icon: QQ== -->\n<svg></svg>\n',
    '<td class="folio-bg-blue"><span class="folio-status folio-status--green">ok</span></td><mark class="folio-hl">m</mark><table data-folio-raw-table>',
    '```\n<!-- folio-id: X -->\n```\nplain folio-table and `folio: table`\n.folio/ portfolio effect-folio folio_pat_abc FOLIO_SECRET\n',
    '',
  ];

  it.each(corpus.map((text, i) => [i, text] as const))('corpus entry %i is stable', (_i, text) => {
    const once = rewriteLegacyMarkers(text);
    expect(rewriteLegacyMarkers(once)).toBe(once);
  });

  it('leaves a page that already holds the new markers as it is', () => {
    unchanged('---\nsotai: table\nversion: 1\n---\n<!-- sotai:table:begin -->\n<!-- sotai:table:end -->\n[//]: # (sotai-table: bg=A1:blue)\n<td class="sotai-bg-blue">x</td>\n');
  });
});

describe('W10: line endings and empty text', () => {
  it('returns the empty string for the empty string', () => {
    expect(rewriteLegacyMarkers('')).toBe('');
  });

  it('keeps CRLF endings of a page with nothing to rewrite', () => {
    unchanged('# Meeting\r\n\r\nNothing old here.\r\n```\r\n<!-- folio-id: X -->\r\n```\r\n');
  });

  it('rewrites the markers of a CRLF page and keeps every CRLF', () => {
    const old = '---\r\nfolio: table\r\nversion: 1\r\n---\r\n<!-- folio:table:begin -->\r\n\r\n| A |\r\n| --- |\r\n| 1 |\r\n\r\n<!-- folio:table:end -->\r\n[//]: # (folio-table: w=1:30%)\r\n<td class="folio-bg-blue">x</td>\r\n';
    const next = '---\r\nsotai: table\r\nversion: 1\r\n---\r\n<!-- sotai:table:begin -->\r\n\r\n| A |\r\n| --- |\r\n| 1 |\r\n\r\n<!-- sotai:table:end -->\r\n[//]: # (sotai-table: w=1:30%)\r\n<td class="sotai-bg-blue">x</td>\r\n';
    expect(rewriteLegacyMarkers(old)).toBe(next);
  });
});

describe('W11: text between raw HTML tags is not a tag', () => {
  it('keeps the words that sit between tags', () => {
    unchanged('<span>folio-status</span>\n<p>folio-bg-blue and data-folio-raw-table</p>\n<mark>folio-hl</mark>\n');
  });

  it('rewrites the class of a tag and keeps the same word in its content', () => {
    expect(rewriteLegacyMarkers('<td class="folio-bg-blue">folio-bg-blue</td>\n')).toBe('<td class="sotai-bg-blue">folio-bg-blue</td>\n');
  });
});
