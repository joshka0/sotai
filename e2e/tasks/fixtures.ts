// Shared fixtures of the tasks gate: a space with its person key declared, and the `.base` text of a board.
import assert from 'node:assert/strict';
import { type World, marker } from './client.ts';

export const as = (p: { cookie: string }) => ({ cookie: p.cookie });

export const quiet = (ms = 1500) => new Promise((resolve) => setTimeout(resolve, ms));

export const sorted = <T>(items: T[]) => [...items].sort();

/** A new space whose `.folio/properties.json` declares `assignee` (and `owners`) as person keys. */
export async function workspace(w: World, label = 'Roadmap') {
  const space = await w.space(label);
  await w.declare(space, { assignee: 'person', owners: 'person' });

  return space;
}

/** The `.base` text of a board over the pages of `Tasks/`. */
export function boardYaml(options: { groupBy?: string; direction?: 'ASC' | 'DESC'; columns?: string } = {}) {
  return [
    'filters:',
    '  and:',
    '    - \'file.inFolder("Tasks")\'',
    'views:',
    '  - type: board',
    '    name: Board',
    '    groupBy:',
    `      property: ${options.groupBy ?? 'note.state'}`,
    `      direction: ${options.direction ?? 'ASC'}`,
    ...(options.columns ? [`    columns: ${options.columns}`] : []),
    '    order:',
    '      - file.name',
    '      - note.assignee',
    '',
  ].join('\n');
}

/** Replaces the body of a page, as the editor's save does. */
export async function setBody(w: World, page: string, markdown: string, cookie: string) {
  w.ok(await w.setup(`/api/pages/${page}`, 'PUT', { markdown }, { cookie }), 'write page body');
}

/** The text of a stored page after its front matter block. */
export function bodyOf(stored: string) {
  return stored.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '');
}

/** The pages of a space folder as stored: id, path and title. */
export async function pagesIn(w: World, space: { slug: string }, folder: string) {
  const { rows } = await w.pool.query('SELECT id, path, title FROM pages_index WHERE space_slug = $1 AND path LIKE $2 ORDER BY path', [space.slug, `${folder}/%`]);

  return rows as Array<{ id: string; path: string; title: string }>;
}

export async function expectState(w: World, page: string, state: string | undefined, label: string) {
  assert.equal((await w.frontMatter(page)).state, state, label);
}

export const NONE = '(no value)';

export const shape = (board: Array<{ label: string; titles: string[] }>) => board.map((c) => [c.label, sorted(c.titles)] as const);

/** A space with a board over `Tasks/`, and the task pages given as title -> properties. */
export async function boardFixture(w: World, tasks: Record<string, Record<string, unknown>>, yamlText = boardYaml()) {
  const space = await workspace(w);
  const ids: Record<string, string> = {};

  for (const [title, props] of Object.entries(tasks)) ids[title] = await w.task(space, title, props);
  const base = await w.makeBase(space, `Board ${marker('b')}`, yamlText);

  return { space, ids, base };
}
