/**
 * A sidecar's text (`.folio/<path>.props.yaml`) as a front matter block and as
 * a mapping. Pure, so the index derivation worker (indexV2/deriveWorker.ts)
 * can load it; propsSidecar.ts reads and writes the sidecars.
 */
import { readFrontmatterBlock } from './frontmatter.js';

/** A line YAML would read as a document marker: the text cannot be wrapped as a front matter block. */
const DOCUMENT_MARKER_RE = /^(?:---|\.\.\.)[ \t]*\r?$/m;

/** The sidecar text as a front matter block (`---` lines around it), for the front matter editors. */
export function wrapSidecar(text: string): string {
  const body = text === '' || text.endsWith('\n') ? text : `${text}\n`;

  return `---\n${body}---\n`;
}

/** wrapSidecar undone. */
export function unwrapSidecar(raw: string): string {
  if (raw === '') return '';
  const open = /^---[ \t]*\r?\n/.exec(raw);
  const close = /(?:^|\n)---[ \t]*\r?\n?$/.exec(raw);

  if (!open || !close) throw new Error('internal: sidecar edit lost its delimiters');

  return raw.slice(open[0].length, close.index + (close[0].startsWith('\n') ? 1 : 0));
}

export interface SidecarData {
  /** The mapping ({} for an empty or missing file, and for one that cannot be read). */
  data: Record<string, unknown>;
  parseable: boolean;
}

/** The sidecar text as a mapping. Not a YAML mapping (a list, a scalar, a second document) -> unparseable. */
export function parseSidecar(text: string | null): SidecarData {
  if (text === null || text.trim() === '') return { data: {}, parseable: true };

  if (DOCUMENT_MARKER_RE.test(text)) return { data: {}, parseable: false };
  const block = readFrontmatterBlock(wrapSidecar(text));

  if (!block.parseable) return { data: {}, parseable: false };
  const data = block.data as unknown;

  if (!data || typeof data !== 'object' || Array.isArray(data)) return { data: {}, parseable: false };

  return { data: data as Record<string, unknown>, parseable: true };
}
