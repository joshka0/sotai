// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { Effect, Stream } from 'effect';
import { requestSearch } from '../../../markdown/searchEvent';
import { installSession, retireSession } from '../session/unauthorized';
import { update } from '../root/update';
import { Message as RootMessage } from '../root/message';
import { shellRoot } from './acceptance.steps';
import { shellEvents } from './subscriptions';

async function withKeys(
  run: (fixture: {
    target: (tag?: string, editable?: boolean) => HTMLElement;
    key: (element: HTMLElement, init: KeyboardEventInit) => KeyboardEvent;
    state: () => ReturnType<typeof shellRoot>;
    retire: () => void;
    stop: () => Promise<void>;
  }) => Promise<void>,
) {
  window.history.replaceState(null, '', '/s/eng/p/current');
  const stamp = { instance: 'shell-shortcut-acceptance', generation: 1 };
  const uninstall = installSession(stamp, () => {});
  const controller = new AbortController();
  const additions = vi.spyOn(document, 'addEventListener');
  const elements: HTMLElement[] = [];
  let current = shellRoot();

  const worker = Effect.runPromise(
    shellEvents(stamp.instance, stamp.generation, 2, location.pathname).pipe(
      Stream.runForEach((event) =>
        Effect.sync(() => {
          current = update(current, RootMessage.Bridge({ event })).model;
        }),
      ),
    ),
    { signal: controller.signal },
  ).catch((error) => {
    if (!controller.signal.aborted) throw error;
  });

  const stop = async () => {
    controller.abort();
    await worker;
  };

  try {
    await vi.waitFor(() => expect(additions.mock.calls.filter(([name]) => name === 'keydown')).toHaveLength(2));
    await run({
      state: () => current,
      retire: () => {
        retireSession(stamp);
      },
      stop,
      target: (tag = 'button', editable = false) => {
        const element = document.createElement(tag);

        if (editable) element.setAttribute('contenteditable', 'true');
        document.body.append(element);
        elements.push(element);

        return element;
      },
      key: (element, init) => {
        const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
        element.dispatchEvent(event);

        return event;
      },
    });
  } finally {
    await stop();
    uninstall();
    additions.mockRestore();

    for (const element of elements) element.remove();
    window.history.replaceState(null, '', '/');
  }
}

test.each(['input', 'textarea', 'select', 'button', 'editable'])('S3B-44/51 Cmd+K opens empty search from %s and takes the event', (tag) =>
  withKeys(async (fixture) => {
    const element = fixture.target(tag === 'editable' ? 'div' : tag, tag === 'editable');
    const event = fixture.key(element, { key: 'k', code: 'KeyK', metaKey: true });
    await vi.waitFor(() => expect(fixture.state().shell.searchOpen).toBe(true));
    expect(fixture.state().shell.searchQuery).toBe('');
    expect(fixture.state().shell.searchVersion).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  }),
);

test('S3B-44 Ctrl+K works through an editor handler that already prevented the key', () =>
  withKeys(async (fixture) => {
    const editor = fixture.target('div', true);
    editor.addEventListener('keydown', (event) => event.preventDefault());
    fixture.key(editor, { key: 'K', ctrlKey: true });
    await vi.waitFor(() => expect(fixture.state().shell.searchOpen).toBe(true));
    expect(fixture.state().shell.searchVersion).toBe(1);
  }));

test.each(['input', 'textarea', 'select', 'editable'])('S3B-45 Cmd+B remains with the %s target', (tag) =>
  withKeys(async (fixture) => {
    const event = fixture.key(fixture.target(tag === 'editable' ? 'div' : tag, tag === 'editable'), { key: 'b', metaKey: true });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.collapsed).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  }),
);

test('S3B-45 a descendant handler can retain Ctrl+B before the shell bubble handler', () =>
  withKeys(async (fixture) => {
    const target = fixture.target();
    target.addEventListener('keydown', (event) => event.preventDefault());
    fixture.key(target, { key: 'b', ctrlKey: true });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.collapsed).toBe(false);
  }));

test.each([{ metaKey: true }, { ctrlKey: true }])('S3B-25/46 an unmodified outside-editor shortcut toggles once (%j)', (modifier) =>
  withKeys(async (fixture) => {
    const event = fixture.key(fixture.target(), { key: 'b', ...modifier });
    await vi.waitFor(() => expect(fixture.state().shell.collapsed).toBe(true));
    expect(fixture.state().shell.mobileOpen).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  }),
);

test.each([{ shiftKey: true }, { altKey: true }])('S3B-46 modified Cmd+B is left alone (%j)', (modifier) =>
  withKeys(async (fixture) => {
    const event = fixture.key(fixture.target(), { key: 'b', metaKey: true, ...modifier });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.collapsed).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  }),
);

test('S3B-47/48 Alt+physical KeyT captures the event before an editor can insert its typed character', () =>
  withKeys(async (fixture) => {
    const editor = fixture.target('div', true);
    let editorKeys = 0;
    editor.addEventListener('keydown', () => {
      editorKeys++;
    });
    const event = fixture.key(editor, { key: '†', code: 'KeyT', altKey: true });
    await vi.waitFor(() => expect(fixture.state().shell.collapsed).toBe(true));
    expect(editorKeys).toBe(0);
    expect(event.defaultPrevented).toBe(true);
  }));

test.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }])('S3B-48 Alt+T with another modifier does not toggle (%j)', (modifier) =>
  withKeys(async (fixture) => {
    const event = fixture.key(fixture.target('div', true), { key: 't', code: 'KeyT', altKey: true, ...modifier });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.collapsed).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  }),
);

test('S3B-47 another physical key that produces t is not mistaken for Alt+KeyT', () =>
  withKeys(async (fixture) => {
    const event = fixture.key(fixture.target('div', true), { key: 't', code: 'KeyY', altKey: true });
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.collapsed).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  }));

test('S3B-52 a reading-view nested non-ASCII tag reaches the current space search intact', () =>
  withKeys(async (fixture) => {
    requestSearch('tag:guides/日本語');
    await vi.waitFor(() => expect(fixture.state().shell.searchQuery).toBe('tag:guides/日本語'));
    expect(fixture.state().shell.searchOpen).toBe(true);
    expect(fixture.state().shell.searchVersion).toBe(1);
  }));

test.each(['route exit', 'retirement', 'stop'] as const)('S3B-49/50 a former shell cannot process shortcuts or search after %s', (mode) =>
  withKeys(async (fixture) => {
    if (mode === 'route exit') window.history.replaceState(null, '', '/public/eng');
    else if (mode === 'retirement') fixture.retire();
    else await fixture.stop();
    const target = fixture.target();
    const event = fixture.key(target, { key: 'k', metaKey: true });
    requestSearch('former private search');
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(fixture.state().shell.searchOpen).toBe(false);
    expect(fixture.state().shell.searchVersion).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  }),
);
