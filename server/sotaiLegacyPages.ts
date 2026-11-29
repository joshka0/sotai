/**
 * The pages of a database from before the Folio to Sotai rename, for the tests of server/sotaiDataMigration.ts.
 * `b` is the marker word; text that quotes the old syntax keeps the old word in both forms, so the expected text of a
 * page is written from the same template as its old text.
 */
import * as Y from 'yjs';
import { isTableParseError, parseTableFile } from '../shared/tables/codec.js';
import { seedTableYDoc } from './collab.js';

export const MARKER_ROW = 'data:sotai-markers';

export type Brand = 'folio' | 'sotai';

// ---------------------------------------------------------------------------------------------------------------
// The pages. `b` is the marker word; text that quotes the old syntax keeps the old word in both forms.
// ---------------------------------------------------------------------------------------------------------------

export const QUOTED = [
  'Old syntax, quoted for the team: the folio-table line, `<td class="folio-bg-blue">` and "my folio: table".',
  '',
  '```html',
  '<!-- folio:table:begin -->',
  '<span class="folio-status">Open</span>',
  '```',
  '',
].join('\n');

export const q3 = (b: Brand, item = 'Launch'): string => [
  '---', 'id: q3plan01', 'tags: [planning]', '---',
  '# Q3 plan', '',
  'Roadmap for the quarter. See [Clean notes](clean.md) and [[intake]].', '',
  '| Item | Owner |', '| --- | --- |', `| ${item} | Ines |`, '',
  `[//]: # (${b}-table: bg=A1:blue; w=1:200px)`, '',
  `<table data-${b}-raw-table="1"><tr><td class="${b}-bg-yellow">Risk</td><td><span class="${b}-status ${b}-status--green">Done</span></td></tr></table>`, '',
  `<!-- ${b}-id: 01JD8K3MQ7 -->`, '',
  QUOTED,
].join('\n');

export const CLEAN = '---\nid: clean001\n---\n# Clean notes\n\nNothing from the old product here. Back to [the plan](q3-plan.md).\n';

export const HOWTO = [
  '---', 'id: howto001', '---',
  '# Moving from the old markers', '',
  'The old table syntax used a folio-table line. A page said `folio: table` in its frontmatter.', '',
  '```yaml', '---', 'folio: table', '---', '<!-- folio:table:begin -->', '<td class="folio-bg-blue">x</td>', '```', '',
  'Inline: `[//]: # (folio-table: bg=A1:blue)`.', '',
].join('\n');

export const noRoom = (b: Brand): string => `---\nid: noroom01\n---\n# Status board\n\n<span class="${b}-status">Open</span> items remain.\n`;

export const PIPELINE_HEAD = (b: Brand): string => `# Pipeline\n\n<span class="${b}-status">Open</span> deals.\n`;

export const PIPELINE_TAIL = (b: Brand): string => `[//]: # (${b}-table: bg=A1:blue)\nSee \`<td class="folio-bg-blue">\`.\n`;

export const tableFile = (b: Brand, id: string, title: string): string => [
  '---', `${b}: table`, 'version: 1', `id: ${id}`,
  'columns:', '  - { id: name, name: Name, type: text }', '  - { id: stage, name: Stage, type: select, options: [{ value: Discovery, color: blue }, { value: Delivery, color: green }] }',
  'views: []', 'options: { rowIds: column }', '---',
  title === 'Pipeline' ? PIPELINE_HEAD(b).trimEnd() : `# ${title}`,
  `<!-- ${b}:table:begin -->`, '', '| Name | Stage | id |', '| --- | --- | --- |', '| Acme renewal | Discovery | r1 |', '| Globex upsell | Delivery | r2 |', '', `<!-- ${b}:table:end -->`,
  title === 'Pipeline' ? PIPELINE_TAIL(b).trimEnd() : 'Archived by Ines.', '',
].join('\n');

export const intake = (b: Brand): string => [
  '---', `${b}: form`, 'version: 1', 'id: intake001', 'table: crm/pipeline.table.md', 'title: Lead intake', 'public: false',
  'fields:', '  - { columnId: name, label: Company, required: true, kind: text }', '---', 'Tell us about the company.', '',
].join('\n');

export const BOARD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>\n';

export const b64 = (s: string): string => Buffer.from(s, 'utf8').toString('base64');

export const board = (b: Brand): string => `<!-- ${b}-id: board0001 -->\n<!-- ${b}-order: 3 -->\n<!-- ${b}-title: ${b64('Roadmap Q3')} -->\n<!-- ${b}-icon: ${b64('🗺')} -->\n${BOARD_SVG}`;

export const boardProps = (b: Brand): string => `owner: Ines Duarte\nsummary: '<span class="${b}-status">Active</span> board'\nnote: "the folio-table line"\n`;

export const docYdoc = (text: string): Uint8Array => {
  const doc = new Y.Doc();
  doc.getText('content').insert(0, text);
  const state = Y.encodeStateAsUpdate(doc);
  doc.destroy();

  return state;
};

export const ydocText = (state: Uint8Array | Buffer | null): string | null => {
  if (!state) return null;
  const doc = new Y.Doc();
  Y.applyUpdate(doc, new Uint8Array(state));
  const text = doc.getText('content').toString();
  doc.destroy();

  return text;
};

export const pipelineYdoc = (b: Brand): Uint8Array => {
  const parsed = parseTableFile(tableFile('folio', 'pipeline01', 'Pipeline'));

  if (isTableParseError(parsed)) throw new Error('setup: the pipeline table did not parse');
  const doc = new Y.Doc();
  seedTableYDoc(doc, { ...parsed, head: PIPELINE_HEAD(b), tail: PIPELINE_TAIL(b) });
  const state = Y.encodeStateAsUpdate(doc);
  doc.destroy();

  return state;
};

export interface PageSpec {
  key: string;
  id: string;
  path: string;
  old: string;
  expected: string;
  oldProps?: string;
  expectedProps?: string;
  oldYdoc: Uint8Array | null;
  /** Older revisions: [rev, old body, expected body]. */
  versions: Array<[number, string, string]>;
  /** The page is in the trash. */
  trashed?: boolean;
  /** The pages that carry an old marker not quoted. */
  changes: boolean;
}

export const PAGES: PageSpec[] = [
  { key: 'q3', id: 'q3plan01', path: 'docs/q3-plan.md', old: q3('folio'), expected: q3('sotai'), oldYdoc: docYdoc(q3('folio')), changes: true,
    versions: [[1, q3('folio', 'Prototype'), q3('sotai', 'Prototype')], [2, q3('folio', 'Pilot'), q3('sotai', 'Pilot')]] },
  { key: 'clean', id: 'clean001', path: 'docs/clean.md', old: CLEAN, expected: CLEAN, oldYdoc: docYdoc(CLEAN), changes: false, versions: [[1, CLEAN, CLEAN]] },
  { key: 'howto', id: 'howto001', path: 'docs/migration-howto.md', old: HOWTO, expected: HOWTO, oldYdoc: docYdoc(HOWTO), changes: false, versions: [[1, HOWTO, HOWTO]] },
  { key: 'noroom', id: 'noroom01', path: 'docs/no-room.md', old: noRoom('folio'), expected: noRoom('sotai'), oldYdoc: null, changes: true, versions: [[1, noRoom('folio'), noRoom('sotai')]] },
  { key: 'pipeline', id: 'pipeline01', path: 'crm/pipeline.table.md', old: tableFile('folio', 'pipeline01', 'Pipeline'), expected: tableFile('sotai', 'pipeline01', 'Pipeline'), oldYdoc: pipelineYdoc('folio'), changes: true,
    versions: [[1, tableFile('folio', 'pipeline01', 'Pipeline'), tableFile('sotai', 'pipeline01', 'Pipeline')]] },
  { key: 'intake', id: 'intake001', path: 'crm/intake.form.md', old: intake('folio'), expected: intake('sotai'), oldYdoc: null, changes: true, versions: [[1, intake('folio'), intake('sotai')]] },
  { key: 'board', id: 'board0001', path: 'boards/roadmap.excalidraw.svg', old: board('folio'), expected: board('sotai'), oldProps: boardProps('folio'), expectedProps: boardProps('sotai'), oldYdoc: null, changes: true,
    versions: [[1, board('folio'), board('sotai')]] },
  { key: 'archive', id: 'archive01', path: 'crm/archive.table.md', old: tableFile('folio', 'archive01', 'Archive'), expected: tableFile('sotai', 'archive01', 'Archive'), oldYdoc: null, trashed: true, changes: true,
    versions: [[1, tableFile('folio', 'archive01', 'Archive'), tableFile('sotai', 'archive01', 'Archive')]] },
];

export const page = (key: string): PageSpec => PAGES.find((p) => p.key === key) as PageSpec;

export const IDS = PAGES.map((p) => p.id);

export const INDEXED_IDS = PAGES.filter((p) => !p.trashed).map((p) => p.id);
