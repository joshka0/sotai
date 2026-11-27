/**
 * Helpers shared by the trash restore paths: the path mapping a restored item
 * uses for its saved sidecars, and the sidecar write itself.
 */
import type { PageKind } from '../../shared/contracts.js';
import * as storage from '../storage.js';
import type { TrashRow } from './service.js';

export function restoredPathMapper(row: TrashRow, destRel: string): (oldRel: string) => string | undefined {
  const orig = row.orig_path;

  if (row.kind === 'folder') {
    return (oldRel) => (oldRel === orig ? destRel : orig && oldRel.startsWith(`${orig}/`) ? `${destRel}${oldRel.slice(orig.length)}` : undefined);
  }

  const kind = row.kind as PageKind;

  const childPrefix = (rel: string): string => {
    const slash = rel.lastIndexOf('/');

    return `${slash === -1 ? '' : rel.slice(0, slash + 1)}${storage.relPathStem(rel, kind)}/`;
  };

  const from = childPrefix(orig);
  const to = childPrefix(destRel);

  return (oldRel) => (oldRel === orig ? destRel : oldRel.startsWith(from) ? `${to}${oldRel.slice(from.length)}` : undefined);
}

