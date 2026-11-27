/**
 * The text helpers a page's index derives from its body: the title from the
 * first H1, and Sotai's own key values. Pure, with no server module behind
 * it, so the index derivation worker (indexV2/deriveWorker.ts) can load it.
 */
import type { PageStatus } from '../../shared/contracts.js';
import { inlineMarkdownToPlainText } from '../../shared/inlineText.js';

const isBlank = (c: string | undefined): boolean => c === ' ' || c === '\t';

/**
 * The title of an ATX H1 line (`#`, one space or tab, the text, an optional closing `#` run), trimmed; '' when the
 * line is not one. One pass over the line: a heading regex with overlapping whitespace runs backtracks on long runs
 * of spaces. A CRLF file's lines keep their "\r" here (bodies are split on "\n"), and `# Title\r` read as no
 * heading at all once — the page was titled by its file name until an open normalized the text.
 */
export function h1Title(line: string): string {
  if (line[0] !== '#' || !isBlank(line[1])) return '';
  let start = 1;

  while (isBlank(line[start])) start++;
  let end = line.length;

  if (line[end - 1] === '\r') end--;

  // The closing run `[ \t]*#*[ \t]*`, taken from the right; the text keeps at least one character.
  while (end - start > 1 && isBlank(line[end - 1])) end--;

  while (end - start > 1 && line[end - 1] === '#') end--;

  while (end - start > 1 && isBlank(line[end - 1])) end--;

  if (end <= start) return '';
  const text = line.slice(start, end);

  // A line terminator inside the text ("\r", U+2028, U+2029) makes the line no heading, as `.` in the old regex did.
  return /[\r\u2028\u2029]/.test(text) ? '' : text.trim();
}

const FENCE_RE = /^(```+|~~~+)/;

/** Line index of the first true ATX H1 (single '#'), skipping fenced code blocks. -1 if none. */
function findH1LineIndex(lines: string[]): number {
  let inFence = false;
  let fenceMarker = '';

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const fenceMatch = FENCE_RE.exec(trimmed);

    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1][0];
      } else if (trimmed.startsWith(fenceMarker)) {
        inFence = false;
      }

      continue;
    }

    if (inFence) continue;

    if (h1Title(lines[i])) return i;
  }

  return -1;
}

/**
 * The page title: the first H1, as plain text. The heading's markdown is
 * resolved (`# ==Q4=={.green} **goals**` is "Q4 goals", `:status[x]` is "x",
 * `[a](u)` is "a"; shared/inlineText.ts), so the tree, tabs, search and the
 * space name show words instead of syntax — the file itself keeps the markup
 * and `replaceFirstH1` still writes whatever title it is given. A title with
 * no markup character is returned untouched.
 */
export function extractH1(body: string): string | null {
  const lines = body.split('\n');
  const idx = findH1LineIndex(lines);

  return idx === -1 ? null : inlineMarkdownToPlainText(h1Title(lines[idx]));
}

/** Rewrites the first H1 in place; prepends one if the body has none. Pure — reused by collab.ts. */
export function replaceFirstH1(body: string, newTitle: string): string {
  const clean = newTitle.trim();
  const lines = body.split('\n');
  const idx = findH1LineIndex(lines);

  if (idx === -1) return `# ${clean}\n\n${body}`;
  lines[idx] = `# ${clean}`;

  return lines.join('\n');
}

/**
 * Makes sure a document body made from caller-supplied markdown names itself the
 * way the page was asked to be named. A doc's title IS its first H1 (extractH1;
 * without one the title falls back to the file's slug), so markdown handed to a
 * new page without an H1 would silently retitle it to "release-notes".
 *
 *  - The first non-blank line is an H1: the body is returned untouched, even when
 *    that heading differs from `title`. The heading is the page's real title and
 *    the file name was already derived from `title`; rewriting the caller's own
 *    heading would silently change their content, whereas keeping it only makes
 *    the title in the reply differ from the argument — and the reply states it.
 *  - Anything else (no heading, a paragraph or a fenced block first, a `##`
 *    heading, an empty string): `# <title>` and a blank line are put above it, the
 *    same starter heading a blank page gets. An H1 further down the body does not
 *    count: extractH1 would otherwise let it override the requested title.
 *
 * "First non-blank line" and "is an H1" use the very same test as extractH1 (an
 * ATX `# text` line, no indentation), so the answer here and the title that ends
 * up in the index cannot disagree. `body` must already be free of front matter.
 */
export function ensureLeadingTitle(body: string, title: string): string {
  const rest = body.replace(/^(?:[ \t]*\r?\n)+/, '');
  const firstLine = rest.split('\n', 1)[0];

  if (h1Title(firstLine)) return body;
  const heading = `# ${title.trim()}`;

  return rest.trim() === '' ? `${heading}\n` : `${heading}\n\n${rest}`;
}


export function numericOrder(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function validStatus(v: unknown): PageStatus | undefined {
  return v === 'draft' || v === 'published' || v === 'archived' ? v : undefined;
}

export function validStringField(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}
