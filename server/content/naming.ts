/** File-name and title helpers shared by page creation and copies. */
import * as path from 'node:path';
import { translitSlug } from '../translit.js';
import type { PageKind } from '../../shared/contracts.js';
import { badRequest } from '../errors.js';
import { FILE_STEM_FORBIDDEN_RE, FILE_STEM_MAX_BYTES, relPathStem } from '../storage.js';

/**
 * Round 1 used this to preserve casing/spacing in a board's filename (which
 * doubles as its title). Round 2's translitSlug() now names every NEW page/
 * board/space instead, so this is only still needed for uploaded asset
 * filenames below, where keeping the original name readable is what you want.
 */
export function sanitizeFilenameStem(input: string): string {
  const illegalChars = ['\\', '/', ':', '*', '?', '"', '<', '>', '|'];
  let base = input.trim();

  for (const ch of illegalChars) base = base.split(ch).join('');
  base = base.replace(/\s+/g, ' ').trim();

  return base || `Board ${Date.now().toString(36)}`;
}

export function sanitizeAssetFilename(original: string): string {
  const ext = path.extname(original).replace(/[^a-zA-Z0-9.]/g, '');
  const stemRaw = path.basename(original, path.extname(original));
  const stem = sanitizeFilenameStem(stemRaw).replace(/\s+/g, '-');

  return `${stem || 'asset'}${ext}`;
}

/**
 * `fileStem` of POST /api/pages (wave 2, Obsidian): the exact file name of a new doc without `.md`, so that
 * `[[Note]]` resolves to the file "Create page “Note”" just made. Trimmed, a trailing `.md` dropped; refused
 * when it is empty, starts with a dot, holds a character a link cannot carry, or would make the scan take the
 * file for a data table / form (`x.table.md`, `x.form.md`).
 */
export function normalizeFileStem(raw: string): string {
  let stem = raw.trim();

  if (!stem) throw badRequest('fileStem must not be empty');

  if (stem.startsWith('.')) throw badRequest('fileStem must not start with a dot');
  stem = stem.replace(/\.md$/i, '').trim();

  if (!stem) throw badRequest('fileStem must not be empty');

  if (FILE_STEM_FORBIDDEN_RE.test(stem)) throw badRequest('fileStem must not contain / \\ # | ^ : [ ] % or control characters');

  if (/\.(table|form)$/i.test(stem)) throw badRequest('fileStem must not end with .table or .form');

  if (Buffer.byteLength(stem, 'utf8') > FILE_STEM_MAX_BYTES) throw badRequest('fileStem is too long');

  return stem;
}

/** A new base's file name: the title as Obsidian would name it (letters of any script kept), else its slug. */
export function baseFileStem(title: string): string {
  try {
    const stem = normalizeFileStem(title);

    return /\.base$/i.test(stem) ? stem.slice(0, -'.base'.length) || translitSlug(title) : stem;
  } catch {
    return translitSlug(title);
  }
}

/**
 * What a COPY of `entry` should be named after, before translit/uniquing. The
 * title for everything that has a real one — and the path stem for a file page
 * (pdf/docx/xlsx/pptx), whose title now carries the extension (titleFallback):
 * slugging that would give `offer-pptx.pptx`.
 */
export function copyStemFor(entry: { title: string; relPath: string; kind: PageKind }): string {
  return entry.kind === 'pdf' || entry.kind === 'office' || entry.kind === 'artifact' ? relPathStem(entry.relPath, entry.kind) : entry.title;
}