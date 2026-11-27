import type { AppearanceFile, AppearanceFileState, SpaceAppearanceResponse, SpacePublicSettingsResponse } from '@shared/contracts';
import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import { jsonResponse } from '../../fk/network.steps';
import { useWorld, type Handler, type World } from '../../spaceHome/page/world.steps';

/** The settings page on the shipped root application and a fake server. Only `fetch` is stubbed. */
export const start = useWorld();

export const answer = (body: unknown, status = 200) => jsonResponse(body, status);

export const APPEARANCE = 'GET /api/spaces/eng/appearance';

export const SAVE = 'PUT /api/spaces/eng/appearance';

export const PUBLIC_READ = 'GET /api/spaces/eng/public-settings';

export const PUBLIC_SAVE = 'PUT /api/spaces/eng/public-settings';

export const TREE = 'GET /api/spaces/eng/tree';

export function file(name: AppearanceFile, content: string, etag: string | null = content ? `etag-${name}` : null): AppearanceFileState {
  return { file: name, path: `docs/.sotai/${name}`, exists: etag !== null, etag, content, source: etag ? 'sotai' : 'none', warnings: [] };
}

export const SITE_JSON = '{\n  "v": 1,\n  "title": "Acme",\n  "x-custom": true\n}\n';

export function appearance(
  over: Partial<SpaceAppearanceResponse> = {},
  files: Partial<Record<AppearanceFile, AppearanceFileState>> = {},
): SpaceAppearanceResponse {
  const base: Record<AppearanceFile, AppearanceFileState> = {
    'site.json': file('site.json', SITE_JSON),
    'site.css': file('site.css', 'body { color: red }'),
    'export.css': file('export.css', ''),
    'pdf-header.html': file('pdf-header.html', ''),
    'pdf-footer.html': file('pdf-footer.html', ''),
    ...files,
  };

  return {
    files: Object.values(base),
    assets: [{ name: 'logo.png', size: 2048, url: '/api/public/spaces/eng/site-assets/logo.png' }],
    isPublic: true,
    ...over,
  };
}

export const SETTINGS = { subdomain: null, domain: null, allowDownload: false, allowAssistant: false, indexing: true, primaryHost: 'auto' } as const;

export function publication(over: Partial<SpacePublicSettingsResponse> = {}): SpacePublicSettingsResponse {
  return {
    visibility: 'public',
    settings: SETTINGS,
    urls: { path: 'https://sotai.example.com/public/eng', subdomain: null, domain: null },
    sitesDomain: null,
    mainHost: 'sotai.example.com',
    ...over,
  };
}

export const bodyOf = (init?: RequestInit): Record<string, unknown> => JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

export const quiet = () => new Promise((resolve) => setTimeout(resolve, 300));

/** Lets the screen draw what the last input caused: the runtime redraws after the message, not inside the event. */
export const settle = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 100);
  });

/** What the server saw, in order. */
export interface Seen {
  saves: Array<{ changes: Array<{ file: string; content: string; etag: string | null }> }>;
}

/**
 * A space admin on `/s/eng/settings`. `state` is what the appearance read answers, and `save` decides the PUT answer.
 * `handlers` replace any default.
 */
export function startSettings(
  options: {
    state?: SpaceAppearanceResponse;
    save?: (body: Seen['saves'][number]) => Response | Promise<Response>;
    at?: string;
    role?: World['role'];
    publication?: SpacePublicSettingsResponse;
    handlers?: Record<string, Handler>;
    spaces?: World['spaces'];
  } = {},
) {
  const seen: Seen = { saves: [] };
  const state = options.state ?? appearance();

  const world = start({
    at: options.at ?? '/s/eng/settings',
    role: options.role === undefined ? 'admin' : options.role,
    spaces: options.spaces,
    handlers: {
      [APPEARANCE]: () => answer(state),
      [SAVE]: (_url, init) => {
        const body = bodyOf(init) as unknown as Seen['saves'][number];
        seen.saves.push(body);

        return options.save ? options.save(body) : answer(state);
      },
      [PUBLIC_READ]: () => answer(options.publication ?? publication()),
      ...options.handlers,
    },
  });

  return { ...world, seen };
}

export const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name}( •)?$`) });

export const pageReady = () => screen.findByRole('heading', { level: 1, name: 'Site & PDF settings' });

export const siteTitle = () => screen.findByLabelText('Site title') as Promise<HTMLInputElement>;

export const saveButton = () => screen.getByRole('button', { name: /^(Save|Try again|Saving…)$/ }) as HTMLButtonElement;

export const discardButton = () => screen.getByRole('button', { name: 'Discard' }) as HTMLButtonElement;

export const saveEnabled = () =>
  waitFor(() => {
    expect(saveButton().disabled).toBe(false);
  });
