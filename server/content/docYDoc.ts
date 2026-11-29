/**
 * The doc-kind Yjs helpers a body write needs when no live room is open: a full
 * replace (REST PUT, MCP `sotai_update_page`, restore) applies its diff to the
 * committed snapshot, so a room that opens later cannot bring back text the
 * replace removed (rule 13). This lives apart from `collab.ts` so `storage.ts`
 * can use it without a module cycle; `yEngineFor`'s two-instance dispatch is
 * copied from collab.ts for the same reason.
 */
import { createRequire } from 'node:module';
import * as Y from 'yjs';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const YCjs = createRequire(import.meta.url)('yjs') as typeof Y;

/** Picks whichever loaded Yjs instance constructed `doc` (see collab.ts's yEngineFor). */
function engineFor(doc: Y.Doc): typeof Y {
  return doc instanceof YCjs.Doc ? YCjs : Y;
}

/** A room's text never holds a carriage return (see collab.ts's normalizeEol). */
export function normalizeDocEol(text: string): string {
  return text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text;
}

/** A doc's committed Yjs text replaced with `markdown`, as a new snapshot. */
export function replaceDocText(existing: Uint8Array | null, markdown: string): Uint8Array {
  const doc = new Y.Doc();

  try {
    if (existing) engineFor(doc).applyUpdate(doc, existing);
    const ytext = doc.getText('content');
    const text = normalizeDocEol(markdown);
    doc.transact(() => {
      ytext.delete(0, ytext.length);
      ytext.insert(0, text);
    });

    return engineFor(doc).encodeStateAsUpdate(doc);
  } finally {
    doc.destroy();
  }
}

/** True when a doc's committed Yjs text already equals `markdown` (line endings aside). */
export function docYDocHasText(existing: Uint8Array | null, markdown: string): boolean {
  if (!existing) return normalizeDocEol(markdown) === '';
  const doc = new Y.Doc();

  try {
    engineFor(doc).applyUpdate(doc, existing);

    return doc.getText('content').toString() === normalizeDocEol(markdown);
  } finally {
    doc.destroy();
  }
}
