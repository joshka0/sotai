// @vitest-environment node
import { expect, test } from 'vitest';
import { bindArrowEndpoint } from './boardBinding';
import { applyLocalElements } from './boardYdoc';
import { arrow, element, historyPair, rectangle } from './board.acceptance.steps';

test('BRD-112/116/163/164 binding output commits atomically through the existing Yjs writer and replays as one gesture', () => {
  const initial = [rectangle('a'), rectangle('b', { x: 300 }), arrow()];
  const f = historyPair(initial);

  try {
    const result = bindArrowEndpoint(initial, 'arrow', 'start', 'a');
    expect(result.type).toBe('changed');

    if (result.type !== 'changed') throw new Error('valid binding failed');
    applyLocalElements(f.a, f.rootsA.elements, result.elements);
    f.toPeer();
    expect(f.rootsB.elements.get('a')).toMatchObject({ boundElements: [{ id: 'arrow', type: 'arrow' }] });
    expect(f.rootsB.elements.get('arrow')).toMatchObject({ startBinding: { elementId: 'a', focus: 0, gap: 5 } });
    expect(f.history.undo()).toEqual({ applied: ['a', 'arrow'], skipped: [] });
    expect(f.history.canUndo()).toBe(false);
    expect(f.rootsA.elements.get('a')).toMatchObject({ boundElements: null });
    expect(f.rootsA.elements.get('arrow')).toMatchObject({ startBinding: null });
    f.toPeer();
    expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
    expect(f.history.redo()).toEqual({ applied: ['a', 'arrow'], skipped: [] });
    f.toPeer();
    expect(f.rootsB.elements.get('arrow')).toMatchObject({ startBinding: { elementId: 'a', focus: 0, gap: 5 } });
    expect(f.rootsB.elements.get('a')).toMatchObject({ boundElements: [{ id: 'arrow', type: 'arrow' }] });
    expect(element(f.rootsB.elements, 'b')).toEqual(initial[1]);
    expect(f.peerHistory.canUndo()).toBe(false);
  } finally {
    f.dispose();
  }
});

test('BRD-165/240/241/250 a peer edit protects a newly bound pair while undo still restores the independent move', () => {
  const initial = [rectangle('a'), rectangle('b', { x: 300 }), arrow()];
  const f = historyPair(initial);

  try {
    const result = bindArrowEndpoint(initial, 'arrow', 'start', 'a');

    if (result.type !== 'changed') throw new Error('valid binding failed');
    applyLocalElements(
      f.a,
      f.rootsA.elements,
      result.elements.map((value) => (value.id === 'b' ? { ...value, y: 100, version: value.version + 1 } : value)),
    );
    f.toPeer();
    const target = element(f.rootsB.elements, 'a');
    f.peer({ ...target, opacity: 30, version: target.version + 1 });
    f.fromPeer();
    const peer = structuredClone(f.rootsA.elements.get('a'));
    const binding = structuredClone(f.rootsA.elements.get('arrow'));
    expect(f.history.undo()).toEqual({ applied: ['b'], skipped: ['a', 'arrow'] });
    expect(f.rootsA.elements.get('a')).toEqual(peer);
    expect(f.rootsA.elements.get('arrow')).toEqual(binding);
    expect(element(f.rootsA.elements, 'b').y).toBe(0);
    f.toPeer();
    expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
  } finally {
    f.dispose();
  }
});
