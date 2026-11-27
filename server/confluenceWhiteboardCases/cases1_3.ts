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
import { adfText, anchorSide, convertWhiteboardDocument, elbowRoute, textMetrics, whiteboardDocumentToSvg, wrapText } from "../confluenceWhiteboard.js";
import { els } from './fixture1.js';
import { makeDoc } from './common1.js';
import { byId } from './common2.js';
import { adf } from './common0.js';





export function cases1_3():void {


  describe('smartLink and stamp', () => {
    it('renders a positioned smartLink as a plain link-carrying text (no card, no icon)', () => {
      const link = els.get('sl-1')!;
      expect(link.type).toBe('text');
      expect(link.link).toBe('https://example.atlassian.net/wiki/spaces/DOCS/pages/777/Target');
      expect(link.strokeColor).toBe('#0B66E4');
      // No url text, so the label falls back to the prettified URL.
      expect(link.text).toContain('example.atlassian.net');
    });

    it('collects geometry-less smartLinks into a link column under the content', () => {
      const header = els.get('legend-hdr')!;
      const entry = els.get('legend-0')!;
      expect(header.text).toBe('Links from the board:');
      expect(entry.text).toContain('Another page');
      expect(entry.link).toBe('https://example.atlassian.net/wiki/spaces/DOCS/pages/888/Other');
      const contentBottom = Math.max(...scene.elements.filter((e) => !e.containerId && !e.id.startsWith('legend-')).map((e) => e.y + e.height));
      expect(header.y).toBeGreaterThan(contentBottom);
    });

    it('rewrites a smartLink URL through resolveLink (round 24 point 4: links back into imported pages)', () => {
      const rewritten = convertWhiteboardDocument(makeDoc(), {
        resolveLink: (url) => (url.includes('/pages/777/') ? './target.md' : undefined),
      });

      const map = byId(rewritten.scene);
      expect(map.get('sl-1')!.link).toBe('./target.md');
      // An unresolved (external) link keeps its original URL rather than being dropped.
      expect(map.get('legend-0')!.link).toBe('https://example.atlassian.net/wiki/spaces/DOCS/pages/888/Other');
    });

    it('renders a known stamp as its emoji, centred in the stamp\'s own box', () => {
      const stamp = els.get('stamp-1')!;
      expect(stamp.text).toBe('🚀');
      expect(stamp.x + stamp.width / 2).toBeCloseTo(300 + 48 / 2, 3);
    });
  });


  it('opens zoomed to fit the content instead of at 100% somewhere off-canvas', () => {
    const zoom = (scene.appState.zoom as { value: number }).value;
    expect(zoom).toBeGreaterThan(0.05);
    expect(zoom).toBeLessThanOrEqual(1);
    expect(typeof scene.appState.scrollX).toBe('number');
    expect(scene.appState.viewBackgroundColor).toBe('#ffffff');
  });


  describe('an empty / unrecognised document degrades instead of throwing', () => {
    it('accepts a document with no nodes at all', () => {
      const empty = whiteboardDocumentToSvg({ nodes: {}, edges: {} });
      expect(empty.elementCount).toBe(0);
      expect(empty.svg).toContain('<svg');
    });

    it('accepts nodes/edges given as ARRAYS as well as as maps', () => {
      const asArrays = convertWhiteboardDocument({
        nodes: [{ id: 'a', type: 'sticky', geometry: { position: { x: 0, y: 0 }, size: { x: 100, y: 100 } }, text: adf('hello') }],
        edges: [],
      });

      expect(byId(asArrays.scene).has('a')).toBe(true);
    });
  });


  describe('pure helpers', () => {
    it('adfText flattens paragraphs and hardBreaks, and survives a non-JSON string', () => {
      expect(adfText(adf('first', 'second'))).toBe('first\nsecond');
      expect(adfText('  plain   text ')).toBe('plain text');
      expect(adfText(null)).toBe('');
    });

    it('adfText keeps list markers and does not blank-line every item', () => {
      // bulletList/orderedList were unknown types, so items lost their marker;
      // listItem AND its inner paragraph each emitted a newline.
      const label = els.get('t-sticky-list')!;
      expect(label.originalText).toBe('1. first\n2. second\n• report');

      const nested = adfText({
        type: 'doc',
        content: [
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  { type: 'paragraph', content: [{ type: 'text', text: 'top' }] },
                  { type: 'orderedList', attrs: { order: 3 }, content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'bottom' }] }] }] },
                ],
              },
            ],
          },
        ],
      });

      expect(nested).toBe('• top\n  3. bottom'); // nesting shows as indentation
    });

    it('adfFirstLink hoists an inline link onto the element (excalidraw has no per-run links)', () => {
      expect(els.get('sticky-list')!.link).toBe('https://docs.example.com/report');
      expect(els.get('sticky-1')!.link).toBeNull();

      // and it goes through resolveLink, exactly like a smartLink does
      const rewritten = convertWhiteboardDocument(makeDoc(), {
        resolveLink: (url) => (url.includes('docs.example.com') ? '/s/space/p/01Z' : undefined),
      });

      expect(byId(rewritten.scene).get('sticky-list')!.link).toBe('/s/space/p/01Z');
    });

    it('elbowRoute turns at right angles and collapses to a straight line when it can', () => {
      // both ends face along the same axis -> a Z with two turns
      expect(elbowRoute([0, 0], 'right', [100, 50], 'left')).toEqual([[0, 0], [50, 0], [50, 50], [100, 50]]);
      // across axes -> a single L
      expect(elbowRoute([0, 0], 'right', [100, 50], 'top')).toEqual([[0, 0], [100, 0], [100, 50]]);
      // already aligned -> no pointless midpoints
      expect(elbowRoute([0, 0], 'right', [100, 0], 'left')).toEqual([[0, 0], [100, 0]]);
      expect(anchorSide({ left: 1, top: 0.5 })).toBe('right');
      expect(anchorSide({ left: 0.5, top: 0 })).toBe('top');
      expect(anchorSide({ left: 0.45, top: 0.6 })).toBeNull();
    });

    it('wrapText breaks after slashes and hyphens, the way Confluence does', () => {
      const lines = wrapText('Incident/Problem/Request', 15.8, 90);
      expect(lines.length).toBeGreaterThan(1);

      for (const line of lines.slice(0, -1)) expect(line.endsWith('/') || line.endsWith('-')).toBe(true);
    });

    it('wrapText splits a single word that is wider than the whole line', () => {
      const lines = wrapText('AAAAAAAAAAAAAAAAAAAAAAAAAAA', 15.8, 40);
      expect(lines.length).toBeGreaterThan(1);
    });

    it('textMetrics reports height as lines * fontSize * lineHeight', () => {
      const m = textMetrics('a\nb\nc', 20);
      expect(m.height).toBeCloseTo(3 * 20 * 1.25, 6);
    });
  });
}
