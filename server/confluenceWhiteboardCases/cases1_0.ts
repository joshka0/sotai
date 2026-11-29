import { scene, warnings } from './fixture1.js';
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
import { describe, expect, it } from "vitest";
import { convertWhiteboardDocument, whiteboardDocumentToSvg } from "../confluenceWhiteboard.js";
import { els } from './fixture1.js';
import { byId, expectedChildTopLeft } from './common2.js';
import { makeDoc } from './common1.js';







export function cases1_0():void {


  it('emits one excalidraw element per convertible node and skips the ones with no visual form', () => {
    for (const id of [
      'sec-1', 'sec-2', 'sticky-1', 'shape-rect', 'shape-ellipse', 'shape-diamond', 'text-fixed', 'text-flex',
      'conn-1', 'conn-2', 'conn-3', 'conn-elbow', 'path-1', 'img-1', 'sticker-1', 'sl-1', 'stamp-1', 'stamp-2',
    ]) {
      expect(els.has(id), `expected element ${id}`).toBe(true);
    }

    // Only three types legitimately produce nothing: a comment is a discussion
    // thread, and waypoints/pathLabels are folded into their connector.
    expect(els.has('comment-1')).toBe(false);
    expect(els.has('conn-1-waypoint-1')).toBe(false);
    expect(els.has('path-waypoint-conn-3-abc')).toBe(false);
  });


  it('never drops a node type in silence — image/sticker hold their space and say so', () => {
    // The regression this exists for: 27 nodes across the owner's five boards
    // vanished with `warnings: []`, so nobody learned a picture had gone.
    const img = els.get('img-1')!;
    expect(img.type).toBe('rectangle');
    expect(img.strokeStyle).toBe('dashed'); // reads as a placeholder, not as content
    expect({ x: img.x, y: img.y, w: img.width, h: img.height }).toEqual({ x: 1300, y: 200, w: 400, h: 200 });
    expect(els.get(`t-img-1`)!.originalText).toContain('image/png');
    expect(els.get(`t-sticker-1`)!.originalText).toContain('Race-Car');
    expect(warnings.join(' ')).toContain('image ×1');
    expect(warnings.join(' ')).toContain('sticker ×1');
  });


  it('draws an unknown stampId as a neutral placeholder AND warns, rather than losing the reaction', () => {
    expect(warnings.join(' ')).toContain('unicorn-xyz');
    expect(els.get('stamp-2')!.text).toBe('⬤');

    // the ids the owner's boards actually use, all of which used to be dropped
    const known = convertWhiteboardDocument({
      nodes: ['100', 'megaphone', 'ok-face', 'question-mark', 'shocked', 'artist', 'spicy', 'success', 'error'].map((sid, i) => ({
        id: `s${i}`, type: 'stamp', stampId: sid, geometry: { position: { x: i * 60, y: 0 }, size: { x: 48, y: 48 } },
      })),
      edges: [],
    });

    expect(known.warnings).toEqual([]);
    expect(known.scene.elements.map((e) => e.text)).toEqual(['💯', '📣', '🙂', '❓', '😱', '🎨', '🌶️', '✅', '❌']);
  });


  it('warns when a palette token is unknown instead of silently painting the wrong colour', () => {
    // palette.light.gray.100 (a GRAY sticky) used to come out bright yellow.
    expect(els.get('sticky-crowded')!.backgroundColor).toBe('#F1F2F4');

    const miss = convertWhiteboardDocument({
      nodes: [{ id: 'x', type: 'sticky', color: 'palette.light.chartreuse.999', geometry: { position: { x: 0, y: 0 }, size: { x: 100, y: 100 } } }],
      edges: [],
    });

    expect(miss.warnings.join(' ')).toContain('palette.light.chartreuse.999');
  });


  describe('`position` is the element CENTRE, not its top-left corner', () => {
    /**
     * The bug behind every "the import is offset" complaint. Reading `position`
     * as a top-left shifts each element by (+w/2, +h/2): stickies are all the
     * same size so they stayed consistent WITH EACH OTHER, while sections,
     * headings and stamps drifted relative to them.
     */
    it('shifts every box by (-w/2,-h/2): a 160x120 sticky centred at (100,100) starts at (20,40)', () => {
      const sticky = els.get('sticky-1')!;
      expect({ x: sticky.x, y: sticky.y }).toEqual({ x: 20, y: 40 });
      expect({ w: sticky.width, h: sticky.height }).toEqual({ w: 160, h: 120 });
      // a 48x48 stamp centred at (324,524)
      expect(els.get('stamp-1')!.x + els.get('stamp-1')!.width / 2).toBeCloseTo(324, 3);
    });

    it('honours the export\'s own rule: child.position = host.position - host.size/2 + offset', () => {
      const host = { position: { x: 200, y: 150 }, size: { x: 400, y: 300 } }; // sec-1
      expect({ x: els.get('sticky-1')!.x, y: els.get('sticky-1')!.y })
        .toEqual(expectedChildTopLeft(host, { x: 100, y: 100 }, { x: 160, y: 120 }));
      expect({ x: els.get('shape-rect')!.x, y: els.get('shape-rect')!.y })
        .toEqual(expectedChildTopLeft(host, { x: 180, y: 110 }, { x: 240, y: 60 }));
      expect({ x: els.get('text-flex')!.x, y: els.get('text-flex')!.y })
        .toEqual(expectedChildTopLeft(host, { x: 260, y: 150.5 }, { x: 320, y: 61 }));
    });

    it('reads a section with NO attachment children exactly the same way', () => {
      // The old attachment-offset median only fired for sections that happened
      // to have children, so one real board carried two coordinate systems at
      // once. centre (1000,1000), size 200x100 -> top-left (900,950).
      const sec2 = els.get('sec-2')!;
      expect({ x: sec2.x, y: sec2.y, w: sec2.width, h: sec2.height }).toEqual({ x: 900, y: 950, w: 200, h: 100 });
    });

    it('puts the section under its own content, which is what "offset" was always describing', () => {
      const sec = els.get('sec-1')!;

      for (const id of ['sticky-1', 'shape-rect', 'text-flex']) {
        const child = els.get(id)!;
        const cx = child.x + child.width / 2;
        const cy = child.y + child.height / 2;
        expect(cx >= sec.x && cx <= sec.x + sec.width, `${id} centre x inside sec-1`).toBe(true);
        expect(cy >= sec.y && cy <= sec.y + sec.height, `${id} centre y inside sec-1`).toBe(true);
      }
    });
  });


  describe('section: an excalidraw FRAME, not a decorative rectangle', () => {
    it('uses legacyGeometry for the box when `geometry` is a zeroed stub', () => {
      const sec = els.get('sec-1')!;
      expect({ x: sec.x, y: sec.y }).toEqual({ x: 0, y: 0 }); // centre (200,150) - size/2
      expect({ w: sec.width, h: sec.height }).toEqual({ w: 400, h: 300 });
      expect(sec.opacity).toBe(45); // tinted panel, so content stays readable on top
    });

    it('is a frame carrying the section title as its name', () => {
      const sec = els.get('sec-1')!;
      expect(sec.type).toBe('frame');
      expect(sec.name).toBe('Zone A');
      expect(sec.roundness).toBeNull(); // frames are never rounded
      expect(els.get('sec-2')!.name).toBe('Zone B');
      // and the preview draws that name, since our .excalidraw.svg is what
      // actually lands in the repo
      expect(whiteboardDocumentToSvg(makeDoc()).svg).toContain('Zone A');
    });

    it('leaves an untitled section unlabelled instead of captioning it "Frame"', () => {
      // excalidraw's getFrameLikeTitle turns a null name into the literal word
      // "Frame". Most real sections carry no title of their own (their column
      // headings are separate text nodes), so null produced a board covered in
      // captions saying "Frame" that the source never had. '' renders nothing.
      const doc = makeDoc() as { nodes: Record<string, { title?: unknown }> };
      delete doc.nodes['sec-1'].title;
      const frame = byId(convertWhiteboardDocument(doc).scene).get('sec-1')!;
      expect(frame.type).toBe('frame');
      expect(frame.name).toBe('');
      expect(frame.name).not.toBeNull(); // null is what excalidraw renders as "Frame"
      expect(whiteboardDocumentToSvg(doc).svg).not.toContain('>Frame<');
    });

    it('adopts the elements that sit INSIDE it, so the whole column moves as one', () => {
      // The complaint this answers: frameId and groupIds were empty on every
      // board, so a retro column was only a picture of a column.
      for (const id of ['sticky-1', 'shape-rect', 'text-flex']) {
        expect(els.get(id)!.frameId, `${id} should belong to sec-1`).toBe('sec-1');
      }

      expect(els.get('t-sticky-1')!.frameId).toBe('sec-1'); // bound text follows its container
      expect(els.get('shape-ellipse')!.frameId).toBeNull(); // sits outside the section
      expect(els.get('sec-1')!.frameId).toBeNull(); // a frame never joins a frame
    });

    it('never adopts an element that would be clipped by the frame edge', () => {
      // excalidraw clips frame members; half a sticky is worse than a loose one.
      const straddling = convertWhiteboardDocument({
        nodes: {
          f: { id: 'f', type: 'section', legacyGeometry: { position: { x: 100, y: 100 }, size: { x: 200, y: 200 } } },
          inside: { id: 'inside', type: 'sticky', geometry: { position: { x: 100, y: 100 }, size: { x: 50, y: 50 } } },
          over: { id: 'over', type: 'sticky', geometry: { position: { x: 200, y: 100 }, size: { x: 50, y: 50 } } },
        },
        edges: {},
      });

      const map = byId(straddling.scene);
      expect(map.get('inside')!.frameId).toBe('f');
      expect(map.get('over')!.frameId).toBeNull(); // crosses the right edge
    });

    it('places the section before any content element so it never covers the board', () => {
      const ids = scene.elements.map((e) => e.id);
      expect(ids.indexOf('sec-1')).toBeLessThan(ids.indexOf('sticky-1'));
    });
  });
}
