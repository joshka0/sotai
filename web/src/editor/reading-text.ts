/**
 * The DOM half of comment marks in Reading mode (reading-anchors.ts is the text half):
 * the rendered prose as one string, and a Range for an offset span of it.
 * Read-only: nothing here changes the DOM.
 */

/** Text that is interface, not page text: the selection's Comment button, scripts, styles. */
const IGNORED = 'button, script, style, noscript';

export interface RenderedText {
  /** The text nodes' data, concatenated. */
  text: string;
  nodes: readonly Text[];
  /** `starts[i]` is the offset of `nodes[i]` in `text`. */
  starts: readonly number[];
}

export function collectRenderedText(container: HTMLElement): RenderedText {
  const nodes: Text[] = [];
  const starts: number[] = [];
  let text = '';

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest(IGNORED) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const data = (node as Text).data;

    if (data.length === 0) continue;
    nodes.push(node as Text);
    starts.push(text.length);
    text += data;
  }

  return { text, nodes, starts };
}

/** The index of the node that holds `offset`; with `end`, a boundary between two nodes belongs to the earlier one. */
function nodeAt(rendered: RenderedText, offset: number, end: boolean): number {
  let low = 0;
  let high = rendered.nodes.length - 1;

  while (low < high) {
    const mid = (low + high + 1) >> 1;
    const start = rendered.starts[mid];

    if (end ? start < offset : start <= offset) low = mid;
    else high = mid - 1;
  }

  return low;
}

/** A Range over `[from, to)` of the rendered text, or null when the span is empty or outside it. */
export function rangeForOffsets(rendered: RenderedText, from: number, to: number): Range | null {
  if (rendered.nodes.length === 0 || from < 0 || to <= from || to > rendered.text.length) return null;
  const first = nodeAt(rendered, from, false);
  const last = nodeAt(rendered, to, true);
  const range = document.createRange();
  range.setStart(rendered.nodes[first], from - rendered.starts[first]);
  range.setEnd(rendered.nodes[last], to - rendered.starts[last]);

  return range;
}
