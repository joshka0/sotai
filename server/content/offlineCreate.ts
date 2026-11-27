/** An offline create's Yjs state, decoded from the client's base64 update. */
import * as Y from 'yjs';
import type { PageKind } from '../../shared/contracts.js';
import { badRequest } from '../errors.js';
import { yEngineFor } from './yjsEngine.js';
import { boardSceneFromYDoc } from '../collab.js';
import { renderSceneSvg } from '../confluenceWhiteboard.js';
import type { ExcalidrawScene } from '../confluenceWhiteboard.js';

/** What `createPage` needs, plus the bytes to store as the room's snapshot. */
export interface DecodedClientState {
  /** kind 'doc': the Y.Text('content') — the markdown body, no frontmatter. */
  docBody?: string;
  /** kind 'board' with at least one element: the scene rendered as an .excalidraw.svg. Absent for a blank board (the blank starter file is right for it). */
  boardSvg?: string;
  /** The client's own update, byte for byte — apply-able to a fresh doc and identical in CRDT history to the client's. */
  snapshot: Uint8Array;
}

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Decodes a client's `ydocState` (base64 of `Y.encodeStateAsUpdate(doc)`).
 * Anything that is not a complete, well-formed Yjs update is a 400 — never a
 * 500: this is untrusted input straight off the wire, and lib0's decoders
 * throw plain RangeErrors/Errors on garbage.
 *
 * The doc is built and read through `yEngineFor` like every other doc in this
 * file (see its doc comment — static Y.* calls must go through the copy that
 * constructed the doc). Only instance methods read it afterwards, which are
 * safe for either copy.
 */
export function decodeClientState(kind: PageKind, base64: string): DecodedClientState {
  // Buffer.from(_, 'base64') never fails — it silently skips characters it does not
  // understand — so garbage has to be rejected up front, before it decodes to
  // "something".
  if (!base64 || !BASE64_RE.test(base64) || base64.length % 4 === 1) throw badRequest('ydocState is not valid base64');
  const snapshot = new Uint8Array(Buffer.from(base64, 'base64'));

  const ydoc = new Y.Doc();

  try {
    try {
      yEngineFor(ydoc).applyUpdate(ydoc, snapshot);
    } catch {
      throw badRequest('ydocState is not a valid Yjs update');
    }

    // An update that refers to operations it does not contain (truncated, or a diff
    // against a state we do not have) is applied "as far as possible" and the rest
    // parked as pending. `Y.encodeStateAsUpdate(doc)` from a whole doc never leaves any.
    if (ydoc.store.pendingStructs || ydoc.store.pendingDs) throw badRequest('ydocState is an incomplete Yjs update');

    if (kind === 'doc') return { docBody: ydoc.getText('content').toString(), snapshot };

    if (kind === 'board') {
      let scene: ExcalidrawScene;

      try {
        scene = boardSceneFromYDoc(ydoc);
      } catch {
        throw badRequest('ydocState does not hold a board');
      }

      // No elements at all (tombstones count — they are elements the room keeps): a board
      // that was created and never drawn on. The blank starter file is the right file.
      return { boardSvg: scene.elements.length > 0 ? renderSceneSvg(scene) : undefined, snapshot };
    }

    return { snapshot };
  } finally {
    ydoc.destroy();
  }
}
