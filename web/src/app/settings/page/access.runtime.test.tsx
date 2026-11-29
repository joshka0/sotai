// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ago, answerOf, shellMain } from '../../spaceHome/page/world.steps';
import { answer, APPEARANCE, appearance, pageReady, PUBLIC_READ, quiet, settle, startSettings } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const NO_ACCESS = 'Only space admins can change the site and PDF settings.';

const casey = (memberships: Record<string, string>) => ({
  user: { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'en', createdAt: ago(100) },
  memberships,
  signIn: { microsoft: false, bootstrap: false },
});

// SS-01: the page is not for anyone below admin, and nothing of it is asked for.
test.each(['viewer', 'editor'] as const)('SS-01 a %s sees the no access text and a link back, and no settings request is made', async (role) => {
  const world = startSettings({ role });
  expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
  await quiet();
  expect(screen.queryByRole('heading', { level: 1, name: 'Site & PDF settings' })).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();

  // The tree is the sidebar's to read; the page asks for the files and the publication only for an admin.
  for (const key of [APPEARANCE, PUBLIC_READ]) expect(world.count(key)).toBe(0);
  const back = screen.getByRole('link', { name: 'Back to the space' });
  expect(back.getAttribute('href')).toBe('/s/eng');
  await userEvent.setup().click(back);
  await waitFor(() => {
    expect(window.location.pathname).toBe('/s/eng');
  });
  expect(await screen.findByTestId('page-content')).toBeTruthy();
});

// SS-02, SS-03: the role is the session's, else the space list's; a person with none sees no access.
test('SS-02 while the session has no role and the space list loads, the screen shows loading, then the page for an admin of the list', async () => {
  let release: (response: Response) => void = () => undefined;
  startSettings({
    handlers: {
      'GET /api/auth/state': () => answer(casey({})),
      'GET /api/spaces': () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    },
  });
  expect((await shellMain()).getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText(NO_ACCESS)).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();
  release(answerOf({ spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'admin' }], firstRun: false }));
  expect(await pageReady()).toBeTruthy();
  expect(screen.queryByText(NO_ACCESS)).toBeNull();
});

test('SS-03 a person with no role in the session or the list sees the no access text', async () => {
  const world = startSettings({
    handlers: { 'GET /api/auth/state': () => answer(casey({})) },
    spaces: { spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1 }], firstRun: false },
  });

  expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
  await quiet();
  expect(world.count(APPEARANCE)).toBe(0);
});

test('SS-02 a membership role of the session wins over the role of the space list', async () => {
  startSettings({
    handlers: { 'GET /api/auth/state': () => answer(casey({ eng: 'viewer' })) },
    spaces: { spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'admin' }], firstRun: false },
  });
  expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
});

// SS-04: a demotion while the page is open takes the editors away, and what was typed is not sent.
test('SS-04 a demotion while the page is open shows the no access text, and a later save sends nothing', async () => {
  let role = 'admin';
  const world = startSettings({ handlers: { 'GET /api/auth/state': () => answer(casey({ eng: role })) } });
  const title = (await screen.findByLabelText('Site title')) as HTMLInputElement;
  await userEvent.setup().type(title, ' Docs');
  role = 'viewer';
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(await screen.findByText(NO_ACCESS, undefined, { timeout: 8000 })).toBeTruthy();
  expect(screen.queryByLabelText('Site title')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  await quiet();
  expect(world.seen.saves).toEqual([]);
}, 15000);

// SS-05: a 401 is the session's end, as on every private screen.
test('SS-05 a 401 on the appearance read signs the visitor out to the sign-in screen', async () => {
  let guest = false;
  startSettings({
    handlers: {
      'GET /api/auth/state': () => answer(guest ? { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false } } : casey({ eng: 'admin' })),
      [APPEARANCE]: () => {
        guest = true;

        return answer({ error: 'Sign in' }, 401);
      },
    },
  });
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 1, name: 'Site & PDF settings' })).toBeNull();
  expect(screen.queryByText('Could not load the settings')).toBeNull();
});

// SS-06
test('SS-06 the document title is the settings title, and the next route replaces it', async () => {
  const world = startSettings();
  await pageReady();
  await waitFor(() => {
    expect(document.title).toMatch(/^Site & PDF settings · /);
  });
  const brand = document.title.split(' · ')[1];
  world.go('/s/eng');
  await waitFor(() => {
    expect(document.title).not.toMatch(/^Site & PDF settings/);
  });
  expect(brand).toBeTruthy();
});

// SS-10, SS-11
test('SS-10 while the files load the page shows the heading, the space name, the tabs and the loading text, and no editor', async () => {
  let release: (response: Response) => void = () => undefined;
  startSettings({
    handlers: {
      [APPEARANCE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    },
  });
  expect(await pageReady()).toBeTruthy();
  expect((await shellMain()).getByText('Engineering')).toBeTruthy();
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Site', 'Site appearance', 'PDF']);
  expect((await shellMain()).getAllByText('Loading…').length).toBeGreaterThan(0);
  expect(screen.queryByLabelText('Site title')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  release(answerOf(appearance()));
  expect(await screen.findByLabelText('Site title')).toBeTruthy();
});

test('SS-11 a space that the list does not name is headed by its slug', async () => {
  startSettings({
    spaces: { spaces: [{ slug: 'other', name: 'Other', pageCount: 1, myRole: 'admin' }], firstRun: false },
    handlers: { 'GET /api/auth/state': () => answer(casey({ eng: 'admin' })) },
  });
  await pageReady();
  expect((await shellMain()).getByText('eng')).toBeTruthy();
});

// SS-12
test('SS-12 a failed read shows the error with Retry, which asks again once while it runs', async () => {
  let release: (response: Response) => void = () => undefined;
  let held = false;

  const world = startSettings({
    handlers: {
      [APPEARANCE]: () =>
        held
          ? new Promise<Response>((resolve) => {
              release = resolve;
            })
          : answer({ error: 'database down' }, 500),
    },
  });

  const retry = await screen.findByRole('button', { name: 'Retry' });
  expect(screen.getByRole('status').textContent).toContain('database down');
  expect(screen.queryByLabelText('Site title')).toBeNull();
  held = true;
  fireEvent.click(retry);
  await waitFor(() => {
    expect(world.count(APPEARANCE)).toBe(2);
  });
  await settle();
  const again = screen.queryByRole('button', { name: 'Retry' });

  if (again) fireEvent.click(again);
  await quiet();
  expect(world.count(APPEARANCE)).toBe(2);
  release(answerOf(appearance()));
  expect(await screen.findByLabelText('Site title')).toBeTruthy();
});

// SS-13: a space admin who may not read the files still has the publication card.
test('SS-13 a 403 on the files shows the forbidden text with no Retry, the publication card on Site, and no editor on the other tabs', async () => {
  startSettings({ handlers: { [APPEARANCE]: () => answer({ error: 'forbidden' }, 403) } });
  expect(await screen.findByText(/Only space admins can edit site and PDF settings\./)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  expect(await screen.findByRole('button', { name: 'Change…' })).toBeTruthy();
  expect(screen.queryByLabelText('Site title')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

  for (const name of ['Site appearance', 'PDF']) {
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));
    await settle();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  }
});

// SS-14
test('SS-14 a 404 on the files is the error with Retry, not the not found screen', async () => {
  startSettings({ handlers: { [APPEARANCE]: () => answer({ error: 'space not found' }, 404) } });
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(screen.queryByText('404')).toBeNull();
});

// SS-16, SS-99: late answers of a page the person left are dropped.
test('SS-16 an appearance answer that arrives after the person moved to another space changes nothing there', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startSettings({
    spaces: {
      spaces: [
        { slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'admin' },
        { slug: 'ops', name: 'Operations', pageCount: 1, myRole: 'admin' },
      ],
      firstRun: false,
    },
    handlers: {
      [APPEARANCE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
      'GET /api/auth/state': () => answer(casey({ eng: 'admin', ops: 'admin' })),
      'GET /api/spaces/ops/appearance': () => answer(appearance({}, {})),
      'GET /api/spaces/ops/public-settings': () =>
        answer({ ...answerBody(), urls: { path: 'https://sotai.example.com/public/ops', subdomain: null, domain: null } }),
    },
  });

  await pageReady();
  world.go('/s/ops/settings');
  await waitFor(async () => {
    expect((await shellMain()).getByText('Operations')).toBeTruthy();
  });
  const title = (await screen.findByLabelText('Site title')) as HTMLInputElement;
  expect(title.value).toBe('Acme');
  release(answerOf(appearance({}, { 'site.json': { ...appearance().files[0]!, content: '{"v":1,"title":"Engineering only"}' } })));
  await quiet();
  expect((screen.getByLabelText('Site title') as HTMLInputElement).value).toBe('Acme');
});

const answerBody = () => ({
  visibility: 'public',
  settings: { subdomain: null, domain: null, allowDownload: false, allowAssistant: false, indexing: true, primaryHost: 'auto' },
  sitesDomain: null,
  mainHost: 'sotai.example.com',
});
