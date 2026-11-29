/**
 * The Markdown import manifest (content ingest layers 3 and 4): one list of
 * relative paths and bytes, the same for folder and zip input. Every check runs
 * on the ORIGINAL name, before normalization can hide a traversal, and the
 * whole manifest is refused before any page is written.
 */
import { ATTACHMENT_MAX_BYTES, MARKDOWN_IMPORT_LIMITS, type ImportReasonCode } from '../../shared/contracts.js';
import { HttpError } from '../errors.js';

/** A refused import input: the HTTP status, a stable reason code and a safe message without paths or bytes. */
export class ImportInputError extends HttpError {
  constructor(status: number, readonly reasonCode: ImportReasonCode, message: string) { super(status, message, reasonCode); }
}

export const invalidInput = (reasonCode: ImportReasonCode, message: string, status = 400) => new ImportInputError(status, reasonCode, message);

export interface InputFile { path: string; bytes: Buffer }

/** What the importer does with one input file. */
export type FileRole = 'page' | 'attachment' | 'reserved' | 'unsupported';

export interface ManifestEntry { path: string; bytes: Buffer; role: FileRole }

const MARKDOWN_EXT = /\.(?:md|markdown)$/i;

const SPECIALIZED = /(?:\.table\.md|\.form\.md|\.base|\.canvas|\.excalidraw(?:\.md|\.svg)?|\.board)$/i;

const PLATFORM_FILES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);

const RESERVED_COMPONENTS = new Set(['_templates', '__macosx']);

/** Throws `invalid_path` for a name that is not a plain relative POSIX path, and `limit_exceeded` for one too long or deep. */
export function checkOriginalPath(original: string, directory = false): string {
  const bad = () => invalidInput('invalid_path', 'an input path is absolute, escapes the selected input or contains an unsafe character');

  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(original) || original.startsWith('/') || /^[A-Za-z]:/.test(original)) throw bad();

  if (/%(?:2f|5c|00)/i.test(original)) throw bad();
  const trimmed = directory && original.endsWith('/') ? original.slice(0, -1) : original;
  const segments = trimmed.split('/');

  for (const segment of segments) {
    let decoded = segment;

    try { decoded = decodeURIComponent(segment); } catch { /* a stray % is an ordinary character */ }

    if (segment === '' || segment === '.' || segment === '..' || decoded === '.' || decoded === '..') throw bad();
  }

  const path = trimmed.normalize('NFC');

  if (Buffer.byteLength(path, 'utf8') > MARKDOWN_IMPORT_LIMITS.pathBytes || segments.length > MARKDOWN_IMPORT_LIMITS.pathComponents) {
    throw invalidInput('limit_exceeded', `an input path is longer than ${MARKDOWN_IMPORT_LIMITS.pathBytes} bytes or deeper than ${MARKDOWN_IMPORT_LIMITS.pathComponents} components`);
  }

  return path;
}

/** The destination path of a source path: `.markdown` becomes `.md`. */
export function destinationPath(path: string): string {
  return MARKDOWN_EXT.test(path) ? path.replace(/\.markdown$/i, '.md').replace(/\.md$/i, '.md') : path;
}

/** The key two paths collide on: canonical, case-folded, with the `.md` mapping applied. */
function collisionKey(path: string): string {
  return destinationPath(path).toLowerCase();
}

export function roleOf(path: string): FileRole {
  const segments = path.split('/');
  const base = segments[segments.length - 1].toLowerCase();

  if (segments.some((s) => s.startsWith('.') || RESERVED_COMPONENTS.has(s.toLowerCase())) || PLATFORM_FILES.has(base)) return 'reserved';

  if (SPECIALIZED.test(base)) return 'unsupported';

  return MARKDOWN_EXT.test(base) ? 'page' : 'attachment';
}

/**
 * Checks a complete input and gives every file its role. `directories` are the
 * explicit directory entries of a zip; they count as entries and can collide.
 */
export function buildManifest(files: readonly InputFile[], directories: readonly string[] = []): ManifestEntry[] {
  const limits = MARKDOWN_IMPORT_LIMITS;

  if (files.length + directories.length > limits.entries) throw invalidInput('limit_exceeded', `the input has more than ${limits.entries} entries`);
  const entries = files.map((file) => ({ path: checkOriginalPath(file.path), bytes: file.bytes }));
  const dirs = directories.map((dir) => checkOriginalPath(dir, true));

  if (entries.some((entry) => entry.bytes.length > ATTACHMENT_MAX_BYTES)) throw invalidInput('limit_exceeded', `an input file is larger than ${ATTACHMENT_MAX_BYTES} bytes`);
  const total = entries.reduce((sum, entry) => sum + entry.bytes.length, 0);

  if (total > limits.inputBytes) throw invalidInput('limit_exceeded', `the input has more than ${limits.inputBytes} bytes`);

  const fileKeys = new Set<string>();

  for (const entry of entries) {
    const key = collisionKey(entry.path);

    if (fileKeys.has(key)) throw invalidInput('path_collision', 'two input paths name the same destination');
    fileKeys.add(key);
  }

  const dirKeys = new Set(dirs.map((dir) => dir.toLowerCase()));

  for (const entry of entries) {
    const parts = entry.path.toLowerCase().split('/');

    for (let i = 1; i < parts.length; i++) dirKeys.add(parts.slice(0, i).join('/'));
  }

  for (const key of fileKeys) if (dirKeys.has(key) || dirKeys.has(key.replace(/\.md$/, '.markdown'))) throw invalidInput('path_collision', 'an input path is both a file and a folder');

  for (const entry of entries) if (dirKeys.has(entry.path.toLowerCase())) throw invalidInput('path_collision', 'an input path is both a file and a folder');

  const manifest = entries.map((entry) => ({ ...entry, role: roleOf(entry.path) }));

  if (manifest.filter((entry) => entry.role === 'page').length > limits.pages) throw invalidInput('limit_exceeded', `the input has more than ${limits.pages} Markdown pages`);

  return manifest;
}
