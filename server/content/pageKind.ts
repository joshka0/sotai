import type { PageKind } from '../../shared/contracts.js';
import { officeFormat } from '../../shared/contracts.js';

export function pageFileKind(name: string): PageKind | undefined {
  const lower = name.toLowerCase();

  if (lower.endsWith('.table.md')) return 'table';

  if (lower.endsWith('.form.md')) return 'form';

  if (lower.endsWith('.excalidraw.svg')) return 'board';

  if (lower.endsWith('.pdf')) return 'pdf';

  if (officeFormat(lower)) return 'office';

  if (lower.endsWith('.base')) return 'base';

  if (lower.endsWith('.md')) return 'doc';

  return undefined;
}
