import { svg, elementCount } from './fixture2.js';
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
import { convertWhiteboardDocument, decodeScenePayload, extractScenePayload, selfcheckWhiteboardSvg, whiteboardDocumentToSvg, type ExcalidrawScene } from "../confluenceWhiteboard.js";
import { makeDoc } from './common1.js';
import { encodeSceneForTest } from './common2.js';








export function cases2_0():void {


  it('is a real SVG with the canonical excalidraw payload markers', () => {
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg).toContain('<!-- svg-source:excalidraw -->');
    expect(svg).toContain('<!-- payload-type:application/vnd.excalidraw+json -->');
    expect(svg).toContain('<!-- payload-start -->');
    expect(svg).toContain('<!-- payload-end -->');
    expect(svg.endsWith('</svg>')).toBe(true);
  });


  it('round-trips: base64 -> latin1 bstring wrapper -> inflate -> the very same scene', () => {
    const payload = extractScenePayload(svg)!;
    const wrapper = JSON.parse(Buffer.from(payload, 'base64').toString('latin1')) as Record<string, unknown>;
    expect(wrapper.version).toBe('1');
    expect(wrapper.encoding).toBe('bstring');
    expect(wrapper.compressed).toBe(true);

    const scene = decodeScenePayload(payload);
    expect(scene.type).toBe('excalidraw');
    expect(scene.source).toBe('sotai-confluence-import');
    expect(scene.elements.length).toBe(elementCount);
    // The decoded scene must equal the in-memory one exactly -- this is the
    // step that has to stay byte-compatible with loadFromBlob.
    expect(scene).toEqual(convertWhiteboardDocument(makeDoc()).scene);
  });


  it('selfcheck: every boundElements / containerId / startBinding / endBinding id resolves', () => {
    const scene = decodeScenePayload(extractScenePayload(svg)!);
    const ids = new Set(scene.elements.map((e) => e.id));
    let checked = 0;

    for (const el of scene.elements) {
      for (const b of el.boundElements ?? []) {
        expect(ids.has(b.id), `dangling boundElement ${b.id} on ${el.id}`).toBe(true);
        checked++;
      }

      if (el.containerId) {
        expect(ids.has(el.containerId), `dangling containerId ${el.containerId}`).toBe(true);
        checked++;
      }

      for (const key of ['startBinding', 'endBinding'] as const) {
        const binding = el[key];

        if (binding) {
          expect(ids.has(binding.elementId), `dangling ${key} ${binding.elementId}`).toBe(true);
          checked++;
        }
      }
    }

    expect(checked).toBeGreaterThan(0); // the fixture really does exercise bindings
    expect(selfcheckWhiteboardSvg(svg)).toBe(elementCount);
  });


  it('selfcheck actually fails on a broken scene (it is a guard, not decoration)', () => {
    const scene = decodeScenePayload(extractScenePayload(svg)!);
    scene.elements = scene.elements.filter((e) => e.id !== 't-sticky-1'); // orphan the sticky's boundElements entry

    const broken = svg.replace(
      /<!-- payload-start -->[\s\S]+?<!-- payload-end -->/,
      `<!-- payload-start -->${encodeSceneForTest(scene)}<!-- payload-end -->`,
    );

    expect(() => selfcheckWhiteboardSvg(broken)).toThrow(/dangling boundElement/);
  });


  it('selfcheck catches the two new ways a board can open wrong', () => {
    const rewrap = (mutate: (s: ExcalidrawScene) => void): string => {
      const scene = decodeScenePayload(extractScenePayload(svg)!);
      mutate(scene);

      return svg.replace(/<!-- payload-start -->[\s\S]+?<!-- payload-end -->/, `<!-- payload-start -->${encodeSceneForTest(scene)}<!-- payload-end -->`);
    };

    // 1) an elbow arrow whose binding lost its fixedPoint: excalidraw's own
    //    restore() would silently unbind it
    expect(() =>
      selfcheckWhiteboardSvg(rewrap((s) => {
        const a = s.elements.find((e) => e.id === 'conn-elbow')!;
        delete a.startBinding!.fixedPoint;
      })),
    ).toThrow(/no fixedPoint/);
    // 2) a frame member that pokes out of its frame would be clipped in half
    expect(() =>
      selfcheckWhiteboardSvg(rewrap((s) => {
        s.elements.find((e) => e.id === 'sticky-1')!.x -= 500;
      })),
    ).toThrow(/does not fit inside its frame/);
  });


  it('is deterministic: the same document converts to byte-identical output every time', () => {
    expect(whiteboardDocumentToSvg(makeDoc()).svg).toBe(svg);
  });


  it('draws a visible preview, not just an empty frame around the payload', () => {
    expect(svg).toContain('<rect'); // stickies/shapes/sections
    expect(svg).toContain('<ellipse');
    expect(svg).toContain('<polygon'); // the diamond
    expect(svg).toContain('<polyline'); // connectors
    expect(svg).toContain('<tspan'); // laid-out text lines
  });
}
