// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createExportControl } from './exportControl';
import { snapshotBoardExport } from '../boardExportPayload';
import { rectangle } from '../board.acceptance.steps';

const jobs = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('./exportJob', () => ({ createBoardExport: jobs.create }));

function deferred<T>() {
  let resolve = (_value: T) => {};

  let reject = (_value: Error) => {};

  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });

  return { promise, resolve, reject };
}

const scene = () => snapshotBoardExport([rectangle('shape')], {});

beforeEach(() => {
  jobs.create.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  const created: Blob[] = [];
  const clicks: string[] = [];
  let current = true;
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(blob: Blob) {
        created.push(blob);

        return 'blob:acceptance';
      }
      static revokeObjectURL() {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.isConnected).toBe(true);
    clicks.push(this.download);
  });
  const controller = new AbortController();
  const finish = vi.fn();
  const control = createExportControl(document, controller.signal, { current: () => current, finish });

  return {
    control,
    controller,
    created,
    clicks,
    finish,
    retire: () => {
      current = false;
    },
  };
}

test.each(['svg', 'png'] as const)('BRD-176/179 native %s export downloads the requested bytes and filename once', async (format) => {
  const output = new Blob(['private rendered bytes'], { type: format === 'svg' ? 'image/svg+xml' : 'image/png' });
  jobs.create.mockResolvedValue(output);
  const f = fixture();
  const input = scene();
  const before = structuredClone(input);
  f.control.start(input, format, `acceptance.${format}`, 4);
  await vi.waitFor(() => expect(f.finish).toHaveBeenCalledWith(4, true));
  expect(f.created).toEqual([output]);
  expect(f.clicks).toEqual([`acceptance.${format}`]);
  expect(input).toEqual(before);
  expect(document.querySelector('a[download]')).toBeNull();
});

test('BRD-178 export failure reports failure and permits a successful retry', async () => {
  jobs.create.mockRejectedValueOnce(new Error('fixture encoder failure')).mockResolvedValueOnce(new Blob(['retry'], { type: 'image/svg+xml' }));
  const f = fixture();
  f.control.start(scene(), 'svg', 'failed.svg', 1);
  await vi.waitFor(() => expect(f.finish).toHaveBeenCalledWith(1, false));
  expect(f.clicks).toEqual([]);
  f.control.start(scene(), 'svg', 'retry.svg', 2);
  await vi.waitFor(() => expect(f.finish).toHaveBeenCalledWith(2, true));
  expect(f.clicks).toEqual(['retry.svg']);
});

test.each(['cancel', 'abort', 'replacement'] as const)('BRD-064/180 %s prevents a held export from downloading after retirement', async (reason) => {
  const held = deferred<Blob>();
  jobs.create.mockReturnValue(held.promise);
  const f = fixture();
  f.control.start(scene(), 'svg', 'private.svg', 1);
  await vi.waitFor(() => expect(jobs.create).toHaveBeenCalledOnce());

  if (reason === 'cancel') expect(f.control.cancel()).toBe(1);
  else if (reason === 'abort') f.controller.abort();
  else f.retire();
  held.resolve(new Blob(['late private bytes']));
  await vi.advanceTimersByTimeAsync(1);
  expect(f.clicks).toEqual([]);
  expect(f.created).toEqual([]);
  expect(f.finish).not.toHaveBeenCalledWith(1, true);
  f.control.cancel();
});

test('BRD-178 export timeout fails once at 60 seconds and a late encoder completion cannot download', async () => {
  const held = deferred<Blob>();
  jobs.create.mockReturnValue(held.promise);
  const f = fixture();
  f.control.start(scene(), 'png', 'stalled.png', 3);
  await vi.advanceTimersByTimeAsync(59_999);
  expect(f.finish).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(f.finish).toHaveBeenCalledExactlyOnceWith(3, false);
  held.resolve(new Blob(['late']));
  await vi.advanceTimersByTimeAsync(1);
  expect(f.clicks).toEqual([]);
  expect(f.finish).toHaveBeenCalledOnce();
});

test('BRD-068/180 an old encoder completion cannot finish or download a newer export', async () => {
  const old = deferred<Blob>();
  const next = deferred<Blob>();
  jobs.create.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  const f = fixture();
  f.control.start(scene(), 'svg', 'old.svg', 1);
  await vi.waitFor(() => expect(jobs.create).toHaveBeenCalledTimes(1));
  f.control.start(scene(), 'png', 'new.png', 2);
  await vi.waitFor(() => expect(jobs.create).toHaveBeenCalledTimes(2));
  old.resolve(new Blob(['old']));
  await vi.advanceTimersByTimeAsync(1);
  expect(f.clicks).toEqual([]);
  expect(f.finish).not.toHaveBeenCalled();
  next.resolve(new Blob(['new'], { type: 'image/png' }));
  await vi.waitFor(() => expect(f.finish).toHaveBeenCalledExactlyOnceWith(2, true));
  expect(f.clicks).toEqual(['new.png']);
});
