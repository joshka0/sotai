// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { answerOf } from '../../spaceHome/page/world.steps';
import { appearance, pageReady, quiet, settle, siteTitle, startSettings } from './settings.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

beforeEach(() => {
  installDialogShim();
});

const UPLOAD = 'POST /api/spaces/eng/appearance/assets';

const APPEARANCE_TAB = '/s/eng/settings?tab=appearance';

const png = (name: string, size = 8) => new File([new Uint8Array(size)], name, { type: 'image/png' });

const pick = (file: File) => fireEvent.change(document.getElementById('settings-asset-input') as HTMLInputElement, { target: { files: [file] } });

const assetPanel = async () => {
  await pageReady();

  return within(await screen.findByRole('region', { name: 'Assets' }));
};

const names = (panel: ReturnType<typeof within>) =>
  panel.queryAllByRole('listitem', { hidden: true }).map((item: HTMLElement) => item.querySelector('span')?.textContent);

const info = (name: string, size = 8) => ({ name, size, url: `/api/public/spaces/eng/site-assets/${name}` });

interface Upload {
  search: string;
  type: string | null;
  size: number;
}

const recordUploads = (reply: (upload: Upload) => Response | Promise<Response>) => {
  const seen: Upload[] = [];

  return {
    seen,
    handlers: {
      [UPLOAD]: async (url: URL, init?: RequestInit) => {
        const upload = { search: url.search, type: new Headers(init?.headers).get('content-type'), size: (init?.body as Blob).size };
        seen.push(upload);

        return reply(upload);
      },
    },
  };
};

// SS-75
test('SS-75 the assets list shows each file with its size and a delete button named for it, and an empty list says so', async () => {
  startSettings({ at: APPEARANCE_TAB, state: appearance({ assets: [info('logo.png', 2048), info('brand.woff2', 1536)] }) });
  const panel = await assetPanel();
  expect(names(panel)).toEqual(['logo.png', 'brand.woff2']);
  expect(panel.getByText('2.0 KB')).toBeTruthy();
  expect(panel.getByText('1.5 KB')).toBeTruthy();
  expect(panel.getByRole('button', { name: 'Delete logo.png' })).toBeTruthy();
  expect(panel.getByRole('button', { name: 'Delete brand.woff2' })).toBeTruthy();
});

test('SS-75 an empty assets list shows the empty text', async () => {
  startSettings({ at: APPEARANCE_TAB, state: appearance({ assets: [] }) });
  const panel = await assetPanel();
  expect(panel.getByText('No files yet.')).toBeTruthy();
  expect(panel.queryAllByRole('listitem', { hidden: true })).toEqual([]);
});

// SS-70
test.each([
  [
    'a name that is not an asset name',
    () => new File(['x'], 'notes.txt', { type: 'text/plain' }),
    'Use a png, jpg, webp, gif, svg, ico, woff or woff2 file with a simple name.',
  ],
  ['a file over the size limit', () => png('big.png', 2 * 1024 * 1024), 'The file is larger than 1 MB.'],
])('SS-70 %s shows its toast and sends nothing', async (_name, make, text) => {
  const server = recordUploads(() => answerOf(info('x.png'), 201));
  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  await userEvent.setup().click(panel.getByRole('button', { name: 'Upload…' }));
  pick(make());
  expect(await screen.findByText(text)).toBeTruthy();
  await quiet();
  expect(server.seen).toEqual([]);
});

// SS-71, SS-73
test('SS-71 an upload sends the file as the raw body with its content type once, and its button shows please wait and is off while it runs', async () => {
  let release: (response: Response) => void = () => undefined;

  const server = recordUploads(
    () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  );

  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('My Logo (2).PNG', 300));
  await waitFor(() => {
    expect(server.seen).toHaveLength(1);
  });
  expect(server.seen[0]).toEqual({ search: '?name=my-logo-2.png', type: 'image/png', size: 300 });
  const busy = (await panel.findByRole('button', { name: 'Please wait…' })) as HTMLButtonElement;
  expect(busy.disabled).toBe(true);
  pick(png('second.png'));
  await quiet();
  expect(server.seen).toHaveLength(1);
  release(answerOf(info('my-logo-2.png', 300), 201));
  expect(await screen.findByText('Uploaded my-logo-2.png')).toBeTruthy();
  await waitFor(() => {
    expect(names(panel)).toEqual(['logo.png', 'my-logo-2.png']);
  });
  expect(panel.getByRole('button', { name: 'Upload…' }).hasAttribute('disabled')).toBe(false);
});

test('SS-73 an uploaded file joins the list sorted by name', async () => {
  const server = recordUploads(() => answerOf(info('a-first.png'), 201));
  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  await userEvent.setup().click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('a-first.png'));
  await waitFor(() => {
    expect(names(panel)).toEqual(['a-first.png', 'logo.png']);
  });
});

test('SS-73 an image field that started the upload takes the new name as an unsaved change', async () => {
  const server = recordUploads(() => answerOf(info('fresh-icon.png'), 201));
  startSettings({ handlers: server.handlers });
  await siteTitle();
  const user = userEvent.setup();
  const favicon = screen.getByLabelText('Favicon').closest('div')!.parentElement!;
  await user.click(within(favicon).getByRole('button', { name: 'Upload…' }));
  pick(png('fresh-icon.png'));
  await waitFor(() => {
    expect((screen.getByLabelText('Favicon') as HTMLSelectElement).value).toBe('fresh-icon.png');
  });
  expect(screen.getByRole('tab', { name: 'Site •' })).toBeTruthy();
});

// SS-72
test('SS-72 a name that exists asks Replace first, Cancel sends nothing, and Replace uploads with replace', async () => {
  const server = recordUploads(() => answerOf(info('logo.png', 9), 201));
  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('logo.png', 9));
  const dialog = await screen.findByRole('dialog', { name: 'Replace logo.png?' });
  expect(server.seen).toEqual([]);
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(server.seen).toEqual([]);
  await user.click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('logo.png', 9));
  await user.click(within(await screen.findByRole('dialog', { name: 'Replace logo.png?' })).getByRole('button', { name: 'Replace' }));
  await waitFor(() => {
    expect(server.seen).toHaveLength(1);
  });
  expect(server.seen[0]!.search).toBe('?name=logo.png&replace=1');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(await screen.findByText('Uploaded logo.png')).toBeTruthy();
});

test('SS-72 a 409 on a name the page did not know asks Replace too', async () => {
  let first = true;

  const server = recordUploads(() => {
    if (first) {
      first = false;

      return answerOf({ error: 'asset already exists' }, 409);
    }

    return answerOf(info('new.png'), 201);
  });

  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('new.png'));
  const dialog = await screen.findByRole('dialog', { name: 'Replace new.png?' });
  await user.click(within(dialog).getByRole('button', { name: 'Replace' }));
  await waitFor(() => {
    expect(server.seen.map((upload) => upload.search)).toEqual(['?name=new.png', '?name=new.png&replace=1']);
  });
});

// SS-74
test.each([
  [413, 'file too large'],
  [415, 'unsupported media type'],
  [403, 'forbidden'],
])('SS-74 a %s on upload shows the error toast and the list is unchanged', async (status, error) => {
  const server = recordUploads(() => answerOf({ error }, status));
  startSettings({ at: APPEARANCE_TAB, handlers: server.handlers });
  const panel = await assetPanel();
  await userEvent.setup().click(panel.getByRole('button', { name: 'Upload…' }));
  pick(png('x.png'));
  await waitFor(() => {
    expect(server.seen).toHaveLength(1);
  });
  await settle();
  await waitFor(() => {
    expect(panel.getByRole('button', { name: 'Upload…' }).hasAttribute('disabled')).toBe(false);
  });
  expect(names(panel)).toEqual(['logo.png']);
  expect(screen.queryByText('Uploaded x.png')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

// SS-76
test('SS-76 Delete asks naming the file, Confirm sends one DELETE and removes the row, and Cancel sends none', async () => {
  const deletes: string[] = [];

  const world = startSettings({
    at: APPEARANCE_TAB,
    state: appearance({ assets: [info('logo.png'), info('old.png')] }),
    handlers: {
      'DELETE /api/spaces/eng/appearance/assets/old.png': () => {
        deletes.push('old.png');

        return answerOf({}, 200);
      },
    },
  });

  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Delete logo.png' }));
  const cancel = await screen.findByRole('dialog', { name: 'Delete logo.png?' });
  await user.click(within(cancel).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(world.count('DELETE /api/spaces/eng/appearance/assets/logo.png')).toBe(0);
  await user.click(panel.getByRole('button', { name: 'Delete old.png' }));
  const dialog = await screen.findByRole('dialog', { name: 'Delete old.png?' });
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => {
    expect(names(panel)).toEqual(['logo.png']);
  });
  expect(deletes).toEqual(['old.png']);
  expect(await screen.findByText('Deleted old.png')).toBeTruthy();
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

test('SS-76 a failed delete shows the error toast, keeps the row and keeps the dialog open to try again', async () => {
  let fail = true;
  const calls: string[] = [];
  startSettings({
    at: APPEARANCE_TAB,
    handlers: {
      'DELETE /api/spaces/eng/appearance/assets/logo.png': () => {
        calls.push('x');

        return fail ? answerOf({ error: 'storage down' }, 500) : answerOf({}, 200);
      },
    },
  });
  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Delete logo.png' }));
  const dialog = await screen.findByRole('dialog', { name: 'Delete logo.png?' });
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText(/storage down/)).toBeTruthy();
  expect(screen.getByRole('dialog', { name: 'Delete logo.png?' })).toBeTruthy();
  expect(names(panel)).toEqual(['logo.png']);
  fail = false;
  await waitFor(() => {
    expect((within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(false);
  });
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await waitFor(() => {
    expect(names(panel)).toEqual([]);
  });
  expect(calls).toHaveLength(2);
});

// SS-78
test('SS-78 Escape closes an asset dialog and sends nothing', async () => {
  const world = startSettings({ at: APPEARANCE_TAB });
  const panel = await assetPanel();
  const user = userEvent.setup();
  await user.click(panel.getByRole('button', { name: 'Delete logo.png' }));
  await screen.findByRole('dialog', { name: 'Delete logo.png?' });
  await user.keyboard('{Escape}');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(world.count('DELETE /api/spaces/eng/appearance/assets/logo.png')).toBe(0);
});
