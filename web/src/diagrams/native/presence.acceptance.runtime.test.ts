// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { readBoardPeers, throttledPointerPublisher } from '../boardPresence';
import { attachBoardPresenceInput } from './presenceInput';
import { drawBoardPresence } from './presenceDraw';
import { canvasEnvironment } from './batch3.acceptance.steps';
import { browserEnvironment, clearRooms, openFixtureRoom, rooms } from './acceptance.steps';

afterEach(() => { clearRooms(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('BRD-049/054/055 real awareness wire keeps same-account tabs distinct and never includes self', () => {
  const docs = [new Y.Doc(), new Y.Doc(), new Y.Doc()]; const peers = docs.map(doc => new Awareness(doc));

  try {
    for (const peer of peers) peer.setLocalState({ user: { id: 'same-user', name: 'Casey', color: '#123456', colorLight: '#abcdef' }, cursor: { x: 20, y: 30, tool: 'pointer', button: 'down' } });

    for (const remote of peers.slice(1)) applyAwarenessUpdate(peers[0], encodeAwarenessUpdate(remote, [remote.clientID]), 'wire');
    const found = readBoardPeers(peers[0]); expect(found).toHaveLength(2); expect(new Set(found.map(p => p.clientId)).size).toBe(2);
    expect(found.some(p => p.clientId === peers[0].clientID)).toBe(false); expect(found.map(p => p.cursor)).toEqual([{ x: 20, y: 30, tool: 'pointer', button: 'down' }, { x: 20, y: 30, tool: 'pointer', button: 'down' }]);
    expect(docs.map(doc => [...doc.share.keys()])).toEqual([[], [], []]);
  } finally { peers.forEach(p => p.destroy()); docs.forEach(d => d.destroy()); }
});

test.each([NaN, Infinity, -Infinity, '20', null])('BRD-053 malformed cursor coordinate %s cannot poison valid peers', value => {
  const doc = new Y.Doc(); const awareness = new Awareness(doc);

  try {
    awareness.getStates().set(1, { user: { name: 'Peer', color: '#112233' }, cursor: { x: value, y: 20 } });
    awareness.getStates().set(2, { cursor: { x: 5, y: 7 } });
    const peers = readBoardPeers(awareness); expect(peers.find(p => p.clientId === 1)?.cursor).toBeNull();
    expect(peers.find(p => p.clientId === 2)).toMatchObject({ user: { name: 'Someone' }, cursor: { x: 5, y: 7, tool: 'pointer', button: 'up' } });
  } finally { awareness.destroy(); doc.destroy(); }
});

test('BRD-050/051 native pointer coordinates account for canvas offset, pan and zoom, then clear on leave', () => {
  browserEnvironment(); const canvas = document.createElement('canvas'); vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 80, 800, 600));
  const publish = vi.fn(); let active = true;
  const close = attachBoardPresenceInput(canvas, { active: () => active, viewport: () => ({ zoom: 2, scrollX: -30, scrollY: 40 }), publish });
  canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 250, clientY: 280, buttons: 1 }));
  expect(publish).toHaveBeenLastCalledWith({ x: 130, y: 60, tool: 'pointer', button: 'down' });
  canvas.dispatchEvent(new PointerEvent('pointerleave')); expect(publish).toHaveBeenLastCalledWith(null);
  active = false; const count = publish.mock.calls.length; canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 300 })); expect(publish).toHaveBeenCalledTimes(count);
  close(); active = true; canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 200 })); expect(publish).toHaveBeenCalledTimes(count);
});

test('BRD-052 canceled trailing pointer update cannot republish a retired cursor', async () => {
  vi.useFakeTimers(); vi.setSystemTime(1000);
  openFixtureRoom({ pageId: 'presence', collabUrl: 'ws://example.invalid', getSpace: () => 'eng', getIdentity: () => ({ name: 'Casey', color: '#123456', colorLight: '#abcdef' }), onReady() {} });
  const session = rooms[0].session; const publisher = throttledPointerPublisher(session);
  publisher.publish({ x: 10, y: 20, tool: 'pointer', button: 'up' });
  publisher.publish({ x: 50, y: 60, tool: 'pointer', button: 'down' }); publisher.cancel(); session.awareness.setLocalStateField('cursor', null);
  await vi.advanceTimersByTimeAsync(100); expect(session.awareness.getLocalState()?.cursor).toBeNull(); expect(session.elements.size).toBe(0);
});

test('BRD-049/050/053 native presence draws a finite peer in camera coordinates and rejects nonfinite or distant cursors', () => {
  const { context, browserContext } = canvasEnvironment(); const user = { name: 'Peer 🧭', color: '#123456', colorLight: '#abcdef' };
  drawBoardPresence(browserContext, { zoom: 2, scrollX: -20, scrollY: 10 }, [
    { clientId: 1, user, cursor: { x: 100, y: 50, tool: 'pointer', button: 'up' } },
    { clientId: 2, user: { ...user, name: 'Invalid' }, cursor: { x: NaN, y: 0, tool: 'pointer', button: 'up' } },
    { clientId: 3, user: { ...user, name: 'Outside' }, cursor: { x: 1e6, y: 0, tool: 'pointer', button: 'up' } },
  ], { width: 800, height: 600 });
  expect(context.translate).toHaveBeenCalledExactlyOnceWith(80, 60); expect(context.scale).toHaveBeenCalledWith(0.5, 0.5);
  expect(context.fillText).toHaveBeenCalledExactlyOnceWith('Peer 🧭', 18, 26);
});
