// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { installSession } from '../app/fk/session/unauthorized';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Y from 'yjs';
import { createLocalPage, localPageMeta, resetLocalPagesForTests } from '../app/offline/localPages';
import { emitLocalPageSynced } from '../app/offline/events';
import { mountedEditorView } from './scroll-to-heading';

const transport = vi.hoisted(() => ({
  docs: [] as import('yjs').Doc[],
  acknowledged: Promise.resolve(true),
  requested: () => {},
}));

vi.mock('../app/auth/AuthProvider', () => ({ useAuthOptional: () => null }));

vi.mock('../app/collabIdentity', () => ({ useOptionalSessionUser: () => null }));

vi.mock('../emoji', () => ({ useEmojiFavorites: () => ({ favorites: [] }) }));

vi.mock('../markdown', () => ({ Markdown: () => null }));

vi.mock('../app/collabAck', () => ({
  trackServerAck: () => ({
    isConfirmed: () => true,
    pendingSince: () => null,
    subscribe: () => () => {},
    whenConfirmed: () => {
      transport.requested();

      return transport.acknowledged;
    },
    probe() {},
    dispose() {},
  }),
}));

vi.mock('y-websocket', async () => {
  const { Awareness } = await import('y-protocols/awareness');

  return {
    WebsocketProvider: class {
      awareness: InstanceType<typeof Awareness>;
      synced = true;
      wsconnected = false;
      wsconnecting = false;
      serverUrl: string;
      roomname: string;
      bcChannel = '';
      constructor(url: string, id: string, doc: Y.Doc) {
        this.serverUrl = url;
        this.roomname = id;
        this.awareness = new Awareness(doc);
        transport.docs.push(doc);
      }
      on() {}
      off() {}
      connect() {
        this.wsconnected = true;
      }
      disconnect() {
        this.wsconnected = false;
      }
      destroy() {
        this.awareness.destroy();
      }
    },
  };
});

await i18next.use(initReactI18next).init({ lng: 'en', resources: {}, interpolation: { escapeValue: false } });

Range.prototype.getClientRects = () => Object.assign([], { item: () => null });

Range.prototype.getBoundingClientRect = () => new DOMRect();

const { PageEditor } = await import('./index');

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
});

afterEach(() => {
  cleanup();
  resetLocalPagesForTests();
  transport.docs = [];
  localStorage.clear();
});

it('FR7: typing across a paused ID handoff keeps the document, view and caret', async () => {
  const local = await createLocalPage({ space: 'example', parentPath: '', title: 'Offline', kind: 'doc' });
  let acknowledge!: (value: boolean) => void, reached!: () => void;
  transport.acknowledged = new Promise((r) => {
    acknowledge = r;
  });

  const waiting = new Promise<void>((r) => {
    reached = r;
  });

  transport.requested = reached;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

  const editor = (id: string) => (
    <QueryClientProvider client={client}>
      <PageEditor
        pageId={id}
        space="example"
        pagePath={id === local.id ? 'draft.md' : 'offline.md'}
        title="Offline"
        collabUrl="ws://example.test/collab"
        defaultMode="source"
      />
    </QueryClientProvider>
  );

  const rendered = render(editor(local.id));
  await waitFor(() => expect(mountedEditorView()).not.toBeNull());
  const view = mountedEditorView()!;
  const doc = transport.docs[0];

  const type = (text: string) =>
    act(() => {
      const active = mountedEditorView()!;
      const at = active.state.selection.main.head;
      active.dispatch({ changes: { from: at, insert: text }, selection: { anchor: at + text.length }, userEvent: 'input.type' });
    });

  act(() => {
    view.focus();
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  });
  type('\n\nbefore');
  const assignment = emitLocalPageSynced({ ...localPageMeta(local), id: 'SERVER_PAGE', path: 'offline.md' }, local.id);
  await waiting;
  type(' during');
  const caret = view.state.selection.main.head;
  await act(async () => {
    acknowledge(true);
    await assignment;
  });
  rendered.rerender(editor('SERVER_PAGE'));
  await act(async () => {
    await Promise.resolve();
  });
  expect(transport.docs).toHaveLength(1);
  expect(mountedEditorView()).toBe(view);
  expect(view.state.selection.main.head).toBe(caret);
  type(' after');
  expect(doc.getText('content').toString()).toContain('before during after');
  expect(view.hasFocus).toBe(true);
});
