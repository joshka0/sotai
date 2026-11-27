// @vitest-environment node
import { expect, test } from 'vitest';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { arrow, element, frame, historyPair, rectangle, textElement } from './board.acceptance.steps';

const relatedCases: readonly [string, ExcalidrawElement, ExcalidrawElement][] = [
  ['bound label', rectangle('owner', { boundElements: [{ id: 'related', type: 'text' }] }), textElement('related', { containerId: 'owner' })],
  ['arrow start', rectangle('owner', { boundElements: [{ id: 'related', type: 'arrow' }] }), arrow('related', { startBinding: { elementId: 'owner', focus: 0.25, gap: 5 } })],
  ['arrow end', rectangle('owner'), arrow('related', { endBinding: { elementId: 'owner', focus: -0.25, gap: 7 } })],
  ['frame member', frame('owner'), rectangle('related', { frameId: 'owner' })],
];

for (const [name, owner, related] of relatedCases) for (const changed of ['owner', 'related']) {
  test(`BRD-164/168/250 ${name} conflict on ${changed} skips the connected pair but restores an unrelated element`, () => {
    const independent = rectangle('independent', { y: 400 }); const f = historyPair([owner, related, independent]);

    try {
      f.history.beginGesture(); f.local(...[owner, related, independent].map(value => ({ ...value, x: value.x + 30, version: value.version + 1 }))); f.history.finishGesture(); f.toPeer();
      const peer = element(f.rootsB.elements, changed); f.peer({ ...peer, opacity: 30, version: peer.version + 1 }); f.fromPeer();
      const pair = [f.rootsA.elements.get('owner'), f.rootsA.elements.get('related')].map(value => structuredClone(value));
      expect(f.history.undo()).toEqual({ applied: ['independent'], skipped: ['owner', 'related'] });
      expect(f.rootsA.elements.get('owner')).toEqual(pair[0]); expect(f.rootsA.elements.get('related')).toEqual(pair[1]);
      expect(element(f.rootsA.elements, 'independent')).toMatchObject({ x: 0, y: 400 });
      f.toPeer(); expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
      expect(f.history.redo()).toEqual({ applied: ['independent'], skipped: [] });
      expect(element(f.rootsA.elements, 'independent')).toMatchObject({ x: 30, y: 400 });
    } finally { f.dispose(); }
  });
}

test('BRD-250 a conflict propagates through a frame, its shape and the bound arrow in the same gesture', () => {
  const values = [frame('frame'), rectangle('shape', { frameId: 'frame' }), arrow('arrow', { endBinding: { elementId: 'shape', focus: 0, gap: 5 } })];
  const f = historyPair(values);

  try {
    f.history.beginGesture(); f.local(...values.map(value => ({ ...value, x: value.x + 10, version: value.version + 1 }))); f.history.finishGesture(); f.toPeer();
    const peer = element(f.rootsB.elements, 'frame'); f.peer({ ...peer, y: 700, version: peer.version + 1 }); f.fromPeer();
    const before = structuredClone(f.rootsA.elements.toJSON());
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['frame', 'shape', 'arrow'] }); expect(f.rootsA.elements.toJSON()).toEqual(before);
  } finally { f.dispose(); }
});

test('BRD-250 relationships removed by the local gesture still protect its peer-edited owner', () => {
  const owner = rectangle('owner'); const related = textElement('related', { containerId: 'owner' }); const f = historyPair([owner, related]);

  try {
    f.history.beginGesture(); f.local({ ...owner, x: 50, version: 5 }, { ...related, containerId: null, version: 5 }); f.history.finishGesture(); f.toPeer();
    f.peer({ ...owner, x: 50, opacity: 20, version: 6 }); f.fromPeer();
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['owner', 'related'] });
    expect(f.rootsA.elements.get('related')).toMatchObject({ containerId: null });
  } finally { f.dispose(); }
});

test('BRD-242/250 redo skips a connected pair changed after undo while replaying its independent element', () => {
  const owner = rectangle('owner'); const related = arrow('related', { startBinding: { elementId: 'owner', focus: 0, gap: 5 } });
  const independent = rectangle('independent'); const f = historyPair([owner, related, independent]);

  try {
    f.local(...[owner, related, independent].map(value => ({ ...value, x: value.x + 20, version: value.version + 1 }))); f.history.undo(); f.toPeer();
    const peer = element(f.rootsB.elements, 'owner'); f.peer({ ...peer, y: 300, version: peer.version + 1 }); f.fromPeer();
    const current = structuredClone(f.rootsA.elements.get('owner')); const bound = structuredClone(f.rootsA.elements.get('related'));
    expect(f.history.redo()).toEqual({ applied: ['independent'], skipped: ['owner', 'related'] });
    expect(f.rootsA.elements.get('owner')).toEqual(current); expect(f.rootsA.elements.get('related')).toEqual(bound);
    expect(element(f.rootsA.elements, 'independent').x).toBe(20);
  } finally { f.dispose(); }
});
