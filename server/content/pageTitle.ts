/** A page title derived from its file name (kinds whose title is not in the body). */
import * as path from 'node:path';
import type { PageKind } from '../../shared/contracts.js';

export function titleFallback(relPath: string, kind: PageKind): string {
  const base = path.basename(relPath);

  if (kind === 'board') return base.slice(0, -'.excalidraw.svg'.length);

  // `.table.md` must be stripped whole (round 26) — slicing only '.md' off a
  // table file's basename would leave a bogus ".table" suffix on the title.
  if (kind === 'table') return base.slice(0, -'.table.md'.length);

  // Same whole-suffix rule, round FORMS: `<slug>.form.md`.
  if (kind === 'form') return base.slice(0, -'.form.md'.length);

  // A FILE page (pdf/docx/xlsx/pptx) keeps its EXTENSION in the title — the
  // whole basename, not the stem (owner, 16.09: the same offer exported as
  // .pptx and .pdf sat in the tree as two identical-looking rows). Markdown,
  // boards and tables deliberately keep their stem: there the extension is
  // Sotai's own storage detail, while here the file IS the page and its
  // format is what the reader needs to tell two rows apart.
  if (kind === 'pdf' || kind === 'office' || kind === 'artifact') return base;

  // A canvas keeps its stem, like Obsidian's file list (the tree icon tells it apart from a note of the same name).
  // An Obsidian base keeps its stem, as Obsidian names it.
  if (kind === 'base') return base.slice(0, -'.base'.length);

  return base.slice(0, -'.md'.length);
}
