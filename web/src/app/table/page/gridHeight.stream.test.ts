// @vitest-environment jsdom
import { Effect, Fiber, Stream } from 'effect';
import { afterEach, expect, test, vi } from 'vitest';
import { HeightDragEvents } from './gridHeight';
import { Message } from './message';

const open: Array<() => Promise<void>> = [];

/** Runs the real stream the way the runtime does: a fiber that lives until its scope is interrupted. */
const startDrag = () => {
  const seen: Message[] = [];
  const fiber = Effect.runFork(Stream.runForEach(HeightDragEvents().f(document.body, Stream.empty), message => Effect.sync(() => { seen.push(message); })));
  const close = () => Effect.runPromise(Fiber.interrupt(fiber)).then(() => undefined);
  open.push(close);

  return { seen, close };
};

/** Lets the stream's consumer fiber run after a dispatch. */
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

const pointer = (type: string, clientY: number) => window.dispatchEvent(new PointerEvent(type, { clientY }));

afterEach(async () => { vi.restoreAllMocks(); await Promise.all(open.splice(0).map(close => close())); });

test('H06 the height drag reports the pointer height of every move, in order', async () => {
  const { seen } = startDrag();
  await settle();
  pointer('pointermove', 410);
  pointer('pointermove', 455);
  pointer('pointermove', 380);
  await settle();
  expect(seen).toEqual([Message.MovedHeightDrag({ y: 410 }), Message.MovedHeightDrag({ y: 455 }), Message.MovedHeightDrag({ y: 380 })]);
});

test('H06 a pointermove that is not a PointerEvent reports nothing', async () => {
  const { seen } = startDrag();
  await settle();
  window.dispatchEvent(new MouseEvent('pointermove', { clientY: 410 }));
  window.dispatchEvent(new Event('pointermove'));
  pointer('pointermove', 420);
  await settle();
  expect(seen).toEqual([Message.MovedHeightDrag({ y: 420 })]);
});

test('H06 pointer up reports the end of the drag', async () => {
  const { seen } = startDrag();
  await settle();
  pointer('pointerup', 455);
  await settle();
  expect(seen).toEqual([Message.EndedHeightDrag()]);
});

test('H10 pointer cancel reports a cancelled drag, not an ended one', async () => {
  const { seen } = startDrag();
  await settle();
  pointer('pointercancel', 455);
  await settle();
  expect(seen).toEqual([Message.CancelledHeightDrag()]);
});

test('H13 after release the stream stops reporting pointer moves, ups and cancels', async () => {
  const { seen, close } = startDrag();
  await settle();
  pointer('pointermove', 410);
  await settle();
  expect(seen).toEqual([Message.MovedHeightDrag({ y: 410 })]);

  await close();
  pointer('pointermove', 600);
  pointer('pointerup', 600);
  pointer('pointercancel', 600);
  await settle();
  expect(seen).toEqual([Message.MovedHeightDrag({ y: 410 })]);
});

test('H13 closing the stream removes every window listener it added', async () => {
  const added = vi.spyOn(window, 'addEventListener');
  const removed = vi.spyOn(window, 'removeEventListener');
  const { close } = startDrag();
  await settle();
  const listeners = added.mock.calls.map(([type, listener]) => ({ type, listener }));
  expect(listeners.map(({ type }) => type).sort()).toEqual(['pointercancel', 'pointermove', 'pointerup']);

  await close();

  for (const { type, listener } of listeners) expect(removed).toHaveBeenCalledWith(type, listener);
});
