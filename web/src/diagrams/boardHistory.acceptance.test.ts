// @vitest-environment node
import { expect, test } from 'vitest';
import * as Y from 'yjs';
import { createBoardHistory } from './boardHistory';
import { BOARD_LOCAL_ORIGIN, boardRoots } from './boardYdoc';
import { element, historyPair, rectangle, textElement } from './board.acceptance.steps';

test.each([
  ['move', rectangle('a'), rectangle('a', { x: 120, y: -35, version: 5 })],
  ['resize', rectangle('a'), rectangle('a', { width: 240, height: 75, version: 5 })],
  ['style', rectangle('a'), rectangle('a', { backgroundColor: '#aabbcc', opacity: 45, version: 5 })],
  ['text', textElement('a'), textElement('a', { text: 'A\nEdited whole text', originalText: 'A\nEdited whole text', version: 5 })],
  ['delete', rectangle('a'), rectangle('a', { isDeleted: true, version: 5 })],
] as const)('BRD-020/022/163/168/244 %s undo and redo restore the whole element with newer versions', (_name, before, after) => {
  const f = historyPair([before]);

  try {
    expect(f.history.canUndo()).toBe(false); f.local(after); f.toPeer();
    expect(f.history.canUndo()).toBe(true); expect(f.peerHistory.canUndo()).toBe(false);
    expect(f.history.undo()).toEqual({ applied: ['a'], skipped: [] });
    const undone = element(f.rootsA.elements, 'a');
    const { version: _bv, versionNonce: _bn, updated: _bu, ...beforeContent } = before;
    const { version: _uv, versionNonce: _un, updated: _uu, ...undoneContent } = undone;
    expect(undoneContent).toEqual(beforeContent); expect(undone.version).toBeGreaterThan(after.version);
    f.toPeer(); expect(element(f.rootsB.elements, 'a')).toEqual(undone);
    expect(f.history.canUndo()).toBe(false); expect(f.history.canRedo()).toBe(true);
    expect(f.history.redo()).toEqual({ applied: ['a'], skipped: [] });
    const redone = element(f.rootsA.elements, 'a');
    const { version: _av, versionNonce: _an, updated: _au, ...afterContent } = after;
    const { version: _rv, versionNonce: _rn, updated: _ru, ...redoneContent } = redone;
    expect(redoneContent).toEqual(afterContent); expect(redone.version).toBeGreaterThan(undone.version);
    f.toPeer(); expect(element(f.rootsB.elements, 'a')).toEqual(redone);
    expect(f.history.canRedo()).toBe(false); expect(f.peerHistory.canUndo()).toBe(false);
  } finally { f.dispose(); }
});

test('BRD-026/163/168 undo creation keeps a tombstone; redo restores the same ID and preserved fields', () => {
  const created = { ...rectangle('created'), importedExtension: { revision: 'legacy', bytes: [3, 1, 4] } };
  const f = historyPair([]);

  try {
    f.local(created); expect(f.history.undo()).toEqual({ applied: ['created'], skipped: [] });
    expect(f.rootsA.elements.get('created')).toMatchObject({ id: 'created', isDeleted: true, importedExtension: created.importedExtension });
    expect(f.history.redo()).toEqual({ applied: ['created'], skipped: [] });
    expect(f.rootsA.elements.get('created')).toMatchObject({ id: 'created', isDeleted: false, importedExtension: created.importedExtension });
    f.toPeer(); expect(f.rootsB.elements.toJSON()).toEqual(f.rootsA.elements.toJSON());
  } finally { f.dispose(); }
});

test('BRD-163/164 explicit gestures coalesce repeated writes across several transactions into one whole step', () => {
  const f = historyPair();

  try {
    f.history.beginGesture(); f.local(rectangle('a', { x: 10, version: 5 }));
    f.local(rectangle('a', { x: 20, version: 6 }), rectangle('b', { y: 30, version: 5 })); f.history.finishGesture();
    expect(f.history.undo()).toEqual({ applied: ['a', 'b'], skipped: [] });
    expect(element(f.rootsA.elements, 'a').x).toBe(0); expect(element(f.rootsA.elements, 'b')).toMatchObject({ x: 300, y: 0 });
    expect(f.history.canUndo()).toBe(false); expect(f.history.redo()).toEqual({ applied: ['a', 'b'], skipped: [] });
    expect(element(f.rootsA.elements, 'a').x).toBe(20); expect(element(f.rootsA.elements, 'b').y).toBe(30);
  } finally { f.dispose(); }
});

test('BRD-163/253 undo and redo traverse earlier gestures on the same unchanged element', () => {
  const f = historyPair();

  try {
    f.local(rectangle('a', { x: 10, version: 5 })); f.local(rectangle('a', { x: 20, version: 6 }));
    f.history.undo(); expect(element(f.rootsA.elements, 'a').x).toBe(10);
    f.history.undo(); expect(element(f.rootsA.elements, 'a').x).toBe(0); expect(f.history.canUndo()).toBe(false);
    f.history.redo(); expect(element(f.rootsA.elements, 'a').x).toBe(10);
    f.history.redo(); expect(element(f.rootsA.elements, 'a').x).toBe(20); expect(f.history.canRedo()).toBe(false);
  } finally { f.dispose(); }
});

test('BRD-169/254 a new local edit invalidates redo without capturing another board or session', () => {
  const f = historyPair(); const other = historyPair();

  try {
    f.local(rectangle('a', { x: 10, version: 5 })); f.history.undo(); expect(f.history.canRedo()).toBe(true);
    f.local(rectangle('b', { x: 400, version: 5 })); expect(f.history.canRedo()).toBe(false);
    expect(f.history.redo()).toEqual({ applied: [], skipped: [] }); expect(element(f.rootsA.elements, 'a').x).toBe(0);
    expect(other.history.canUndo()).toBe(false); expect(element(other.rootsA.elements, 'b').x).toBe(300);
    f.history.dispose(); f.local(rectangle('a', { x: 800, version: 20 }));
    expect(f.history.undo()).toEqual({ applied: [], skipped: [] }); expect(f.history.canUndo()).toBe(false);
    expect(other.history.canUndo()).toBe(false);
  } finally { f.dispose(); other.dispose(); }
});

test('BRD-021/036/243 history changes only its element root and does not capture empty gestures or metadata', () => {
  const f = historyPair();

  try {
    f.history.beginGesture(); f.history.finishGesture();
    f.a.transact(() => { f.rootsA.board.set('viewBackgroundColor', '#abcdef'); f.rootsA.files.set('asset', { dataURL: 'data:image/png;base64,AA==' }); f.rootsA.reactions.set('reaction', { at: 1 }); }, BOARD_LOCAL_ORIGIN);
    expect(f.history.canUndo()).toBe(false); f.local(rectangle('a', { x: 50, version: 5 })); f.history.undo();
    expect(f.rootsA.board.toJSON()).toEqual({ viewBackgroundColor: '#abcdef' });
    expect(f.rootsA.files.toJSON()).toEqual({ asset: { dataURL: 'data:image/png;base64,AA==' } });
    expect(f.rootsA.reactions.toJSON()).toEqual({ reaction: { at: 1 } });
  } finally { f.dispose(); }
});

test('BRD-021/243 history refuses an element map from another document', () => {
  const a = new Y.Doc(); const b = new Y.Doc();

  try { expect(() => createBoardHistory(a, boardRoots(b).elements)).toThrow('Board history requires the scene document'); }
  finally { a.destroy(); b.destroy(); }
});
