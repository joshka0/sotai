import { uniqueColumnId } from './core';

/** A formula's name for a sheet. It starts with a letter, and a page rename does not change it. */
export function sheetAlias(title: string, known: Readonly<Record<string, string>>): string {
  const used = new Set(Object.keys(known));
  const id = uniqueColumnId(title, used.size, used);

  return /^[a-z]/.test(id) ? id : `s_${id}`.slice(0, 32);
}
