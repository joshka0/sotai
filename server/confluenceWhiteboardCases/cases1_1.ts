import { scene } from './fixture1.js';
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
import { boundTextMaxHeight, boundTextMaxWidth, convertWhiteboardDocument } from "../confluenceWhiteboard.js";
import { els } from './fixture1.js';
import { LONG_STICKY_TEXT, adf } from './common0.js';
import { byId } from './common2.js';



export function cases1_1():void {


  describe('sticky / shape text: laid out HERE, because loadFromBlob restores with refreshDimensions:false', () => {
    it('wraps a long sticky label onto several lines and binds it to the sticky', () => {
      const sticky = els.get('sticky-1')!;
      const label = els.get('t-sticky-1')!;
      expect(sticky.type).toBe('rectangle');
      expect(sticky.backgroundColor).toBe('#F8E6A0'); // palette.light.yellow.300 -> hex
      expect(label.containerId).toBe('sticky-1');
      expect(sticky.boundElements).toEqual([{ id: 't-sticky-1', type: 'text' }]);
      // THE regression this whole layout pass exists to prevent: one long ribbon.
      expect(label.text!.split('\n').length).toBeGreaterThan(1);
      expect(label.originalText).toBe(LONG_STICKY_TEXT); // unwrapped source kept for re-editing
    });

    it('keeps every bound label inside its container (what excalidraw would otherwise clip)', () => {
      for (const el of scene.elements) {
        if (!el.containerId) continue;
        const container = els.get(el.containerId)!;

        if (container.type === 'arrow') continue;
        expect(el.width, `${el.id} width in ${container.id}`).toBeLessThanOrEqual(boundTextMaxWidth(container) + 1);
        expect(el.height, `${el.id} height in ${container.id}`).toBeLessThanOrEqual(boundTextMaxHeight(container) + 1);
      }
    });

    it('grows a SHAPE under its text rather than letting the text spill, keeping the anchor centre put', () => {
      const rect = els.get('shape-rect')!;
      // 240x60 in the source; the label fits, so the height is untouched here...
      expect(rect.width).toBe(240);

      // ...but the growth path is symmetric about the centre wherever it fires:
      // the centre of a grown shape stays exactly where the source put it.
      const grown = convertWhiteboardDocument({
        nodes: {
          tiny: {
            id: 'tiny',
            type: 'shape',
            shape: 'rectangle',
            geometry: { position: { x: 0, y: 100 }, size: { x: 120, y: 24 } },
            text: adf('A very long caption that in no way fits into a tiny shape twenty-four pixels high'),
            fontScale: 1,
          },
        },
        edges: {},
      });

      const g = byId(grown.scene).get('tiny')!;
      expect(g.height).toBeGreaterThan(24);
      expect(g.y + g.height / 2).toBeCloseTo(100, 6);
    });

    it('a STICKY shrinks its font instead of growing: the tile is a fixed cell in a hand-laid grid', () => {
      // 37 of 284 real stickies used to grow (worst 144 -> 405 px, +181%) and
      // land on top of their neighbours. Confluence keeps every sticky 144x144.
      const sticky = els.get('sticky-crowded')!;
      const label = els.get('t-sticky-crowded')!;
      expect({ w: sticky.width, h: sticky.height }).toEqual({ w: 144, h: 144 });
      expect(sticky.y).toBe(1500 - 72); // and it did not drift upward either
      expect(label.fontSize!).toBeLessThan(15.8); // the writing shrank instead
      expect(label.fontSize!).toBeGreaterThanOrEqual(7);
      expect(label.height).toBeLessThanOrEqual(boundTextMaxHeight(sticky) + 1);
      // the ordinary sticky, whose text does fit, keeps the full size
      expect(els.get('t-sticky-1')!.fontSize).toBeCloseTo(15.8, 6);
    });

    it('maps Confluence shape names onto excalidraw types', () => {
      expect(els.get('shape-ellipse')!.type).toBe('ellipse');
      expect(els.get('shape-diamond')!.type).toBe('diamond');
      expect(els.get('shape-diamond')!.backgroundColor).toBe('transparent'); // fillEnabled:false
    });
  });


  describe('text nodes', () => {
    it('takes an allowFlexibleWidth node\'s real box from legacyGeometry, not the 34px stub in geometry', () => {
      const flex = els.get('text-flex')!;
      expect({ x: flex.x, y: flex.y }).toEqual({ x: 100, y: 120 });
      expect(flex.width).toBeGreaterThan(34); // the stub would have clipped this to nothing
      expect(flex.autoResize).toBe(true);
    });

    it('treats a fixed-width text as fixed: fontScale-multiplied width, autoResize off, wrapped to fit', () => {
      const fixed = els.get('text-fixed')!;
      expect(fixed.autoResize).toBe(false);
      expect(fixed.fontSize).toBeCloseTo(15.8 * 1.5, 6);
      // 200px stored at scale 1 -> 300px at fontScale 1.5
      expect(fixed.width).toBeGreaterThanOrEqual(300 - 7.7 * 2);
      expect(fixed.text!.split('\n').length).toBeGreaterThan(1);
    });
  });
}
