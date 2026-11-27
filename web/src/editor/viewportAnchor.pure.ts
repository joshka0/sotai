const MIN_ANCHOR_LENGTH = 8;

const WORD = /[\p{L}\p{N}]/u;

/** True when `inner` occurs in `outer` as whole words: "Section 4" is not in "Section 40". */
function holdsWholeWords(outer: string, inner: string): boolean {
  for (let at = outer.indexOf(inner); at !== -1; at = outer.indexOf(inner, at + 1)) {
    const before = outer[at - 1];
    const after = outer[at + inner.length];

    if ((before === undefined || !WORD.test(before)) && (after === undefined || !WORD.test(after))) return true;
  }

  return false;
}

/**
 * The block that holds the reading position after a mode switch. Reading and Live show one block with different text
 * around it (a `##` marker, a paragraph split over lines), so a match may contain the anchor or sit inside it.
 */
export function pickAnchor<T extends { text: string }>(candidates: ReadonlyArray<T>, anchor: string): T | undefined {
  const matches = candidates.filter(({ text }) => text.length >= MIN_ANCHOR_LENGTH && (holdsWholeWords(text, anchor) || holdsWholeWords(anchor, text)));

  return [...matches].sort((a, b) => Math.abs(a.text.length - anchor.length) - Math.abs(b.text.length - anchor.length))[0];
}
