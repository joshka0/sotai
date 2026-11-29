/**
 * Where a board view writes: the front matter key it groups by, and the one folder its base lists, if any.
 * A card move writes the key; "Add task" creates a page in the folder with the key set to the column's value.
 */
import { splitPropertyId } from './expr.js';
import { parseStatement } from './filterModel.js';
import type { BaseFilter } from './types.js';

/** The front matter key behind a property id, or null for a file field or a formula. */
export function noteKeyOf(id: string): string | null {
  const { source, name } = splitPropertyId(id);

  return source === 'note' && name !== '' ? name : null;
}

/**
 * The folder a base's top-level filter limits it to: `file.inFolder("<dir>")`, alone or in an `and` with
 * `file.ext == "md"`. Null for anything else (no folder filter, two folders, an `or`, a `not`, other conditions,
 * the space root): a page created in the folder would then not be sure to show in the base.
 */
export function singleFolderOf(filter: BaseFilter | undefined): string | null {
  const statements = typeof filter === 'string' ? [filter] : filter !== undefined && 'and' in filter ? filter.and : null;

  if (statements === null || !statements.every((statement) => typeof statement === 'string')) return null;
  const folders: string[] = [];

  for (const statement of statements as string[]) {
    const node = parseStatement(statement);

    if (node.kind !== 'rule') return null;
    const { property, op, value } = node.rule;

    if (op === 'inFolder') folders.push(value.replace(/\/+$/, ''));
    else if (!(property === 'file.ext' && op === 'is' && value === 'md')) return null;
  }

  return folders.length === 1 && folders[0] !== '' ? folders[0] : null;
}

export function boardTarget(filter: BaseFilter | undefined, groupBy: string): { key: string | null; folder: string | null } {
  return { key: noteKeyOf(groupBy), folder: singleFolderOf(filter) };
}
