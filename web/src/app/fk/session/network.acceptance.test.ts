// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { Effect, Stream } from 'effect';
import { unauthorizedStream } from './subscriptions';
import { request } from '../../api-request';
import { subscribeNotifications } from '../../notifications/socket';
import { captureSession, installSession, signalUnauthorized, UNAUTHORIZED_EVENT } from './unauthorized';

let uninstall = () => {};

afterEach(() => {
  uninstall();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('S3A2-31/32/33 delayed private 401 body retains request-start generation across replacement', async () => {
  const oldWithdraw = vi.fn();
  const newWithdraw = vi.fn();
  const events = vi.fn();
  const releaseOld = installSession({ instance: 'root', generation: 1 }, oldWithdraw);
  let body = (_: unknown) => {};

  const held = new Promise((resolve) => {
    body = resolve;
  });

  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: false, status: 401, statusText: '', json: () => held })),
  );
  window.addEventListener(UNAUTHORIZED_EVENT, events);

  try {
    const pending = request('/api/private');
    await Promise.resolve();
    uninstall = installSession({ instance: 'root', generation: 2 }, newWithdraw);
    releaseOld();
    const failed = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    body({ error: 'session expired' });
    await failed;
    expect(newWithdraw).not.toHaveBeenCalled();
    expect(oldWithdraw).not.toHaveBeenCalled();
    expect(events).not.toHaveBeenCalled();
    expect(captureSession()).toEqual({ instance: 'root', generation: 2 });
  } finally {
    window.removeEventListener(UNAUTHORIZED_EVENT, events);
  }
});

test.each([
  ['/api/public/spaces/docs', 401, false],
  ['/api/invite/token', 401, false],
  ['/api/private', 403, true],
] as const)('S3A2-37/41/43 capability failure %s %i cannot retire a separately authenticated session', async (url, status, session) => {
  const withdraw = vi.fn();
  uninstall = installSession({ instance: 'root', generation: 2 }, withdraw);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: 'refused' }), { status }))),
  );
  await expect(request(url, {}, { session, retry: false })).rejects.toMatchObject({ status });
  expect(withdraw).not.toHaveBeenCalled();
  expect(captureSession()).toEqual({ instance: 'root', generation: 2 });
});

class Socket {
  static CLOSED = 3;
  static created: Socket[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  constructor(readonly url: string) {
    Socket.created.push(this);
  }
  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000 });
  }
}

test.each([false, true])('S3A2-42/63/76 socket 4401 keeps its generation (replacement=%s) and never reconnects after stop', async (replacement) => {
  vi.useFakeTimers();
  Socket.created = [];
  vi.stubGlobal('WebSocket', Socket);
  const old = { instance: 'root', generation: 1 };
  const oldWithdraw = vi.fn();
  const releaseOld = installSession(old, oldWithdraw);
  const controller = new AbortController();
  const frames = vi.fn();
  const stopped = subscribeNotifications({ signal: controller.signal, onEvent: frames, onUnauthorized: () => signalUnauthorized(old) });
  const currentWithdraw = vi.fn();

  if (replacement) {
    uninstall = installSession({ instance: 'root', generation: 2 }, currentWithdraw);
    releaseOld();
  } else uninstall = releaseOld;
  Socket.created[0].onclose?.({ code: 4401 });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(currentWithdraw).not.toHaveBeenCalled();
  expect(oldWithdraw).toHaveBeenCalledTimes(replacement ? 0 : 1);
  expect(Socket.created).toHaveLength(1);
  expect(frames).not.toHaveBeenCalled();
  controller.abort();
  await stopped;
  expect(vi.getTimerCount()).toBe(0);
});

test('S3A2-64/65/76 socket drops malformed frames and closes before stop acknowledges', async () => {
  Socket.created = [];
  vi.stubGlobal('WebSocket', Socket);
  const controller = new AbortController();
  const frames = vi.fn();
  const stopped = subscribeNotifications({ signal: controller.signal, onEvent: frames });
  const socket = Socket.created[0];

  for (const frame of ['invalid json', '{}', '{"type":"ping"}', '{"type":"timer","rev":"bad"}']) socket.onmessage?.({ data: frame });
  expect(frames).not.toHaveBeenCalled();
  let acknowledge = () => {};

  socket.close = () => {
    acknowledge = () => {
      socket.readyState = 3;
      socket.onclose?.({ code: 1000 });
    };
  };

  const done = vi.fn();
  void stopped.then(done);
  controller.abort();
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  acknowledge();
  await stopped;
  expect(done).toHaveBeenCalledTimes(1);
  expect(socket.onmessage).toBeNull();
});

test('S3A2-36/44 unauthorized subscription ignores untagged, malformed and foreign-root events', async () => {
  const listener = vi.spyOn(window, 'addEventListener');
  const result = Effect.runPromise(unauthorizedStream('root').pipe(Stream.take(1), Stream.runCollect));

  for (let n = 0; n < 20 && !listener.mock.calls.some(([name]) => name === UNAUTHORIZED_EVENT); n++) await new Promise((resolve) => setTimeout(resolve, 0));
  expect(listener.mock.calls.some(([name]) => name === UNAUTHORIZED_EVENT)).toBe(true);
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));

  for (const detail of [null, { generation: '7', instance: 'root' }, { generation: 2, instance: 'foreign' }])
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail }));
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { instance: 'root', generation: 7 } }));
  expect(await result).toEqual([{ _tag: 'Unauthorized', generation: 7 }]);
  listener.mockRestore();
});
