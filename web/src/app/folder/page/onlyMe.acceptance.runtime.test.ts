// @vitest-environment jsdom
/** Independent New folder acceptance, driven by the public dialog and HTTP request. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parityEnabled, parityObservation } from '../../../../../e2e/access-history-only-me/parity';
import i18next from 'i18next';
import { client, node } from './acceptance.steps';
import { installDialogShim, json, startFolder } from './runtime.steps';

const handles: ReturnType<typeof startFolder>[] = [];

beforeAll(installDialogShim);

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose();
  cleanup();
  vi.unstubAllGlobals();
});

function setup({ refused = false, guest = false, observe: _observe = false } = {}) {
  const bodies: Record<string, unknown>[] = [],
    folders: ReturnType<typeof node>[] = [];

  const parent = guest ? 'shared-folder-id' : 'space-id';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === '/api/folders') {
        const body = JSON.parse(String(init?.body));
        bodies.push(body);

        if (refused) return json({ error: 'This account cannot create folders.' }, 403);
        folders.push(node({ id: 'created-id', title: String(body.name), kind: 'folder', path: `Runbooks/${body.name}`, children: [] }));

        return json({ id: 'created-id' }, 201);
      }

      if (url.includes('/tree')) return json({ tree: [node({ id: parent, path: 'Runbooks', kind: 'folder', title: 'Runbooks', children: folders })] });

      if (url === `/api/nodes/${parent}`)
        return json({
          id: parent,
          type: 'folder',
          role: 'editor',
          can: { create: true, manage: false },
          space: { id: 'space-id', name: 'Example Space', people: 3, editors: 2 },
        });

      return json({ error: 'not found' }, 404);
    }),
  );
  handles.push(startFolder(client(), { space: 'space-id', path: 'Runbooks', member: !guest }));

  return { bodies, folders, parent };
}

async function open() {
  await userEvent.click(await screen.findByRole('button', { name: 'New folder' }));

  return screen.findByRole('dialog', { name: 'New folder' });
}

async function create(on = true) {
  if (on) await userEvent.click(screen.getByRole('switch', { name: /^Only me/ }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Personal notes');
  await userEvent.click(screen.getByRole('button', { name: /^Create$/ }));
}

describe('Only me independent acceptance', () => {
  it('O01 switch exists and is off initially', async () => {
    setup();
    await open();
    const toggle = screen.getByRole('switch', { name: /^Only me/ }) as HTMLInputElement;
    expect(toggle.checked || toggle.getAttribute('aria-checked') === 'true').toBe(false);
  });
  it('O02 explanation names you, space managers and instance administrators and their recorded reads', async () => {
    setup();
    const dialog = await open();
    const text = dialog.textContent ?? '';
    expect(text).toMatch(/you/i);
    expect(text).toMatch(/manager.*(space|this space)|space.*manager/i);
    expect(text).toMatch(/instance admin/i);
    expect(text).toMatch(/read.*record|record.*read/i);
  });
  it('O03 enabled switch sends restricted true with parent and name', async () => {
    const w = setup();
    await open();
    await create();
    await waitFor(() => expect(w.bodies).toEqual([{ parent: w.parent, name: 'Personal notes', restricted: true }]));
  });
  it('O05 default creation omits restricted and keeps parent and name', async () => {
    const w = setup();
    await open();
    await create(false);
    await waitFor(() => expect(w.bodies).toEqual([{ parent: w.parent, name: 'Personal notes' }]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New folder' })).toBeNull());
  });
  it('O06 refused creation reports error and keeps the named dialog open', async () => {
    const w = setup({ refused: true });
    await open();
    await create();
    expect((await screen.findByRole('alert')).textContent).toContain('This account cannot create folders.');
    expect(screen.getByRole('dialog', { name: 'New folder' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Personal notes');
    expect(w.folders).toEqual([]);
  });
  it('O07 reopening resets Only me', async () => {
    setup();
    const dialog = await open();
    await userEvent.click(screen.getByRole('switch', { name: /^Only me/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await open();
    const toggle = screen.getByRole('switch', { name: /^Only me/ }) as HTMLInputElement;
    expect(toggle.checked || toggle.getAttribute('aria-checked') === 'true').toBe(false);
  });
  it('O08 keyboard toggles the named switch and Enter in Name creates', async () => {
    const w = setup();
    await open();
    const user = userEvent.setup();
    const field = screen.getByRole('textbox', { name: 'Name' });
    const toggle = screen.getByRole('switch', { name: /^Only me/ });

    for (let i = 0; i < 20 && document.activeElement !== toggle; i++) await user.tab();
    expect(document.activeElement).toBe(toggle);
    await user.keyboard(' ');
    await user.click(field);
    await user.type(field, 'Keyboard notes{Enter}');
    await waitFor(() => expect(w.bodies).toEqual([{ parent: w.parent, name: 'Keyboard notes', restricted: true }]));
  });
  it('O09 creation refreshes a mounted tree consumer without reload', async () => {
    setup({ observe: true });
    await open();
    await create();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New folder' })).toBeNull());
    await screen.findByRole('button', { name: 'Personal notes' });
  });
  it('O10 a guest with create permission uses Only me in the shared folder', async () => {
    const w = setup({ guest: true });
    await open();
    await create();
    await waitFor(() => expect(w.bodies).toEqual([{ parent: 'shared-folder-id', name: 'Personal notes', restricted: true }]));
  });
  it.skipIf(!parityEnabled)('O12 both builds have the same default switch and restricted creation request', async () => {
    const w = setup();
    await open();
    const toggle = screen.getByRole('switch', { name: /^Only me/ }) as HTMLInputElement;
    const initiallyChecked = toggle.checked || toggle.getAttribute('aria-checked') === 'true';
    await create();
    await waitFor(() => expect(w.bodies).toHaveLength(1));
    const observation = { initiallyChecked, bodies: w.bodies };
    expect(observation).toEqual(parityObservation('only-me', observation));
  });
});
