/**
 * Round 24 tests. The converter is a pure function, so the bulk of this file
 * runs offline against a SYNTHETIC whiteboard document written here — one
 * that deliberately contains every node type the prototype handles
 * (sticky / shape / text / connector+association / pathLabel / section /
 * smartLink / stamp), plus the two shapes that caused real bugs: a section
 * with ZEROED `geometry` whose real box lives in `legacyGeometry`, and a
 * connector whose endpoints must be recomputed from its anchors rather than
 * taken from the stale start/end in the export.
 *
 * No real board data lives in this repo: the real exports are not published
 * company content. The port itself was validated against them out-of-tree
 * (the produced scene is element-for-element identical to the Python
 * prototype's, same order, same appState) — what is pinned HERE is behaviour,
 * not one company's board.
 */
import { expect, it } from "vitest";
import { convertWhiteboardDocument } from "../confluenceWhiteboard.js";
import { makeDoc } from './common1.js';
import { byId } from './common2.js';



export function cases6_0():void {

  it('uses the resolved title as the label when the smartLink has no text of its own', () => {
    const rewritten = convertWhiteboardDocument(makeDoc(), {
      resolveLink: (url) => (url.includes('/pages/777/') ? '/s/space/p/01X' : undefined),
      resolveLinkLabel: (url) => (url.includes('/pages/777/') ? 'Target page' : undefined),
    });

    const map = byId(rewritten.scene);
    expect(map.get('sl-1')!.link).toBe('/s/space/p/01X');
    expect(map.get('sl-1')!.text).toContain('Target page');
    // sl-2 has its OWN text — the label must stay the author's text even if resolved.
    expect(map.get('legend-0')!.text).toContain('Another page');
  });


  it('never consults resolveLinkLabel for an unresolved link (label stays the pretty URL)', () => {
    const rewritten = convertWhiteboardDocument(makeDoc(), {
      resolveLink: () => undefined,
      resolveLinkLabel: () => 'GARBAGE',
    });

    const map = byId(rewritten.scene);
    expect(map.get('sl-1')!.text).toContain('example.atlassian.net');
  });
}
