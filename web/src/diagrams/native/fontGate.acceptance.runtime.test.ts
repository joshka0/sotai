// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { textElement } from '../board.acceptance.steps';
import { createBoardFontGate } from './fontGate';

const fonts = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock('./fonts', () => ({ loadBoardFonts: fonts.load }));

afterEach(() => {
  fonts.load.mockReset();
  vi.useRealTimers();
});

function deferred() {
  let resolve = () => {};

  const promise = new Promise<void>((yes) => {
    resolve = yes;
  });

  return { promise, resolve };
}

function fixture() {
  const controller = new AbortController();
  const onReady = vi.fn();
  const onPending = vi.fn();
  const onFailed = vi.fn();
  const gate = createBoardFontGate(document, controller.signal, { onReady, onPending, onFailed });

  return { gate, controller, onReady, onPending, onFailed };
}

test('BRD-272 font measurement admission stays closed until the current required font request completes', async () => {
  const held = deferred();
  fonts.load.mockReturnValue(held.promise);
  const f = fixture();
  const source = [textElement()];

  try {
    expect(f.gate.ensure(source)).toBe(false);
    expect(f.gate.isPending()).toBe(true);
    expect(f.onPending).toHaveBeenCalledWith(true);
    await vi.waitFor(() => expect(fonts.load).toHaveBeenCalledOnce());
    held.resolve();
    await vi.waitFor(() => expect(f.onReady).toHaveBeenCalledOnce());
    expect(f.gate.ensure(source)).toBe(true);
    expect(f.gate.isPending()).toBe(false);
  } finally {
    f.gate.close();
  }
});

test('BRD-064/273 superseded and retired font completions cannot reopen the board', async () => {
  const first = deferred();
  const next = deferred();
  fonts.load.mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
  const f = fixture();

  try {
    f.gate.ensure([textElement('first', { text: 'First' })]);
    await vi.waitFor(() => expect(fonts.load).toHaveBeenCalledTimes(1));
    f.gate.ensure([textElement('next', { text: 'Next' })]);
    await vi.waitFor(() => expect(fonts.load).toHaveBeenCalledTimes(2));
    first.resolve();
    await Promise.resolve();
    expect(f.onReady).not.toHaveBeenCalled();
    expect(f.gate.isPending()).toBe(true);
    f.gate.close();
    next.resolve();
    await Promise.resolve();
    expect(f.onReady).not.toHaveBeenCalled();
    expect(f.onFailed).not.toHaveBeenCalled();
    expect(f.gate.ensure([textElement()])).toBe(false);
  } finally {
    f.gate.close();
  }
});

test('BRD-273 stalled font loading fails once at 30 seconds and late completion stays fenced', async () => {
  vi.useFakeTimers();
  const held = deferred();
  fonts.load.mockReturnValue(held.promise);
  const f = fixture();

  try {
    f.gate.ensure([textElement()]);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(f.onFailed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(f.onFailed).toHaveBeenCalledOnce();
    expect(f.gate.isPending()).toBe(false);
    held.resolve();
    await vi.advanceTimersByTimeAsync(1);
    expect(f.onReady).not.toHaveBeenCalled();
    expect(f.onFailed).toHaveBeenCalledOnce();
  } finally {
    f.gate.close();
  }
});
