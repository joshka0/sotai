// @vitest-environment node
import { expect, test } from 'vitest';
import { BOARD_LOCAL_ORIGIN } from './boardYdoc';
import { element, historyPair, rectangle, textElement } from './board.acceptance.steps';

test.each([
  ['position', { x: 90 }], ['style', { backgroundColor: '#ff0055' }],
  ['deletion', { isDeleted: true }], ['unknown properties', { customData: { peer: 'kept' } }],
] as const)('BRD-232/239 a later peer %s change skips the whole element and reports its ID', (_name, patch) => {
  const f = historyPair();

  try {
    f.local(rectangle('a', { x: 10, version: 5 })); f.toPeer();
    f.peer({ ...element(f.rootsB.elements, 'a'), ...patch, version: 6 }); f.fromPeer();
    const peer = structuredClone(f.rootsA.elements.get('a'));
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['a'] }); expect(f.rootsA.elements.get('a')).toEqual(peer);
    expect(f.history.canRedo()).toBe(false); f.toPeer(); expect(f.rootsB.elements.get('a')).toEqual(peer);
  } finally { f.dispose(); }
});

test('BRD-233/244 text history skips a peer change without character merging', () => {
  const f = historyPair([textElement('a', { text: 'A', originalText: 'A' })]);

  try {
    f.local(textElement('a', { text: 'AB', originalText: 'AB', version: 5 })); f.toPeer();
    f.peer(textElement('a', { text: 'ABX', originalText: 'ABX', version: 6 })); f.fromPeer();
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['a'] });
    expect(f.rootsA.elements.get('a')).toMatchObject({ text: 'ABX', originalText: 'ABX' });
    expect(f.history.redo()).toEqual({ applied: [], skipped: [] });
  } finally { f.dispose(); }
});

test('BRD-165/240/241/249 a peer conflict skips only its unrelated element within a multi-element gesture', () => {
  const f = historyPair();

  try {
    f.history.beginGesture(); f.local(rectangle('a', { x: 10, version: 5 }), rectangle('b', { y: 80, version: 5 })); f.history.finishGesture(); f.toPeer();
    f.peer(rectangle('a', { x: 10, backgroundColor: '#ccffdd', version: 6 })); f.fromPeer(); const remote = structuredClone(f.rootsA.elements.get('a'));
    expect(f.history.undo()).toEqual({ applied: ['b'], skipped: ['a'] });
    expect(f.rootsA.elements.get('a')).toEqual(remote); expect(element(f.rootsA.elements, 'b')).toMatchObject({ x: 300, y: 0 });
    expect(f.history.redo()).toEqual({ applied: ['b'], skipped: [] }); expect(element(f.rootsA.elements, 'b').y).toBe(80);
    expect(f.rootsA.elements.get('a')).toEqual(remote); f.toPeer(); expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
  } finally { f.dispose(); }
});

test('BRD-165/166/249 a remote edit to another element neither enters local history nor conflicts with it', () => {
  const f = historyPair();

  try {
    f.peer(rectangle('b', { x: 450, version: 5 })); f.fromPeer(); expect(f.history.canUndo()).toBe(false);
    f.local(rectangle('a', { x: 10, version: 5 })); f.toPeer(); f.peer(rectangle('b', { x: 600, version: 6 })); f.fromPeer();
    expect(f.history.undo()).toEqual({ applied: ['a'], skipped: [] }); expect(element(f.rootsA.elements, 'a').x).toBe(0);
    expect(element(f.rootsA.elements, 'b').x).toBe(600); f.toPeer(); expect(element(f.rootsB.elements, 'b').x).toBe(600);
  } finally { f.dispose(); }
});

test('BRD-242 a peer write after local undo makes redo skip the whole element', () => {
  const f = historyPair();

  try {
    f.local(rectangle('a', { x: 10, version: 5 })); f.history.undo(); f.toPeer();
    const undone = element(f.rootsB.elements, 'a'); f.peer({ ...undone, y: 900, version: undone.version + 1 }); f.fromPeer();
    const peer = structuredClone(f.rootsA.elements.get('a'));
    expect(f.history.redo()).toEqual({ applied: [], skipped: ['a'] }); expect(f.rootsA.elements.get('a')).toEqual(peer);
    expect(f.history.canRedo()).toBe(false); expect(f.history.canUndo()).toBe(false);
  } finally { f.dispose(); }
});

test('BRD-245 undo cannot hide a locally created element that a peer subsequently edited', () => {
  const f = historyPair([]);

  try {
    f.local(rectangle('created')); f.toPeer(); f.peer(rectangle('created', { backgroundColor: '#ffaa22', version: 5 })); f.fromPeer();
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['created'] });
    expect(f.rootsA.elements.get('created')).toMatchObject({ isDeleted: false, backgroundColor: '#ffaa22', version: 5 });
    f.toPeer(); expect(f.rootsB.elements.get('created')).toMatchObject({ isDeleted: false, version: 5 });
  } finally { f.dispose(); }
});

test.each(['identical write', 'change and restore'] as const)('BRD-246/248 coalesced peer %s is still an intervening write', mode => {
  const f = historyPair();

  try {
    const local = rectangle('a', { x: 10, version: 5 }); f.local(local); f.toPeer();
    f.b.transact(() => {
      if (mode === 'change and restore') f.rootsB.elements.set('a', { ...local, x: 900 });
      f.rootsB.elements.set('a', structuredClone(local));
    }, BOARD_LOCAL_ORIGIN);
    f.fromPeer(); expect(f.rootsA.elements.get('a')).toEqual(local);
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['a'] }); expect(f.rootsA.elements.get('a')).toEqual(local);
  } finally { f.dispose(); }
});

test('BRD-251 one fully conflicted gesture consumes one action and leaves the older gesture for the next undo', () => {
  const f = historyPair();

  try {
    f.local(rectangle('b', { y: 100, version: 5 })); f.local(rectangle('a', { x: 10, version: 5 })); f.toPeer();
    f.peer(rectangle('a', { x: 900, version: 6 })); f.fromPeer();
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['a'] }); expect(element(f.rootsA.elements, 'b').y).toBe(100);
    expect(f.history.canUndo()).toBe(true); expect(f.history.undo()).toEqual({ applied: ['b'], skipped: [] });
    expect(element(f.rootsA.elements, 'b').y).toBe(0); expect(element(f.rootsA.elements, 'a').x).toBe(900);
  } finally { f.dispose(); }
});

test('BRD-252 a peer write inside a gesture becomes the earliest safe whole-element state to restore', () => {
  const f = historyPair();

  try {
    f.history.beginGesture(); f.local(rectangle('a', { x: 10, version: 5 })); f.toPeer();
    f.peer(rectangle('a', { x: 10, y: 300, version: 6 })); f.fromPeer();
    f.local(rectangle('a', { x: 20, y: 300, version: 7 })); f.history.finishGesture();
    expect(f.history.undo()).toEqual({ applied: ['a'], skipped: [] });
    expect(element(f.rootsA.elements, 'a')).toMatchObject({ x: 10, y: 300 });
    f.toPeer(); expect(element(f.rootsB.elements, 'a')).toMatchObject({ x: 10, y: 300 });
    expect(f.history.canUndo()).toBe(false);
  } finally { f.dispose(); }
});

test('BRD-239/243 an assistant-origin write in the same Y.Doc remains foreign to local undo', () => {
  const f = historyPair();

  try {
    f.local(rectangle('a', { x: 10, version: 5 }));
    f.a.transact(() => f.rootsA.elements.set('a', rectangle('a', { x: 50, version: 6 })), 'assistant-write');
    expect(f.history.undo()).toEqual({ applied: [], skipped: ['a'] }); expect(element(f.rootsA.elements, 'a').x).toBe(50);
    expect(f.history.canUndo()).toBe(false);
  } finally { f.dispose(); }
});

test('BRD-241/242/251 a fully conflicted redo does not silently redo an older gesture', () => {
  const f = historyPair();

  try {
    f.local(rectangle('b', { y: 100, version: 5 })); f.local(rectangle('a', { x: 10, version: 5 }));
    f.history.undo(); f.history.undo(); f.toPeer();
    const peer = element(f.rootsB.elements, 'b'); f.peer({ ...peer, y: 500, version: peer.version + 1 }); f.fromPeer();
    expect(f.history.redo()).toEqual({ applied: [], skipped: ['b'] }); expect(element(f.rootsA.elements, 'a').x).toBe(0);
    expect(f.history.canRedo()).toBe(true); expect(f.history.redo()).toEqual({ applied: ['a'], skipped: [] });
    expect(element(f.rootsA.elements, 'a').x).toBe(10); expect(element(f.rootsA.elements, 'b').y).toBe(500);
  } finally { f.dispose(); }
});
