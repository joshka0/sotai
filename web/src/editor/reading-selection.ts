/**
 * Maps a text selection in Reading mode back to the page's Markdown source
 * (ADR 0021). Reading mode renders HTML without source positions, so the
 * selected words are searched in the source, and inline markup may sit
 * between them: emphasis marks, code ticks, link brackets and link targets,
 * wiki-link brackets, inline HTML tags.
 *
 * The match must be unique. When the selected words occur more than once, the
 * words just before the selection (in its block) pick the occurrence. No
 * unique match gives null, and the caller falls back to a page-level thread.
 */

export interface SourceRange {
  from: number;
  to: number;
}

/** Markup that Reading mode does not show as text, between two visible words or characters.
 * One character per alternative: a run of `*` must not be two nested quantifiers. */
const HIDDEN = String.raw`(?:[*_~=\x60]|\]\([^)\n]*\)|\]\[[^\]\n]*\]|\[\[|\]\]|[\[\]]|<[^>\n]*>|\\)*`;

/** Visible whitespace: may also hide markup, list or quote marks (`-`, `1.`), a line break. */
const GAP = String.raw`(?:\s|[*_~=\x60>|#-]|\d+[.)](?=\s)|\]\([^)\n]*\)|<[^>\n]*>|\[\[|\]\]|[\[\]])+`;

export const escapeChar = (char: string) => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A pattern for the visible words, with hidden markup allowed between characters and words. */
export function visiblePattern(text: string): string | null {
  const words = text.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return null;

  return words.map((word) => Array.from(word).map(escapeChar).join(HIDDEN)).join(GAP);
}

export function matchesOf(source: string, pattern: string): SourceRange[] {
  const out: SourceRange[] = [];
  const re = new RegExp(pattern, 'gu');

  for (let match = re.exec(source); match; match = re.exec(source)) {
    if (match[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }

    out.push({ from: match.index, to: match.index + match[0].length });
  }

  return out;
}

/** The last few words of `before`, enough to tell two occurrences apart. */
function contextTail(before: string, words = 6): string {
  return before.trim().split(/\s+/).filter(Boolean).slice(-words).join(' ');
}

/**
 * The source range of the selected text, or null when it cannot be placed on
 * exactly one occurrence. `before` is the visible text in the same block
 * before the selection.
 */
export function sourceRangeForSelection(source: string, selected: string, before: string): SourceRange | null {
  const pattern = visiblePattern(selected);

  if (!pattern) return null;
  const candidates = matchesOf(source, pattern);

  if (candidates.length === 1) return candidates[0];

  if (candidates.length === 0) return null;

  const tail = contextTail(before);
  const contextPattern = tail ? visiblePattern(tail) : null;

  if (!contextPattern) return null;

  // Each occurrence whose preceding source ends with the context words.
  const withContext = candidates.filter((range) => {
    const head = source.slice(Math.max(0, range.from - 4 * tail.length - 64), range.from);

    return new RegExp(`${contextPattern}(?:${GAP})?$`, 'u').test(head);
  });

  return withContext.length === 1 ? withContext[0] : null;
}
