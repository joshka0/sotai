// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { EditorView } from '@codemirror/view';
import { setUiLanguage } from '../../../i18n';
import { ago, answerOf, shellMain } from '../../spaceHome/page/world.steps';
import { answer, APPEARANCE, appearance, file, pageReady, publication, quiet, saveButton, settle, siteTitle, startSettings, tab } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

afterEach(async () => {
  await i18next.changeLanguage('en');
});

const admin = (...slugs: string[]) => ({
  user: { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'en', createdAt: ago(100) },
  memberships: Object.fromEntries(slugs.map((slug) => [slug, 'admin'])),
  signIn: { microsoft: false, bootstrap: false },
});

const twoSpaces = (handlers: NonNullable<Parameters<typeof startSettings>[0]>['handlers'] = {}, at = '/s/eng/settings') =>
  startSettings({
    at,
    spaces: {
      spaces: [
        { slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'admin' },
        { slug: 'ops', name: 'Operations', pageCount: 1, myRole: 'admin' },
      ],
      firstRun: false,
    },
    handlers: {
      'GET /api/auth/state': () => answer(admin('eng', 'ops')),
      'GET /api/spaces/ops/appearance': () => answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Ops site"}\n') })),
      'GET /api/spaces/ops/public-settings': () =>
        answer({ ...publication(), urls: { path: 'https://sotai.example.com/public/ops', subdomain: null, domain: null } }),
      ...handlers,
    },
  });

const editorOf = (name: string) => EditorView.findFromDOM(screen.getByRole('textbox', { name }).closest('.cm-editor') as HTMLElement)!;

// SS-25: a different space is a different editor.
test('SS-25 moving to another space starts with no drafts, no conflict and no saved time', async () => {
  const world = twoSpaces({
    'PUT /api/spaces/eng/appearance': () => answer(appearance({}, { 'site.json': file('site.json', '{"v":1,"title":"Acme Docs"}\n', 'etag-2') })),
  });

  await pageReady();
  const user = userEvent.setup();
  await user.type(await siteTitle(), ' Docs');
  await waitFor(() => {
    expect(saveButton().disabled).toBe(false);
  });
  await user.click(saveButton());
  await waitFor(() => {
    expect(screen.getByText(/^\s*Saved at/)).toBeTruthy();
  });
  await user.type(await siteTitle(), '!');
  world.go('/s/ops/settings');
  await waitFor(async () => {
    expect((await shellMain()).getByText('Operations')).toBeTruthy();
  });
  await waitFor(async () => {
    expect((await siteTitle()).value).toBe('Ops site');
  });
  expect(screen.queryByText(/Saved at/)).toBeNull();
  expect(screen.getByText('No unsaved changes')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Site' })).toBeTruthy();
  expect(world.count(APPEARANCE)).toBeGreaterThanOrEqual(1);
});

// SS-77: a late upload for another space is dropped.
test('SS-77 an upload that finishes after the person moved to another space adds nothing to that space', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = twoSpaces(
    {
      'POST /api/spaces/eng/appearance/assets': () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    },
    '/s/eng/settings?tab=appearance',
  );

  await pageReady();
  const assets = within(await screen.findByRole('region', { name: 'Assets' }));
  await userEvent.setup().click(assets.getByRole('button', { name: 'Upload…' }));
  fireEvent.change(document.getElementById('settings-asset-input') as HTMLInputElement, {
    target: { files: [new File([new Uint8Array(4)], 'late.png', { type: 'image/png' })] },
  });
  await waitFor(() => {
    expect(world.count('POST /api/spaces/eng/appearance/assets')).toBe(1);
  });
  world.go('/s/ops/settings?tab=appearance');
  await waitFor(async () => {
    expect((await shellMain()).getByText('Operations')).toBeTruthy();
  });
  const opsAssets = within(await screen.findByRole('region', { name: 'Assets' }));
  await waitFor(() => {
    expect(opsAssets.getByText('logo.png')).toBeTruthy();
  });
  release(answerOf({ name: 'late.png', size: 4, url: '/x' }, 201));
  await quiet();
  expect(screen.queryByText('late.png')).toBeNull();
  expect(opsAssets.getAllByRole('listitem', { hidden: true })).toHaveLength(1);
});

// SS-99, SS-63: the React page opened nothing when the button had left the screen by the time the save ended.
test('SS-63 a save that ends after the person left the settings page opens no PDF and closes the tab it opened', async () => {
  let release: (response: Response) => void = () => undefined;
  const tabs: Array<{ href: string | null; closed: boolean }> = [];
  const real = window.open;
  vi.stubGlobal(
    'open',
    vi.fn(() => {
      const opened = { href: null as string | null, closed: false };
      tabs.push(opened);

      return {
        location: {
          set href(value: string) {
            opened.href = value;
          },
        },
        close: () => {
          opened.closed = true;
        },
      };
    }),
  );

  try {
    const world = startSettings({
      at: '/s/eng/settings?tab=pdf',
      save: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });

    await pageReady();
    await screen.findByRole('textbox', { name: 'Header' });
    editorOf('Header').dispatch({ changes: { from: 0, insert: '<b>x</b>' }, userEvent: 'input.type' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Test PDF' }) as HTMLButtonElement).toBeTruthy();
    });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Test PDF' }) as HTMLButtonElement).disabled).toBe(false);
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Test PDF' }));
    await waitFor(() => {
      expect(world.seen.saves).toHaveLength(1);
    });
    world.go('/s/eng');
    await waitFor(() => {
      expect(window.location.pathname).toBe('/s/eng');
    });
    release(answer(appearance({}, { 'pdf-header.html': { ...appearance().files[3]!, content: '<b>x</b>', etag: 'e2', exists: true } })));
    await quiet();
    expect(tabs).toHaveLength(1);
    expect(tabs[0]!.href).toBeNull();
    expect(tabs[0]!.closed).toBe(true);
  } finally {
    vi.stubGlobal('open', real);
  }
});

// SS-53, SS-57
test('SS-53 the appearance tab lists the six stable selectors', async () => {
  startSettings({ at: '/s/eng/settings?tab=appearance' });
  await pageReady();
  const hooks = within(await screen.findByRole('region', { name: 'Stable selectors' }));
  expect(hooks.getAllByRole('listitem')).toHaveLength(6);
});

test('SS-57 the editor is not rebuilt when the page redraws, and its caret and history stay', async () => {
  startSettings({ at: '/s/eng/settings?tab=appearance' });
  await pageReady();
  await screen.findByRole('textbox', { name: 'Site stylesheet (CSS)' });
  const host = document.querySelector('.cm-editor')!;
  const editor = editorOf('Site stylesheet (CSS)');
  editor.dispatch({ changes: { from: 0, insert: 'a{}' }, selection: { anchor: 3 }, userEvent: 'input.type' });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Discard' }).parentElement!.querySelector('[aria-live="polite"]')!.textContent!.trim()).toBe(
      '1 unsaved change: site.css',
    );
  });
  editor.dispatch({ changes: { from: 3, insert: 'b{}' }, selection: { anchor: 6 }, userEvent: 'input.type' });
  await settle();
  await userEvent.setup().click(tab('Site appearance'));
  await settle();
  expect(document.querySelector('.cm-editor')).toBe(host);
  expect(editorOf('Site stylesheet (CSS)').state.selection.main.head).toBe(6);
  expect(editorOf('Site stylesheet (CSS)').state.doc.toString().startsWith('a{}b{}')).toBe(true);
});

// SS-95: the page follows a language change in place.
test('SS-95 a language change redraws the page in the new language with no new request, and the draft stays', async () => {
  let lang = 'en';

  const world = startSettings({
    handlers: {
      'GET /api/auth/state': () => answer({ ...admin('eng'), user: { ...admin('eng').user, lang } }),
      'PUT /api/me/preferences': () => {
        lang = 'de';

        return answer({ ok: true });
      },
    },
  });

  const title = await siteTitle();
  await userEvent.setup().type(title, ' Docs');
  await setUiLanguage('de');
  const de = (key: string) => String(i18next.getFixedT('de', 'app')(key));
  expect(await screen.findByRole('heading', { level: 1, name: de('spaceSettings.title') })).toBeTruthy();
  expect(screen.getByRole('button', { name: de('spaceSettings.save') })).toBeTruthy();
  expect((screen.getByLabelText(de('spaceSettings.seo.siteTitle')) as HTMLInputElement).value).toBe('Acme Docs');
  expect(world.count(APPEARANCE)).toBe(1);
});
