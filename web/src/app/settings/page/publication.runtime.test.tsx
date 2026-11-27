// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { answer, bodyOf, pageReady, publication, PUBLIC_READ, PUBLIC_SAVE, quiet, SETTINGS, settle, startSettings } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const card = async () => {
  await pageReady();

  return within(await screen.findByRole('region', { name: 'Publication' }));
};

const withHosts = publication({
  urls: { path: 'https://sotai.example.com/public/eng', subdomain: 'https://eng.sites.example.com', domain: 'https://docs.acme.com' },
});

const indexing = () => screen.getByRole<HTMLInputElement>('switch', { name: /Allow search engines to index this site/ });

const primary = () => screen.getByLabelText<HTMLSelectElement>('Primary address');

// SS-30, SS-31
test('SS-31 in a public space each address is a link that opens in a new tab with noopener noreferrer', async () => {
  startSettings({ publication: withHosts });
  const publication_ = await card();
  const links = publication_.getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    'https://sotai.example.com/public/eng',
    'https://eng.sites.example.com',
    'https://docs.acme.com',
  ]);

  for (const link of links) {
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  }

  expect(publication_.getByText('Visibility:', { exact: false })).toBeTruthy();
  expect(publication_.queryByText('Make the space public to turn the website on.')).toBeNull();
});

test('SS-30 a private space shows the addresses as plain text, the needs-public hint, and no switch or select you can use', async () => {
  startSettings({ publication: publication({ visibility: 'private' }) });
  const publication_ = await card();
  await waitFor(() => {
    expect(publication_.getByText('https://sotai.example.com/public/eng')).toBeTruthy();
  });
  expect(publication_.queryAllByRole('link')).toEqual([]);
  expect(publication_.getByText('Make the space public to turn the website on.')).toBeTruthy();
  expect(indexing().disabled).toBe(true);
  expect(primary().disabled).toBe(true);
  expect(publication_.queryByText('Subdomain')).toBeNull();
  expect(publication_.queryByText('Custom domain')).toBeNull();
});

// SS-33, SS-34
test('SS-33 turning indexing off sends one save of the loaded settings with that one change, shows the toast, and a second change while it runs sends nothing', async () => {
  let release: (response: Response) => void = () => undefined;
  const sent: Array<Record<string, unknown>> = [];
  const loaded = { ...SETTINGS, allowDownload: true, subdomain: 'eng' };

  const world = startSettings({
    publication: publication({ settings: loaded }),
    handlers: {
      [PUBLIC_SAVE]: (_url, init) => {
        sent.push(bodyOf(init));

        return new Promise<Response>((resolve) => {
          release = resolve;
        });
      },
    },
  });

  await card();
  const user = userEvent.setup();
  await user.click(indexing());
  await waitFor(() => {
    expect(sent).toHaveLength(1);
  });
  expect(sent[0]).toEqual({ ...loaded, indexing: false });
  await settle();
  expect(indexing().disabled).toBe(true);
  expect(primary().disabled).toBe(true);
  await user.click(indexing());
  await quiet();
  expect(world.count(PUBLIC_SAVE)).toBe(1);
  release(answer(publication({ settings: { ...loaded, indexing: false } })));
  expect(await screen.findByText('Site settings saved.')).toBeTruthy();
  await waitFor(() => {
    expect(indexing().checked).toBe(false);
  });
  expect(indexing().disabled).toBe(false);
});

test('SS-33 choosing another primary address sends the loaded settings with that one change', async () => {
  const sent: Array<Record<string, unknown>> = [];
  startSettings({
    publication: withHosts,
    handlers: {
      [PUBLIC_SAVE]: (_url, init) => {
        sent.push(bodyOf(init));

        return answer(publication({ settings: { ...SETTINGS, primaryHost: 'domain' }, urls: withHosts.urls }));
      },
    },
  });
  await card();
  await userEvent.setup().selectOptions(primary(), 'domain');
  await waitFor(() => {
    expect(sent).toEqual([{ ...SETTINGS, primaryHost: 'domain' }]);
  });
  expect(await screen.findByText('Site settings saved.')).toBeTruthy();
});

test('SS-34 a failed save shows the error toast and the card keeps the old value', async () => {
  const world = startSettings({ handlers: { [PUBLIC_SAVE]: () => answer({ error: 'database down' }, 500) } });
  await card();
  await userEvent.setup().click(indexing());
  await waitFor(() => {
    expect(world.count(PUBLIC_SAVE)).toBe(1);
  });
  expect(await screen.findByText(/database down/)).toBeTruthy();
  await waitFor(() => {
    expect(indexing().disabled).toBe(false);
    expect(indexing().checked).toBe(true);
  });
  expect(screen.queryByText('Site settings saved.')).toBeNull();
});

// SS-32: the choices the space does not have.
test('SS-32 the primary address offers a subdomain or a domain only when the space has one, unless it is the chosen one', async () => {
  startSettings({ publication: publication({ settings: { ...SETTINGS, primaryHost: 'domain' } }) });
  await card();
  const values = () => Array.from(primary().options).map((option) => option.value);
  expect(values()).toEqual(['auto', 'path', 'domain']);
  expect(primary().value).toBe('domain');
});

test('SS-32 a space with a subdomain and a domain offers all four addresses', async () => {
  startSettings({ publication: withHosts });
  await card();
  expect(Array.from(primary().options).map((option) => option.value)).toEqual(['auto', 'path', 'subdomain', 'domain']);
});

// SS-35
test('SS-35 a failed publication read shows the load failed text, no switches, and Change… off', async () => {
  startSettings({ handlers: { [PUBLIC_READ]: () => answer({ error: 'down' }, 500) } });
  const publication_ = await card();
  expect(await publication_.findByText('Could not load the site settings')).toBeTruthy();
  expect(publication_.queryByRole('switch')).toBeNull();
  expect(publication_.getByRole<HTMLButtonElement>('button', { name: 'Change…' }).disabled).toBe(true);
});

// SS-36, SS-37: Change… is the sidebar's publish dialog.
test('SS-36 Change… opens the publish dialog once, and a second press does not open another', async () => {
  installDialogShim();
  startSettings({ handlers: { 'PUT /api/spaces/eng/visibility': () => answer({ ok: true }) } });
  const publication_ = await card();
  const user = userEvent.setup();
  const change = publication_.getByRole('button', { name: 'Change…' });
  await user.click(change);
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText(/Publish “Engineering” as a website/)).toBeTruthy();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  fireEvent.click(change);
  await settle();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
});
