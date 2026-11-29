import { expect, vi } from 'vitest';

const prewarmI18next = (await import('i18next')).default;

await import('./index');

expect(prewarmI18next.isInitialized).not.toBe(true);

vi.resetModules();

/** How the editor zone's download behaves; tests change it between calls. Every other zone downloads for real. */
export interface ZoneHooks {
  /** Called with the language and the zone's real loader. */
  editor: (lang: string, real: (lang: string) => Promise<void>) => Promise<void>;
  /** Each language the editor zone was asked to download, in order: one entry is one download. */
  editorCalls: string[];
}

export interface StateAnswer {
  status?: number;
  body?: unknown;
}

export interface BootOptions {
  stored?: string | null;
  browser?: string[];
  /** GET /api/auth/state: an answer, 'down' (the connection fails) or 'hang' (no answer until the request is aborted). */
  state?: StateAnswer | 'down' | 'hang';
  /** PATCH /api/me/preferences answers 200. */
}

/**
 * A fresh copy of the i18n module graph, as a browser tab at load time sees it: no i18next state, no download cache,
 * the given localStorage, browser languages and server. Returns the module under test with its own i18next.
 */
export async function boot(options: BootOptions = {}) {
  vi.resetModules();
  localStorage.clear();

  if (options.stored != null) localStorage.setItem('sotai:lang', options.stored);
  document.documentElement.lang = '';
  const browser = options.browser ?? ['en-US'];
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(browser);
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(browser[0] ?? 'en-US');

  const hooks: ZoneHooks = { editor: (lang, real) => real(lang), editorCalls: [] };
  vi.doMock('../editor/i18n', async (importActual) => {
    const actual = await importActual<typeof import('../editor/i18n')>();

    return {
      ...actual,
      loadLanguage: (lang: string) => {
        hooks.editorCalls.push(lang);

        return hooks.editor(lang, actual.loadLanguage);
      },
    };
  });

  const answer = options.state ?? { body: { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false } } };

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/state') {
      if (answer === 'down') throw new TypeError('Failed to fetch');

      if (answer === 'hang') {
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason ?? new Error('aborted')));
        });
      }

      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status ?? 200, headers: { 'content-type': 'application/json' } });
    }

    if (url === '/api/me/preferences') return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });

    return new Response(JSON.stringify({ error: `unexpected ${url}` }), { status: 500 });
  });

  vi.stubGlobal('fetch', fetchMock);

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const index = await import('./index');
  const i18next = (await import('i18next')).default;
  const calls = (url: string) => fetchMock.mock.calls.filter(([u]) => u === url);

  return { index, i18next, hooks, fetchMock, calls, warn, error };
}

/** `boot`, then start the app with `stored` as the saved language. */
export async function startedIn(stored: string) {
  const started = await boot({ stored });
  await started.index.initI18n();

  return started;
}
