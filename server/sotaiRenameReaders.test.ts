/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Readers" (R1 to R5).
 *
 * A page stored before the rename carries Folio markers. Every public parser must read it as it reads the same page in
 * the Sotai form, and every writer must emit only the Sotai form. The old and the new text come from one template, so
 * the only difference between them is the marker words.
 */
import { describe, expect, it } from 'vitest';
import { isFormParseError, parseFormFile, serializeFormFile } from '../shared/forms/codec.js';
import { isTableParseError, parseTableFile, serializeTableFile } from '../shared/tables/codec.js';
import { extractBoardId, splitBoardHeader, withBoardHeader, withBoardId } from './content/boardFile.js';
import { formatTableAttrLine, isTableAttrLine, parseTableAttrLine } from '../web/src/markdown/tableSyntax.js';

type Brand = 'folio' | 'sotai';

const tableFile = (b: Brand): string => [
  '---',
  `${b}: table`,
  'version: 1',
  'id: 01JD8K3MQ7',
  'columns:',
  '  - { id: name, name: Name, type: text }',
  '  - { id: stage, name: Stage, type: select, options: [{ value: Discovery, color: blue }, { value: Delivery, color: green }] }',
  'views: []',
  'options: { rowIds: column }',
  '---',
  '# Pipeline',
  '',
  'Deals we track this quarter.',
  `<!-- ${b}:table:begin -->`,
  '',
  '| Name | Stage | id |',
  '| --- | --- | --- |',
  '| Acme renewal | Discovery | r1 |',
  '| Globex upsell | Delivery | r2 |',
  '',
  `<!-- ${b}:table:end -->`,
  'Updated weekly by Ines.',
  '',
].join('\n');

const formFile = (b: Brand): string => [
  '---',
  `${b}: form`,
  'version: 1',
  'id: 01JD8K3MQ8',
  'table: crm/pipeline.table.md',
  'title: Lead intake',
  'public: false',
  'fields:',
  '  - { columnId: name, label: Company, required: true, kind: text }',
  '---',
  'Tell us about the company.',
  '',
].join('\n');

const BOARD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>\n';

const boardFile = (b: Brand): string => [
  `<!-- ${b}-id: 01JD8K3MQ9 -->`,
  `<!-- ${b}-order: 3 -->`,
  `<!-- ${b}-title: ${Buffer.from('Roadmap Q3', 'utf8').toString('base64')} -->`,
  `<!-- ${b}-icon: ${Buffer.from('🗺', 'utf8').toString('base64')} -->`,
  BOARD_SVG,
].join('\n');

describe('R1: a data table file with old markers', () => {
  it('parses, and parses like its new form', () => {
    const old = parseTableFile(tableFile('folio'));
    expect(isTableParseError(old), 'the old table file did not parse').toBe(false);

    if (isTableParseError(old)) return;
    expect(old.meta.id).toBe('01JD8K3MQ7');
    expect(old.rows.map((r) => r.values)).toEqual([{ name: 'Acme renewal', stage: 'Discovery' }, { name: 'Globex upsell', stage: 'Delivery' }]);
    expect(old.head).toBe('# Pipeline\n\nDeals we track this quarter.\n');
    expect(old.tail).toBe('Updated weekly by Ines.\n');
    expect(old).toEqual(parseTableFile(tableFile('sotai')));
  });

  it('parses a file that mixes an old frontmatter with new comments, as a half-migrated page can be', () => {
    const mixed = tableFile('folio').replace('<!-- folio:table:begin -->', '<!-- sotai:table:begin -->').replace('<!-- folio:table:end -->', '<!-- sotai:table:end -->');
    expect(parseTableFile(mixed)).toEqual(parseTableFile(tableFile('sotai')));
  });
});

describe('R2: a form file with old markers', () => {
  it('parses, and parses like its new form', () => {
    const old = parseFormFile(formFile('folio'));
    expect(isFormParseError(old), 'the old form file did not parse').toBe(false);

    if (isFormParseError(old)) return;
    expect(old.title).toBe('Lead intake');
    expect(old.table).toBe('crm/pipeline.table.md');
    expect(old.fields.map((f) => f.label)).toEqual(['Company']);
    expect(old.body).toBe('Tell us about the company.\n');
    expect(old).toEqual(parseFormFile(formFile('sotai')));
  });
});

describe('R3: a board file with old header lines', () => {
  it('loads the id, order, title and icon, and keeps the svg verbatim', () => {
    const header = splitBoardHeader(boardFile('folio'));
    expect(header).toEqual({ id: '01JD8K3MQ9', order: 3, title: 'Roadmap Q3', icon: '🗺', rest: BOARD_SVG });
    expect(header).toEqual(splitBoardHeader(boardFile('sotai')));
    expect(extractBoardId(boardFile('folio'))).toBe('01JD8K3MQ9');
  });

  it('reads an old file that has only some of the header lines', () => {
    const old = `<!-- folio-id: 01JD8K3MQ9 -->\n<!-- folio-order: 7 -->\n${BOARD_SVG}`;
    expect(splitBoardHeader(old)).toEqual({ id: '01JD8K3MQ9', order: 7, title: undefined, icon: undefined, rest: BOARD_SVG });
  });
});

describe('R4: an old table attribute line keeps the table background and width', () => {
  const settings = 'layout=columns; display=full; bg=A1:blue,B2:yellow,C3:gray; w=1:30%,2:200px';

  it('reads the background and width cells of the old line', () => {
    const line = `[//]: # (folio-table: ${settings})`;
    expect(isTableAttrLine(line), 'the old line is not read as a table attribute line').toBe(true);
    const attrs = parseTableAttrLine(line);
    expect(attrs).not.toBeNull();
    expect(attrs?.bg).toEqual({ A1: 'blue', B2: 'yellow', C3: 'gray' });
    expect(attrs?.width).toEqual({ 1: '30%', 2: '200px' });
    expect(attrs).toEqual(parseTableAttrLine(`[//]: # (sotai-table: ${settings})`));
  });

  it('reads the old line with the spacing a hand edit leaves', () => {
    const attrs = parseTableAttrLine('  [//]:   #   (  folio-table:bg=A1:red;w=2:120px)  ');
    expect(attrs?.bg).toEqual({ A1: 'red' });
    expect(attrs?.width).toEqual({ 2: '120px' });
  });
});

describe('R5: no writer emits an old marker', () => {
  const OLD_WORDS = /folio/i;

  it('writes a table read from an old file with the sotai markers only', () => {
    const doc = parseTableFile(tableFile('folio'));

    if (isTableParseError(doc)) throw new Error('setup: the old table did not parse');
    const out = serializeTableFile(doc);
    expect(out).not.toMatch(OLD_WORDS);
    expect(out.startsWith('---\nsotai: table\n')).toBe(true);
    expect(out).toContain('<!-- sotai:table:begin -->');
    expect(out).toContain('<!-- sotai:table:end -->');
    expect(parseTableFile(out)).toEqual(doc);
  });

  it('writes a form read from an old file with the sotai marker only', () => {
    const doc = parseFormFile(formFile('folio'));

    if (isFormParseError(doc)) throw new Error('setup: the old form did not parse');
    const out = serializeFormFile(doc);
    expect(out).not.toMatch(OLD_WORDS);
    expect(out.startsWith('---\nsotai: form\n')).toBe(true);
    expect(parseFormFile(out)).toEqual(doc);
  });

  it('writes the header of a board read from an old file with the sotai lines only', () => {
    const header = splitBoardHeader(boardFile('folio'));
    const withHeader = withBoardHeader(header.rest, header.id as string, header.order, header.title, header.icon);
    const withId = withBoardId(boardFile('folio'), '01JD8K3MQ9');

    for (const out of [withHeader, withId]) {
      expect(out).not.toMatch(OLD_WORDS);
      expect(out.startsWith('<!-- sotai-id: 01JD8K3MQ9 -->\n')).toBe(true);
    }

    expect(splitBoardHeader(withHeader)).toEqual(header);
  });

  it('writes the table attribute line read from an old line with the sotai word', () => {
    const attrs = parseTableAttrLine('[//]: # (folio-table: bg=A1:blue; w=1:200px)');

    if (!attrs) throw new Error('setup: the old line did not parse');
    const out = formatTableAttrLine(attrs);
    expect(out).toBe('[//]: # (sotai-table: bg=A1:blue; w=1:200px)');
  });
});
