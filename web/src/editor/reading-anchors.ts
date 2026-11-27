/**
 * Where a comment thread's source range is in the rendered text of Reading mode (ADR 0017).
 *
 * The inverse of `sourceRangeForSelection`: Reading mode has no source
 * positions, so the visible words of the range are searched in the source and
 * in the rendered text. The k-th match in the rendered text is the k-th match
 * in the source, where k counts the matches before the range. When the two
 * texts do not hold the same number of matches, the words are not placed
 * reliably (a repeated phrase in a hidden `%%comment%%`, in front matter, or
 * in text a rendering step adds), and the answer is null: the thread stays in
 * the panel only.
 */
import { parser } from '@lezer/markdown';
import { escapeChar, matchesOf, visiblePattern, type SourceRange } from './reading-selection';

/** The words of Markdown source as Reading mode shows them: no links' targets, brackets, tags, list or emphasis marks. */
function visibleWords(markdown: string): string[] {
  const text = markdown
    // A line's own markup: quote, heading, list item.
    .replace(/^[ \t]*(?:>[ \t]*)*(?:#{1,6}[ \t]+|[-*+][ \t]+|\d+[.)][ \t]+)?/gm, '')
    // A wiki link shows its label, or its target without a label.
    .replace(/\[\[[^\]|\n]*\|([^\]\n]*)\]\]/g, '$1')
    .replace(/\[\[([^\]\n]*)\]\]/g, '$1')
    .replace(/\]\([^)\n]*\)|\]\[[^\]\n]*\]/g, '')
    .replace(/<[^>\n]*>/g, '')
    .replace(/[[\]]/g, '')
    .replace(/\|/g, ' ')
    // Emphasis, strikethrough, highlight and code marks at the edge of a word; `snake_case` keeps its mark.
    .replace(/(?<![\p{L}\p{N}])[*_~=`]+|[*_~=`]+(?![\p{L}\p{N}])/gu, '');

  return text.split(/\s+/).filter(Boolean);
}

/** Source that Reading mode never shows as text: HTML comments, `%%comments%%`, tags with their attributes, link targets with their titles. */
const HIDDEN_SOURCE = /<!--[\s\S]*?-->|%%[\s\S]*?%%|<[^>\n]*>|\]\([^)\n]*\)/g;

function hiddenSpans(source: string): Array<{ from: number; to: number }> {
  const spans = Array.from(source.matchAll(HIDDEN_SOURCE), (match) => ({ from: match.index, to: match.index + match[0].length }));
  parser.parse(source).iterate({
    enter(node) {
      if (node.name === 'Image') {
        spans.push({ from: node.from, to: node.to });

        return false;
      }
    },
  });
  spans.sort((a, b) => a.from - b.from);
  const merged: typeof spans = [];

  for (const span of spans) {
    const previous = merged[merged.length - 1];

    if (previous && span.from <= previous.to) previous.to = Math.max(previous.to, span.to);
    else merged.push(span);
  }

  return merged;
}

/** Prepare one source/rendered pair for all threads in a measurement. */
export function createRenderedLocator(source: string, rendered: string): (range: { from: number; to: number }) => { from: number; to: number } | null {
  let hidden: SourceRange[] | undefined;
  const phrases = new Map<string, { inSource: SourceRange[]; inRendered: SourceRange[] }>();

  return ({ from, to }) => {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > source.length || from >= to) return null;
    const words = visibleWords(source.slice(from, to));

    if (words.length === 0) return null;
    const phrase = words.join(' ');
    let matches = phrases.get(phrase);

    if (!matches) {
      const spans = hidden ??= hiddenSpans(source);
      let hiddenIndex = 0;

      const inSource = matchesOf(source, visiblePattern(phrase) ?? '').filter((match) => {
        while (hiddenIndex < spans.length && spans[hiddenIndex].to <= match.from) hiddenIndex++;
        const span = spans[hiddenIndex];

        return !span || match.from < span.from;
      });

      const renderedPattern = words.map((word) => Array.from(word).map(escapeChar).join('')).join(String.raw`\s+`);
      matches = { inSource, inRendered: matchesOf(rendered, renderedPattern) };
      phrases.set(phrase, matches);
    }

    const { inSource, inRendered } = matches;

    if (inSource.length === 0 || inSource.length !== inRendered.length) return null;

    let low = 0;
    let high = inSource.length;

    while (low < high) {
      const mid = (low + high) >>> 1;

      if (inSource[mid].from < from) low = mid + 1;
      else high = mid;
    }

    const own = inSource[low];

    if (!own || own.from >= to) return null;

    return inRendered[low];
  };
}

export function locateInRendered(source: string, range: { from: number; to: number }, rendered: string): { from: number; to: number } | null {
  return createRenderedLocator(source, rendered)(range);
}
