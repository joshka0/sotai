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
import { elbowRouteVia } from "../confluenceWhiteboard.js";
import { els } from './fixture1.js';


export function cases1_2():void {


  describe('connectors', () => {
    it('recomputes an associated connector\'s endpoints from its anchors, ignoring the stale start/end', () => {
      const arrow = els.get('conn-1')!;
      const src = els.get('shape-rect')!;
      const dst = els.get('shape-ellipse')!;
      expect(arrow.type).toBe('arrow');
      // sourceAnchor {left:1, top:0.5} -> the source's right edge, vertical middle
      expect(arrow.x).toBeCloseTo(src.x + src.width, 6);
      expect(arrow.y).toBeCloseTo(src.y + src.height * 0.5, 6);
      // targetAnchor {left:0, top:0.5} -> the target's left edge
      const last = arrow.points!.at(-1)!;
      expect(arrow.x + last[0]).toBeCloseTo(dst.x, 6);
      expect(arrow.y + last[1]).toBeCloseTo(dst.y + dst.height * 0.5, 6);
      expect(arrow.x).not.toBe(-5000);
    });

    it('threads waypoints through the polyline, between the two endpoints', () => {
      const arrow = els.get('conn-1')!;
      expect(arrow.points![0]).toEqual([0, 0]);
      // the author's waypoint is a real corner of the route — the orthogonal
      // router may add turns around it, but never routes past it
      const hits = arrow.points!.filter((p) => Math.abs(arrow.x + p[0] - 420) < 1e-6 && Math.abs(arrow.y + p[1] - 30) < 1e-6);
      expect(hits.length, 'waypoint (420,30) is on the route').toBe(1);
    });

    it('binds both ends to the shapes, and records the reverse reference on each shape', () => {
      const arrow = els.get('conn-1')!;
      expect(arrow.startBinding).toEqual({ elementId: 'shape-rect', focus: 0, gap: 4 });
      expect(arrow.endBinding).toEqual({ elementId: 'shape-ellipse', focus: 0, gap: 4 });
      expect(els.get('shape-rect')!.boundElements).toContainEqual({ id: 'conn-1', type: 'arrow' });
      expect(els.get('shape-ellipse')!.boundElements).toContainEqual({ id: 'conn-1', type: 'arrow' });
    });

    it('carries stroke style across (dashed, medium -> width 2, arrowheads per cap)', () => {
      const arrow = els.get('conn-1')!;
      expect(arrow.strokeStyle).toBe('dashed');
      expect(arrow.strokeWidth).toBe(2);
      expect(arrow.startArrowhead).toBeNull();
      expect(arrow.endArrowhead).toBe('arrow');
      const plain = els.get('conn-2')!;
      expect(plain.strokeStyle).toBe('solid');
      expect(plain.strokeWidth).toBe(1);
      expect(plain.startArrowhead).toBe('arrow');
    });

    it('uses raw start/end (and no bindings) for a connector with no association', () => {
      const arrow = els.get('conn-2')!;
      expect({ x: arrow.x, y: arrow.y }).toEqual({ x: 100, y: 600 });
      expect(arrow.startBinding).toBeNull();
      expect(arrow.endBinding).toBeNull();
    });

    describe('presentation: "dynamic" is an ELBOW connector (round 24b point 4)', () => {
      /**
       * 149 of the 156 connectors on the owner's real boards are `dynamic`,
       * and every one of them used to arrive as a bare diagonal: the field was
       * never read and `elbowed` was hard-coded to false.
       */
      it('routes a dynamic connector orthogonally, leaving each shape perpendicular to its anchor', () => {
        const arrow = els.get('conn-elbow')!;
        const src = els.get('shape-rect')!;
        const dst = els.get('shape-diamond')!;
        expect(arrow.elbowed).toBe(true);
        const pts = arrow.points!;
        expect(pts.length).toBeGreaterThan(2); // it turns instead of cutting across

        for (let i = 0; i < pts.length - 1; i++) {
          const dx = Math.abs(pts[i + 1][0] - pts[i][0]);
          const dy = Math.abs(pts[i + 1][1] - pts[i][1]);
          expect(dx < 0.01 || dy < 0.01, `segment ${i} is diagonal`).toBe(true);
        }

        // ends still land exactly on the anchors: right edge -> top edge
        expect(arrow.x).toBeCloseTo(src.x + src.width, 6);
        expect(arrow.y).toBeCloseTo(src.y + src.height / 2, 6);
        expect(arrow.x + pts.at(-1)![0]).toBeCloseTo(dst.x + dst.width / 2, 6);
        expect(arrow.y + pts.at(-1)![1]).toBeCloseTo(dst.y, 6);
      });

      it('gives an elbow arrow the fixedPoint bindings excalidraw demands, or restore() drops them', () => {
        // repairBinding() in @excalidraw/excalidraw returns null for a binding
        // on an elbowed arrow that has no fixedPoint — elbowed without this
        // would have UNBOUND every arrow on load.
        const arrow = els.get('conn-elbow')!;
        expect(arrow.startBinding).toEqual({ elementId: 'shape-rect', focus: 0, gap: 4, fixedPoint: [1, 0.5] });
        expect(arrow.endBinding).toEqual({ elementId: 'shape-diamond', focus: 0, gap: 4, fixedPoint: [0.5, 0] });
        expect(arrow.fixedSegments).toEqual([]);
        expect(arrow.startIsSpecial).toBe(false);
        expect(arrow.endIsSpecial).toBe(false);
        // a NON-elbow arrow must not carry a fixedPoint (excalidraw would then
        // treat the binding as an elbow one)
        expect(els.get('conn-1')!.startBinding!.fixedPoint).toBeUndefined();
      });

      it('leaves a "straight" connector straight, and defers to author-placed waypoints', () => {
        expect(els.get('conn-2')!.elbowed).toBe(false); // no presentation at all
        expect(els.get('path-1')!.elbowed).toBe(false); // presentation: "straight"
        // conn-1 and conn-3 are dynamic but carry waypoints the author placed
        // by hand — their route is not ours to invent.
        expect(els.get('conn-1')!.elbowed).toBe(false);
        expect(els.get('conn-3')!.elbowed).toBe(false);
      });

      it('picks up a waypoint attached the way the real export ships it (no "-waypoint" suffix)', () => {
        // Every waypoint on the owner's boards has an id like
        // `path-waypoint-<connId>-<wpId>` bound by an attachment edge, so the
        // suffix-only lookup found none of them.
        const arrow = els.get('conn-3')!;

        const on = arrow.points!.slice(0, -1).some((p, i) => {
          const [ax, ay] = [arrow.x + p[0], arrow.y + p[1]];
          const [bx, by] = [arrow.x + arrow.points![i + 1][0], arrow.y + arrow.points![i + 1][1]];

          return 250 >= Math.min(ax, bx) - 1e-6 && 250 <= Math.max(ax, bx) + 1e-6
            && 900 >= Math.min(ay, by) - 1e-6 && 900 <= Math.max(ay, by) + 1e-6;
        });

        expect(on, 'the route passes through the author-placed waypoint (250,900)').toBe(true);
      });

      it('draws a hand-routed dynamic connector orthogonally too, keeping its waypoints', () => {
        // Without this the 11 waypointed connectors stayed long diagonals
        // cutting across the whole board.
        const arrow = els.get('conn-3')!;
        const pts = arrow.points!;

        for (let i = 0; i < pts.length - 1; i++) {
          const dx = Math.abs(pts[i + 1][0] - pts[i][0]);
          const dy = Math.abs(pts[i + 1][1] - pts[i][1]);
          expect(dx < 0.01 || dy < 0.01, `segment ${i} is diagonal`).toBe(true);
        }

        // leaves the source downward, arrives at the target from above, and the
        // waypoint (50,50) sits on the middle segment (a redundant vertex on a
        // straight run is dropped; one the line doubles back at is not)
        expect(elbowRouteVia([0, 0], 'bottom', [[50, 50]], [100, 100], 'top'))
          .toEqual([[0, 0], [0, 50], [100, 50], [100, 100]]);
        expect(elbowRouteVia([0, 0], 'right', [[60, -80]], [100, 0], 'left'))
          .toEqual([[0, 0], [60, 0], [60, -80], [60, 0], [100, 0]]);
      });
    });

    it('converts a `path` node — a connector without an association — instead of dropping it', () => {
      const p = els.get('path-1')!;
      expect(p.type).toBe('arrow');
      expect({ x: p.x, y: p.y }).toEqual({ x: -100, y: -100 });
      expect(p.x + p.points!.at(-1)![0]).toBeCloseTo(300, 6);
      expect(p.endArrowhead).toBe('arrow');
      expect(p.startArrowhead).toBeNull();
      expect(p.startBinding).toBeNull();
    });

    describe('pathLabel', () => {
      it('binds a label found by the "<connectorId>-path-label" naming convention', () => {
        const label = els.get('t-conn-1')!;
        expect(label.text).toBe('leads to');
        expect(label.containerId).toBe('conn-1');
        expect(els.get('conn-1')!.boundElements).toContainEqual({ id: 't-conn-1', type: 'text' });
      });

      it('binds a label found through an explicit attachment edge', () => {
        const label = els.get('t-conn-2')!;
        expect(label.text).toBe('via edge');
        expect(label.containerId).toBe('conn-2');
      });

      it('puts the label at the midpoint of the polyline and never shrinks it to an unreadable size', () => {
        const arrow = els.get('conn-2')!;
        const label = els.get('t-conn-2')!;
        expect(label.x + label.width / 2).toBeCloseTo((100 + 400) / 2, 3);
        expect(label.y + label.height / 2).toBeCloseTo((600 + 700) / 2, 3);
        expect(label.fontSize).toBeGreaterThanOrEqual(7);
      });
    });
  });
}
