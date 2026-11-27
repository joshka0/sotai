// @vitest-environment jsdom
/**
 * Shared harness of the BoardCanvas.*.test.tsx files: the Excalidraw, collab, scheduler and download mocks, the fake
 * collab session and the mount helpers. See the header of BoardCanvas.test.tsx for what the mocks stand in for.
 */
import { useEffect } from 'react';
import { act } from '@testing-library/react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { installSession } from '../app/fk/session/unauthorized';
import i18next from 'i18next';
import { FixedSession } from '../app/fk/session/acceptance.steps';
import * as Y from 'yjs';
import BoardCanvas from './BoardCanvas';
import { resetLocalPagesForTests } from '../app/offline/localPages';
import { boardRoots } from './boardYdoc';
import './i18n/register';

const state = vi.hoisted(() => ({
  lastExcalidrawProps: {} as { viewModeEnabled?: boolean; UIOptions?: unknown },
  schedulerFlush: vi.fn(),
  fakeApi: {
    id: 'fake-excalidraw-api',
    getSceneElements: vi.fn(() => []),
    getSceneElementsIncludingDeleted: vi.fn(() => []),
    // Viewport fields (offsetLeft/offsetTop/width/height/scrollX/scrollY/zoom)
    // are here for the sticky-note palette's own coordinate math (see
    // boardStickyNotes.ts's screenToSceneCoords/sceneToScreenCoords) — a
    // plain 800x600 canvas at 100% zoom, un-scrolled, flush with the
    // viewport's own top-left corner. `someExistingKey` stays alongside them:
    // the export tests below assert it survives an appState spread via
    // toMatchObject (a PARTIAL match), so adding fields here doesn't disturb them.
    getAppState: vi.fn(() => ({
      someExistingKey: 'kept-as-is',
      offsetLeft: 0,
      offsetTop: 0,
      width: 800,
      height: 600,
      scrollX: 0,
      scrollY: 0,
      zoom: { value: 1 },
    })),
    getFiles: vi.fn(() => ({})),
    updateScene: vi.fn(),
    addFiles: vi.fn(),
    setActiveTool: vi.fn(),
  },
  lastUseHandleLibraryArgs: undefined as { excalidrawAPI: unknown } | undefined,
  // Each takes an explicit (unused) `_opts` param so vi.fn() infers a
  // one-argument call signature — without it, TS infers `[]` from the
  // implementation's own arity and `.mock.calls[0][0]` stops type-checking
  // below, even though the real functions are always called with one options
  // object (that's the whole point of asserting on it).
  exportToSvg: vi.fn(async (_opts: unknown) => ({ outerHTML: '<svg data-fake-export="1"></svg>' })),
  exportToBlob: vi.fn(async (_opts: unknown) => new Blob(['fake-png-bytes'], { type: 'image/png' })),
  exportToClipboard: vi.fn(async (_opts: unknown) => {}),
  downloadBlob: vi.fn(),
  /** Fresh per mountReady() call — see the ./boardCollab mock below. */
  collabSession: null as ReturnType<typeof buildFakeSession> | null,
  /** The `space` BoardCanvas last passed to useBoardCollabSession (offline mode: what a board's unsynced edits are filed under). */
  lastSessionSpace: undefined as string | undefined,
}));

export { state };

export function buildFakeSession(pageId: string) {
  const doc = new Y.Doc();

  return {
    pageId,
    doc,
    provider: { destroy: vi.fn() } as never,
    awareness: { setLocalStateField: vi.fn(), getStates: () => new Map(), clientID: 0, on: vi.fn(), off: vi.fn() } as never,
    user: { name: 'Test User', color: '#1971c2', colorLight: '#1971c233' },
    ...boardRoots(doc),
  };
}

vi.mock('@excalidraw/excalidraw', () => ({
  Excalidraw: (props: { viewModeEnabled?: boolean; excalidrawAPI?: (api: unknown) => void }) => {
    state.lastExcalidrawProps = props;
    // Mimics the real package handing back its imperative API from an
    // effect (not synchronously during render) — calling a parent-owned
    // setState-driving callback belongs in an effect, not a child's render
    // body. Runs on every commit; BoardCanvas's own setExcalidrawApi bails
    // out on the repeat calls since `state.fakeApi` is a stable reference.
    useEffect(() => {
      props.excalidrawAPI?.(state.fakeApi);
    });

    return null;
  },
  exportToSvg: state.exportToSvg,
  exportToBlob: state.exportToBlob,
  exportToClipboard: state.exportToClipboard,
  loadFromBlob: vi.fn(async () => ({ elements: [], appState: {}, files: {} })),
  getSceneVersion: vi.fn(() => 0),
  reconcileElements: vi.fn((_local: unknown, remote: unknown) => remote),
  restoreElements: vi.fn((elements: unknown) => elements),
  CaptureUpdateAction: { IMMEDIATELY: 'IMMEDIATELY', NEVER: 'NEVER', EVENTUALLY: 'EVENTUALLY' },
  THEME: { LIGHT: 'light', DARK: 'dark' },
  MIME_TYPES: { excalidraw: 'application/vnd.excalidraw+json', png: 'image/png' },
  useHandleLibrary: vi.fn((args: { excalidrawAPI: unknown }) => {
    state.lastUseHandleLibraryArgs = args;
  }),
  // Sticky notes (board plugin): a simple passthrough is enough to keep
  // BoardCanvas's module-level import from resolving to `undefined` — see
  // boardStickyNotes.test.ts for real coverage of what these two produce,
  // and the sticky-palette-visibility test below for the one thing about the
  // feature this file itself asserts on.
  convertToExcalidrawElements: vi.fn((skeletons: unknown[]) => skeletons),
  ROUNDNESS: { LEGACY: 1, PROPORTIONAL_RADIUS: 2, ADAPTIVE_RADIUS: 3 },
}));

// Round 29: the collab session/hooks are mocked, not the Y.Doc plumbing
// underneath them — ./boardYdoc (write/read) runs for real against
// state.collabSession's own Y.Doc, so this file also exercises that it's
// wired up correctly, just not the WebsocketProvider/network part of it.
vi.mock('./boardCollab', () => ({
  useBoardCollabSession: (pageId: string, _url?: string, _params?: unknown, space?: string) => {
    state.lastSessionSpace = space;

    return pageId ? state.collabSession : null;
  },
  useBoardSynced: (session: unknown) => session !== null,
  useBoardConnectionStatus: () => 'connected' as const,
  useBoardPeers: () => [],
  publishBoardPointer: vi.fn(),
  throttledPointerPublisher: vi.fn(() => ({ publish: vi.fn(), cancel: vi.fn() })),
}));

// Isolates this file's assertions to "did BoardCanvas ask the existing
// save-cycle to flush", not "does flush() itself work" — the latter is
// already covered end to end by autosaveScheduler.test.ts. Round 29: the
// collab (non-share) path never builds this scheduler at all any more (see
// BoardCanvas.tsx) — kept mocked mainly so the share-path code path (not
// exercised by THIS file, see BoardCanvas.share.test.tsx-shaped coverage
// living directly in the component's own docblock/contract instead) still
// resolves cleanly, and so a regression that started building it again on
// the collab path would be visible via schedulerFlush unexpectedly firing.
vi.mock('./autosaveScheduler', () => ({
  createAutosaveScheduler: vi.fn(() => ({
    flush: state.schedulerFlush,
    notifyChange: vi.fn(),
    cancel: vi.fn(),
  })),
}));

// Isolates this file's assertions to "did BoardCanvas ask for the right
// blob/filename", not "does the anchor-click download mechanism itself
// work" — the latter is already covered end to end by download.test.ts.
vi.mock('./download', () => ({
  downloadBlob: state.downloadBlob,
}));

const activeRoots: Array<{ root: Root; container: HTMLElement }> = [];

/** Registers the shared hooks; call once at the top of each BoardCanvas test file. */
export function installBoardHooks(): void {
  beforeEach(() => { installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner'); });
  beforeAll(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    await i18next.changeLanguage('en');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    state.schedulerFlush.mockClear();
    state.exportToSvg.mockClear();
    state.exportToBlob.mockClear();
    state.exportToClipboard.mockClear();
    state.downloadBlob.mockClear();
    state.fakeApi.updateScene.mockClear();
    state.fakeApi.addFiles.mockClear();
    state.fakeApi.setActiveTool.mockClear();
    state.lastExcalidrawProps = {};
    state.lastUseHandleLibraryArgs = undefined;
    state.collabSession = null;
    state.lastSessionSpace = undefined;
    resetLocalPagesForTests();

    for (const { root, container } of activeRoots.splice(0)) {
      act(() => root.unmount());
      container.remove();
    }
  });
}

export interface FetchOverrides {
  title?: string;
  path?: string;
  space?: string;
}

/** Stubs the GET BoardCanvas's collab path uses purely for path/title metadata — see BoardCanvas.tsx's metadata effect. The board's SCENE comes from the (mocked) Y.Doc session, not from this response. */
export function stubFetch({ title = 'My Board', path = 'diagrams/my-board.excalidraw.svg', space }: FetchOverrides = {}) {
  const fetchMock = vi.fn(() =>
    Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ title, path, ...(space ? { space } : {}) }) }),
  );

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

/** Generous microtask+macrotask flush, matching the pattern already used in web/src/app/share/ShareButton.boardRepro.test.tsx for a fetch-driven load effect. */
export async function flushAll() {
  for (let i = 0; i < 30; i++) {
    await Promise.resolve();
  }

  await new Promise((resolve) => setTimeout(resolve, 0));

  for (let i = 0; i < 30; i++) {
    await Promise.resolve();
  }
}

// The production React island supplies the root session projection and query
// client. Keep those providers when mounting the retained board on its own.
export function renderBoard(pageId: string, onEditingChange?: (editing: boolean) => void) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return (
    <QueryClientProvider client={queryClient}>
      <FixedSession><BoardCanvas pageId={pageId} onEditingChange={onEditingChange} /></FixedSession>
    </QueryClientProvider>
  );
}

export async function mountReady(pageId = 'board-1', fetchOverrides?: FetchOverrides, onEditingChange?: (editing: boolean) => void): Promise<HTMLElement> {
  stubFetch(fetchOverrides);
  state.collabSession = buildFakeSession(pageId);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  activeRoots.push({ root, container });
  await act(async () => {
    root.render(renderBoard(pageId, onEditingChange));
    await flushAll();
  });

  return container;
}

export function modeButtons(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll('[role="radio"]'));
}

export function exportTrigger(container: HTMLElement): HTMLButtonElement {
  return container.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
}

export function exportMenuItem(container: HTMLElement, label: string): HTMLButtonElement {
  const items = Array.from(container.querySelectorAll('[role="menuitem"]')) as HTMLButtonElement[];
  const found = items.find((el) => el.textContent?.includes(label));

  if (!found) throw new Error(`export menu item "${label}" not found`);

  return found;
}
