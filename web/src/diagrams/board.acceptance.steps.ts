import { newArrowElement, newElement, newFrameElement } from '@excalidraw/element';
import type { ExcalidrawArrowElement, ExcalidrawElement, ExcalidrawRectangleElement, ExcalidrawTextElement } from '@excalidraw/element/types';
import { pointFrom, type LocalPoint } from '@excalidraw/math';
import * as Y from 'yjs';
import { createBoardHistory } from './boardHistory';
import { BOARD_LOCAL_ORIGIN, boardRoots, orderedElementsFromMap } from './boardYdoc';

// Fixtures use the published element format and explicit legacy binding fields.
// None uses the new board construction or binding module as its oracle.
export function rectangle(id: string, patch: Partial<ExcalidrawRectangleElement> = {}): ExcalidrawRectangleElement {
  return {
    ...newElement({ type: 'rectangle', x: 0, y: 0, width: 100, height: 100 }),
    type: 'rectangle',
    id,
    version: 4,
    versionNonce: 17,
    index: null,
    ...patch,
  };
}

export function arrow(id = 'arrow', patch: Partial<ExcalidrawArrowElement> = {}): ExcalidrawArrowElement {
  return {
    ...newArrowElement({
      type: 'arrow',
      x: 105,
      y: 50,
      width: 190,
      height: 0,
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(190, 0)],
      elbowed: false,
      startArrowhead: null,
      endArrowhead: 'arrow',
    }),
    id,
    version: 7,
    versionNonce: 29,
    index: null,
    ...patch,
  };
}

function validLineHeight(value: number): value is ExcalidrawTextElement['lineHeight'] {
  return Number.isFinite(value) && value > 0;
}

export function textElement(id = 'text', patch: Partial<ExcalidrawTextElement> = {}): ExcalidrawTextElement {
  const lineHeight = 1.25;

  if (!validLineHeight(lineHeight)) throw new Error('invalid text fixture line height');

  return {
    ...rectangle(id),
    type: 'text',
    text: 'A\nOriginal text',
    originalText: 'A\nOriginal text',
    fontSize: 20,
    fontFamily: 1,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    autoResize: true,
    lineHeight,
    ...patch,
  };
}

export const frame = (id = 'frame') => ({ ...newFrameElement({ x: 0, y: 0, width: 500, height: 300, name: 'Imported frame' }), id, version: 3, index: null });

export function element(map: Y.Map<unknown>, id: string): ExcalidrawElement {
  const found = orderedElementsFromMap(map).find((value) => value.id === id);

  if (!found) throw new Error(`fixture element not found: ${id}`);

  return found;
}

export function historyPair(initial: readonly ExcalidrawElement[] = [rectangle('a'), rectangle('b', { x: 300 })]) {
  const a = new Y.Doc();
  const b = new Y.Doc();
  const rootsA = boardRoots(a);
  const rootsB = boardRoots(b);
  a.transact(() => {
    for (const value of initial) rootsA.elements.set(value.id, structuredClone(value));
  }, 'seed');
  const sync = (from: Y.Doc, to: Y.Doc) => Y.applyUpdate(to, Y.encodeStateAsUpdate(from, Y.encodeStateVector(to)), 'wire');
  sync(a, b);
  const history = createBoardHistory(a, rootsA.elements);
  const peerHistory = createBoardHistory(b, rootsB.elements);

  const write = (doc: Y.Doc, map: Y.Map<unknown>, values: readonly ExcalidrawElement[]) =>
    doc.transact(() => {
      for (const value of values) map.set(value.id, structuredClone(value));
    }, BOARD_LOCAL_ORIGIN);

  return {
    a,
    b,
    rootsA,
    rootsB,
    history,
    peerHistory,
    local: (...values: ExcalidrawElement[]) => write(a, rootsA.elements, values),
    peer: (...values: ExcalidrawElement[]) => write(b, rootsB.elements, values),
    toPeer: () => sync(a, b),
    fromPeer: () => sync(b, a),
    dispose: () => {
      history.dispose();
      peerHistory.dispose();
      a.destroy();
      b.destroy();
    },
  };
}
