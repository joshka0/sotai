/**
 * The AWS-style board preset (web/src/diagrams/libraries/aws-architecture.excalidrawlib.json, ADR 0031) must not break
 * the server's board tools: a board that holds the preset items passes the whiteboard self-check, the same guard that
 * sotai_board_ops and the board sketch tool apply to every board they write.
 */
import { describe, expect, it } from 'vitest';
import awsArchitecture from '../web/src/diagrams/libraries/aws-architecture.excalidrawlib.json';
import { renderSceneSvg, selfcheckWhiteboardSvg, type ExcalidrawScene } from './confluenceWhiteboard.js';

describe('AWS architecture board preset on the server', () => {
  it('passes the whiteboard self-check with every item placed on one board', () => {
    const items = (awsArchitecture as unknown as { libraryItems: Array<{ elements: Array<{ x: number; y: number }> }> }).libraryItems;
    const elements = items.flatMap((item, n) => item.elements.map((el) => ({ ...el, x: el.x + (n % 8) * 300, y: el.y + Math.floor(n / 8) * 200 })));
    const scene = { type: 'excalidraw', version: 2, source: 'sotai', elements, appState: {}, files: {} } as unknown as ExcalidrawScene;
    expect(elements.length).toBeGreaterThan(60);
    expect(selfcheckWhiteboardSvg(renderSceneSvg(scene))).toBe(elements.length);
  });
});
