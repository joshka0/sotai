/** Picks the loaded Yjs instance that constructed a doc (see the old collab.ts note). */
import { createRequire } from 'node:module';
import * as Y from 'yjs';

const require = createRequire(import.meta.url);

// eslint-disable-next-line @typescript-eslint/no-var-requires
export const YCjs = require('yjs') as typeof Y;

/**
 * Picks whichever of the two loaded Yjs module instances actually
 * constructed `ydoc`, so a static Y.* call on it always dispatches through
 * matching classes — needed because bindState/storeSnapshot are legitimately
 * called with either "flavor" of doc depending on the caller: production
 * docs are always WSSharedDoc (CJS, via ensureDocSeeded → getYDoc), but
 * tests that exercise bindState's content logic directly and cheaply —
 * without spinning up a real WS server — construct a plain `new Y.Doc()`
 * from this file's own ESM import instead (see gitNative.test.ts's "THE
 * DOUBLING fix" suite). Both are legitimate callers; this dispatches
 * correctly for either rather than assuming one.
 */
export function yEngineFor(ydoc: Y.Doc): typeof Y {
  return ydoc instanceof YCjs.Doc ? YCjs : Y;
}
