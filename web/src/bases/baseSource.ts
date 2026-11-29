/**
 * The `.base` text a new base starts with. "New base" starts from a table of the pages of a folder or of the space;
 * "Save as base" starts from the filters of a search (its words cannot be filters, so they are named and dropped).
 */
import { quoteString } from '@shared/bases/expr';
import { baseConfigFromSearch } from '@shared/bases/fromSearch';
import type { BaseConfig } from '@shared/bases/types';
import { serializeBaseConfig } from '@shared/bases/writer';
import { parseSearchQuery } from '@shared/searchQuery';

/**
 * The first view of a new base: a table of name, folder, tags and last-updated, newest first, of the `.md` pages
 * (a base never lists its own file or other `.base` files), limited to `folder` when given.
 */
export function starterBaseSource(folder: string, viewName: string): string {
  const config: BaseConfig = {
    filters: { and: [...(folder ? [`file.inFolder(${quoteString(folder)})`] : []), 'file.ext == "md"'] },
    formulas: {},
    properties: {},
    summaries: {},
    views: [{ type: 'table', name: viewName, order: ['file.name', 'file.folder', 'file.tags', 'file.mtime'], sort: [{ property: 'file.mtime', direction: 'DESC' }] }],
  };

  return serializeBaseConfig(config);
}

/** What "Save as base" shows for a search: the name and folder it starts with, the file text, and what it could not keep. */
export function saveAsBaseDraft(query: string, viewName: string, defaultName: string): { name: string; folder: string; source: string; nothing: boolean; dropped: string[] } {
  const ast = parseSearchQuery(query);
  const { config, dropped } = baseConfigFromSearch(ast, viewName);

  return {
    name: [...ast.words, ...ast.tags].join(' ').slice(0, 80) || defaultName,
    folder: ast.pathPrefixes.length === 1 ? ast.pathPrefixes[0].replace(/\/+$/, '') : '',
    source: serializeBaseConfig(config),
    nothing: config.filters === undefined,
    dropped,
  };
}
