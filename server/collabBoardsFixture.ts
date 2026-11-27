/** Shared synthetic board scenes for the collab board tests. */
import type { ExcalidrawElement, ExcalidrawScene } from './confluenceWhiteboard.js';

export function makeElement(id: string, overrides: Partial<ExcalidrawElement> = {}): ExcalidrawElement {
  return {
    id,
    type: 'rectangle',
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: 'a0',
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
    ...overrides,
  };
}

export function makeScene(elements: ExcalidrawElement[], appState: Record<string, unknown> = {}, files: Record<string, unknown> = {}): ExcalidrawScene {
  return { type: 'excalidraw', version: 2, source: 'test', elements, appState: { viewBackgroundColor: '#ffffff', ...appState }, files };
}

export function fixtureScene(): ExcalidrawScene {
  // Deliberately out-of-order indices — bindState's seed must sort by `index`,
  // not by the array's own order.
  return makeScene(
    [
      makeElement('el-b', { index: 'a2', x: 100 }),
      makeElement('el-a', { index: 'a0', x: 0 }),
      makeElement('el-c', { index: 'a1', x: 200 }),
    ],
    { viewBackgroundColor: '#eeeeee' },
    { 'file-1': { mimeType: 'image/png', dataURL: 'data:image/png;base64,AAAA', id: 'file-1', created: 1 } },
  );
}
