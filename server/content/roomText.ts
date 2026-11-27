/** Normalization of a room's text (a doc room never holds a carriage return). */
import type * as Y from 'yjs';

/**
 * A doc room's text never holds a carriage return. CodeMirror normalizes
 * "\r\n" to "\n" in every editor, so a "\r" in the Y.Text puts each editor's
 * positions out of step with the document from that character on: remote
 * edits land in the wrong place, and the editor's own consistency repair
 * (web/src/editor/collab-sync.ts) then rewrites the span — with two clients at
 * once, that doubled the page (review of 54d4e76). Every path that puts text
 * into a doc room goes through this.
 */
export function normalizeEol(text: string): string {
  return text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text;
}

/**
 * Removes every "\r" a room already holds (a snapshot stored before
 * normalizeEol existed) — one character at a time, as ordinary deletes, never
 * a whole-text replace: a client reconnecting with the old characters merges
 * these like any concurrent edit (deleting the same character twice is a no-op).
 * A lone "\r" becomes "\n", the way an editor reads it.
 */
export function stripCarriageReturns(ytext: Y.Text): void {
  const text = ytext.toString();

  if (!text.includes('\r')) return;
  ytext.doc!.transact(() => {
    for (let i = text.length - 1; i >= 0; i--) {
      if (text[i] !== '\r') continue;
      ytext.delete(i, 1);

      if (text[i + 1] !== '\n') ytext.insert(i, '\n');
    }
  });
}


/**
 * Makes `ytext` hold `next` by changing only the span between the common start and the common end of the two
 * texts. A whole-text delete and insert would give every character a new Yjs identity, and everything anchored
 * to the old ones (comment threads, a client's cursor) would lose its place even when the text did not change.
 * Equal texts change nothing.
 */
export function replaceYText(ytext: Y.Text, next: string): void {
  const current = ytext.toString();

  if (current === next) return;
  const limit = Math.min(current.length, next.length);
  let start = 0;

  while (start < limit && current[start] === next[start]) start++;

  // Do not cut inside a surrogate pair.
  if (start > 0 && /[\ud800-\udbff]/.test(current[start - 1])) start--;
  let end = 0;

  while (end < limit - start && current[current.length - 1 - end] === next[next.length - 1 - end]) end++;

  if (end > 0 && /[\udc00-\udfff]/.test(current[current.length - end])) end--;

  const apply = () => {
    ytext.delete(start, current.length - start - end);
    ytext.insert(start, next.slice(start, next.length - end));
  };

  if (ytext.doc) ytext.doc.transact(apply);
  else apply();
}
