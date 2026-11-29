import type { AuthState, TreeNode } from '@shared/contracts';
import { focusManager } from '@tanstack/react-query';
import i18next from 'i18next';
import { configure, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { NavigationRequest } from '../../fk/root/location';
import { requestNavigation } from '../../fk/root/navigation';
import { backgroundApiFixtures, signedInFixture } from '../../fk/root/acceptance.steps';
import { startApplication } from '../../fk/root/program';
import { jsonResponse } from '../../fk/network.steps';

/** Fixtures of the space `eng`, shaped as the server's tree endpoint sends them. */
export const MINUTE = 60_000;

export const ago = (minutes: number): string => new Date(Date.now() - minutes * MINUTE).toISOString();

export const page = (id: string, path: string, title: string, updatedAt: string, children: TreeNode[] = [], extra: Partial<TreeNode> = {}): TreeNode => ({
  id,
  space: 'eng',
  path,
  kind: 'doc',
  title,
  order: 0,
  status: 'published',
  updatedAt,
  children,
  ...extra,
});

export const folder = (path: string, title: string, children: TreeNode[], updatedAt = ago(1)): TreeNode => ({
  id: `dir:${path}`,
  space: 'eng',
  path,
  kind: 'folder',
  title,
  order: 0,
  status: 'published',
  updatedAt,
  children,
});

/** The tree endpoint wraps the whole space in one root folder with the empty path. */
export const rootOf = (children: TreeNode[]): TreeNode[] => [folder('', 'Engineering', children)];

export const HOME = (updatedAt = ago(60)) => page('home', 'index.md', 'Engineering', updatedAt);

export const base = (id: string, updatedAt = ago(2)) => page(id, `${id}.base`, id, updatedAt, [], { kind: 'base' });

type Reply = Response | Promise<Response>;

export type Handler = (url: URL, init?: RequestInit) => Reply;

/** Either a body, or `{ status }` for a refusal, or a function that decides. */
type Answer = unknown;

const refusal = (status: number) => jsonResponse({ error: 'refused by the server' }, status);

const isStatus = (value: unknown): value is { status: number } => typeof value === 'object' && value !== null && 'status' in value;

const answer = (value: Answer): Reply => (isStatus(value) ? refusal(value.status) : jsonResponse(value));

export interface World {
  role?: AuthState['memberships'][string] | null;
  /** The answer of `GET /api/resolve`: the page, or `{ status }`. */
  resolve?: Answer;
  tree?: TreeNode[] | { status: number };
  /** The `home` field of the tree answer: a root page the tree names beside its list. */
  home?: TreeNode;
  history?: Array<{ rev: number; createdAt: string }> | { status: number };
  people?: number | { status: number };
  assistant?: 'off' | 'bedrock' | { status: number };
  conversations?: number | { status: number };
  bases?: Record<string, string[]>;
  importJobId?: string;
  spaces?: Answer;
  /** `METHOD /path` to a handler: replaces the default answer, for held, failing or counted requests. */
  handlers?: Record<string, Handler>;
  at?: string;
  /** The interface language the person's account carries. */
  lang?: string;
}

/**
 * The shipped root application on a fake server. Only `fetch` is stubbed. The root page (`PageContent`) is a React island
 * that each test file replaces with its id, so the page body is not under test, only which page the screen asks for.
 */
export function startWorld(world: World = {}) {
  window.history.replaceState(null, '', world.at ?? '/s/eng');
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => true,
    })),
  );
  vi.stubGlobal('WebSocket', undefined);
  // jsdom has no element scrolling; the shell's assistant panel asks for it.
  Element.prototype.scrollTo = () => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const role = world.role === undefined ? 'editor' : world.role;
  const log: string[] = [];

  const settings =
    world.assistant === 'off'
      ? { runtime: 'off' }
      : { runtime: 'bedrock', model: 'claude-sonnet', credentialSource: 'aws-default-chain', credentialReadiness: 'ready' };

  const defaults: Record<string, Handler> = {
    'GET /api/auth/state': () =>
      jsonResponse({ ...signedInFixture, user: { ...signedInFixture.user, lang: world.lang ?? 'en' }, memberships: role === null ? {} : { eng: role } }),
    'GET /api/spaces': () =>
      answer(
        world.spaces ?? {
          spaces: role === null ? [] : [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: role, importJobId: world.importJobId }],
          firstRun: false,
        },
      ),
    'GET /api/resolve': () => answer(world.resolve ?? { id: 'home', path: 'index.md' }),
    'GET /api/spaces/eng/tree': () =>
      isStatus(world.tree) ? refusal(world.tree.status) : jsonResponse({ tree: world.tree ?? rootOf([HOME()]), ...(world.home ? { home: world.home } : {}) }),
    'GET /api/pages/home/history': () => answer({ history: world.history ?? [{ rev: 1, createdAt: ago(120) }] }),
    'GET /api/nodes/eng': () =>
      isStatus(world.people)
        ? refusal(world.people.status)
        : jsonResponse({
            id: 'eng',
            type: 'space',
            role: 'manager',
            can: { create: role !== 'viewer', move: false, delete: false },
            space: { id: 'eng', name: 'Engineering', people: world.people ?? 1, editors: 1 },
          }),
    'GET /api/assistant/settings': () => (isStatus(world.assistant) ? refusal(world.assistant.status) : jsonResponse(settings)),
    'GET /api/assistant/conversations': () =>
      isStatus(world.conversations)
        ? refusal(world.conversations.status)
        : jsonResponse({ items: Array.from({ length: world.conversations ?? 0 }, (_, n) => ({ id: `c${n}`, title: 'Question', updatedAt: ago(5) })) }),
    'GET /api/me/stars': () => jsonResponse({ spaces: [], pages: [] }),
    'POST /api/access-requests': () => jsonResponse({ ok: true }, 201),
  };

  const handlers = { ...defaults, ...world.handlers };
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
      const key = `${method} ${url.pathname}`;
      log.push(key);
      const handler = handlers[key];

      if (handler) return Promise.resolve(handler(url, init));
      const source = /^\/api\/pages\/([^/]+)\/base\/source$/.exec(url.pathname);

      if (source && world.bases?.[source[1]]) {
        const views = world.bases[source[1]].map((type) => ({ type, name: type }));

        return Promise.resolve(jsonResponse({ source: '', etag: 'e', canEdit: true, config: { formulas: {}, properties: {}, summaries: {}, views } }));
      }

      if (url.pathname.startsWith('/api/public/')) return Promise.resolve(jsonResponse({ error: 'Not published' }, 404));

      return Promise.resolve(
        jsonResponse(backgroundApiFixtures[url.pathname] ?? { error: 'no such endpoint' }, backgroundApiFixtures[url.pathname] ? 200 : 404),
      );
    }),
  );
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = 'space-home-world';
  wrapper.append(container);
  document.body.append(wrapper);
  const app = startApplication(container);

  return {
    log,
    count: (key: string) => log.filter((entry) => entry === key).length,
    go: (url: string) => requestNavigation(NavigationRequest.Push({ url, state: null })),
    dispose: async () => {
      await app.dispose();
      wrapper.remove();
    },
  };
}

/** Registers the hooks of a test file and returns its `start`: every world it starts is disposed after the test. */
export function useWorld() {
  configure({ asyncUtilTimeout: 20000 });
  vi.setConfig({ testTimeout: 40000, hookTimeout: 60000 });
  const started: Array<ReturnType<typeof startWorld>> = [];
  // The islands load lazily: transform them before a timed body starts.
  beforeAll(async () => {
    await Promise.all([import('../../fk/shell/ReactIslands'), import('../../auth/AuthProvider'), import('../../assistant/AssistantHost')]);
  }, 60000);
  // The whole shell boots in jsdom, so a wait is generous: a slow machine must not read as a missing screen.
  beforeEach(async () => {
    await i18next.changeLanguage('en');
    localStorage.clear();
  });
  afterEach(async () => {
    for (const world of started.splice(0)) await world.dispose();
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  return (world: World = {}) => {
    const next = startWorld(world);
    started.push(next);

    return next;
  };
}

/** The shell's main area once it is drawn: the sidebar and the header repeat page names, so a screen is read here. */
export const shellMain = async () =>
  within(
    await waitFor(() => {
      const element = document.querySelector('[data-sotai-main]');

      if (!(element instanceof HTMLElement)) throw new Error('the shell main is not drawn');

      return element;
    }),
  );

/** The panel under the page or the listing, once the tree has answered. */
export const findPanel = () => screen.findByRole('region', { name: 'About this space' });

/** The facts line: the page count and the newest change. */
export const factsOf = (panel: HTMLElement): string => within(panel).getByText(/^\d+ (page|pages|сторінка|сторінки|сторінок)( · |$)/).textContent ?? '';

/** The block that follows a panel heading ("Sections", "Recently updated", "Get started"). */
export const blockOf = (name: string): HTMLElement => {
  const block = screen.getByRole('heading', { name }).parentElement;

  if (!block) throw new Error(`no block for ${name}`);

  return block;
};

/** The window regains focus: the sidebar's tree observer refetches, as it does when a person returns to the tab. */
export const refocus = () => {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
};

export const answerOf = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
