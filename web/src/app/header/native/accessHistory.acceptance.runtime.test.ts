// @vitest-environment jsdom
/** Independent acceptance cases from access-history-and-only-me-FAILURE-LIST.md. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parityEnabled, parityObservation } from '../../../../../e2e/access-history-only-me/parity';
import { QueryClient } from '@tanstack/react-query';
import { Effect, Layer, Schema, Stream } from 'effect';
import { Runtime, Subscription } from 'foldkit';
import { QueryStore } from '../../sidebar/page/store';
import { TrashEffects } from '../../fk/uiEffects';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { useEnglish } from '../../sidebar/page/dialogs.steps';
import { start } from './actions.steps';
import { Model } from './model';
import { Message } from './message';
import { update } from './update';
import { accessStream } from './observers';
import { headerDialogsView } from './dialogsView';

const auth = { isAdmin: false };

const disposals: (() => void)[] = [];

let runtimeId = 0;

beforeAll(async () => {
  installDialogShim();
  await useEnglish();
});

afterEach(() => {
  for (const dispose of disposals.splice(0)) dispose();
  cleanup();
  vi.unstubAllGlobals();
  auth.isAdmin = false;
});

function clearRuntime() {
  for (const dispose of disposals.splice(0)) dispose();
  cleanup();
}

const person = { id: 'actor-id', name: 'Alex Editor' };

const guest = { id: 'outside-id', name: 'Sam Guest' };

const people = [person, guest, { id: 'admin-id', name: 'Casey Administrator' }];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const event = (action = 'Restrict', resource = 'folder-id', extra = {}) => ({
  $: 'AuditEntry',
  actor: { $: 'Person', id: person.id },
  command: { $: action, resource, ...extra },
  time: '2030-01-02T03:04:05.000Z',
});

function setup({
  type = 'space',
  audit = true,
  entries = [event()] as any[],
  members = people,
  failed = false,
  grants = [] as unknown[],
  role = 'manager',
} = {}) {
  const requests: string[] = [];
  const answer = { entries, people: members };

  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push(`${init?.method ?? 'GET'} ${url}`);

    if (url.endsWith('/audit')) return json(failed ? { error: 'History unavailable' } : answer, failed ? 500 : 200);

    if (init?.method && init.method !== 'GET') return json({ ok: true });

    if (url.endsWith('/grants')) return json({ grants, people: members });

    if (url === '/api/users') return json({ users: members });

    if (url.includes('/tree'))
      return json({ tree: [{ id: 'folder-id', kind: 'folder', name: 'Runbooks', title: 'Runbooks', path: 'Runbooks', children: [] }] });

    if (url === '/api/nodes/space-id')
      return json({
        id: 'space-id',
        type,
        role,
        can: { manage: role === 'manager', audit },
        space: { id: 'space-id', name: 'Example Space', people: 3, editors: 2 },
      });

    return json({ error: 'not found' }, 404);
  });

  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  client.setQueryData(['tree', 'space-id'], {
    tree: [{ id: 'folder-id', kind: 'folder', name: 'Runbooks', title: 'Runbooks', path: 'Runbooks', children: [] }],
  });
  const wrapper = document.createElement('div');
  wrapper.id = `history-acceptance-${++runtimeId}`;
  document.body.append(wrapper);

  const subscriptions = Subscription.make<Model, Message>()((entry) => ({
    access: entry(
      { id: Schema.NullOr(Schema.String) },
      {
        modelToDependencies: (model) => ({ id: model.actions.access.open ? model.actions.access.id : null }),
        dependenciesToStream: ({ id }) => (id === null ? Stream.empty : accessStream(client, { id, isAdmin: auth.isAdmin })),
      },
    ),
  }));

  const handle = Runtime.embed(
    Runtime.makeElement({
      Model,
      init: () => update(start({ viewer: { subject: 'manager-id', isAdmin: auth.isAdmin } }), Message.AccessOpened({ id: 'space-id', title: 'Example Space' })),
      update,
      view: (model, h) => headerDialogsView(model, { locale: 'en', slot: () => h.span([], []) }, h),
      subscriptions,
      resources: Layer.mergeAll(
        Layer.succeed(QueryStore, QueryStore.of({ client: () => client })),
        Layer.succeed(TrashEffects, TrashEffects.of({ toast: () => Effect.void, invalidate: () => Effect.void })),
      ),
      container: wrapper,
    }),
  );

  disposals.push(() => {
    handle.dispose();
    wrapper.remove();
    client.clear();
  });

  return { requests, answer, fetcher };
}

async function ready() {
  await screen.findByRole('heading', { name: /Access to|Share/ });
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
}

async function open() {
  const toggle = await screen.findByRole('button', { name: /Access history/i });
  await userEvent.click(toggle);

  return toggle;
}

function historyList() {
  const lists = screen.getAllByRole('list');

  const list =
    lists.find((l) =>
      l
        .closest('section')
        ?.getAttribute('aria-label')
        ?.match(/history/i),
    ) ?? lists.at(-1)!;

  return within(list);
}

function rowTexts() {
  return historyList()
    .getAllByRole('listitem')
    .map((row) => row.textContent ?? '');
}

describe('Access history independent acceptance', () => {
  it('H01 space manager gets Access history', async () => {
    setup();
    await ready();
    expect(await screen.findByRole('button', { name: /Access history/i })).toBeTruthy();
  });
  it('H02 editor, viewer, guest and non-managing instance admin have no section', async () => {
    for (const role of ['editor', 'viewer', 'none', 'admin']) {
      auth.isAdmin = role === 'admin';
      setup({ role, audit: false });
      await ready();
      expect(screen.queryByRole('button', { name: /Access history/i })).toBeNull();
      clearRuntime();
    }
  });
  it('H03 folder and page Access dialogs have no section', async () => {
    for (const type of ['folder', 'page']) {
      setup({ type });
      await ready();
      expect(screen.queryByRole('button', { name: /Access history/i })).toBeNull();
      clearRuntime();
    }
  });
  it('H04 audit loads only after opening the initially collapsed section', async () => {
    const w = setup();
    await ready();
    const toggle = await screen.findByRole('button', { name: /Access history/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(w.requests.some((r) => r.endsWith('/audit'))).toBe(false);
    await userEvent.click(toggle);
    await waitFor(() => expect(w.requests.filter((r) => r.endsWith('/audit'))).toHaveLength(1));
  });
  it('H05 preserves newest-first order and states it', async () => {
    setup({ entries: [event('Unrestrict'), event('Restrict')] });
    await open();
    await screen.findByText(/newest first/i);
    await waitFor(() => expect(rowTexts()).toHaveLength(2));
    expect(rowTexts()[0]).toMatch(/unrestrict|open.*space/i);
    expect(rowTexts()[1]).toMatch(/restrict|limit/i);
  });
  it('H06 creator restriction names the editor, action and folder', async () => {
    setup();
    await open();
    await waitFor(() => {
      ['Alex Editor', 'Runbooks'].forEach((word) => expect(rowTexts().join(' ')).toContain(word));
      expect(rowTexts().join(' ')).toMatch(/restrict|limit/i);
    });
  });
  it('H07 grants name giver, recipient, role and target; revoke and unrestrict are distinct', async () => {
    setup({
      entries: [
        ...['Viewer', 'Commenter', 'Editor', 'Manager'].map((_, i) => event('Grant', 'folder-id', { grantee: { $: 'User', id: guest.id }, role: i + 1 })),
        event('Revoke', 'folder-id', { grantee: { $: 'User', id: guest.id } }),
        event('Unrestrict'),
      ],
    });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(6));
    const rows = rowTexts();
    ['Viewer', 'Commenter', 'Editor', 'Manager'].forEach((role, i) => {
      for (const word of ['Alex Editor', 'Sam Guest', role, 'Runbooks']) expect(rows[i]).toContain(word);
    });
    expect(rows[4]).toMatch(/revok|remov.*access/i);
    expect(rows[5]).toMatch(/unrestrict|everyone|space access|open.*space/i);
    expect(rows[4]).not.toBe(rows[5]);
  });
  it('H08 resolves actor and outside-space grantee without raw ids', async () => {
    setup({ entries: [event('Grant', 'folder-id', { grantee: { $: 'User', id: guest.id }, role: 1 })] });
    await open();
    await waitFor(() => {
      const text = rowTexts().join(' ');
      expect(text).toContain(person.name);
      expect(text).toContain(guest.name);
      expect(text).not.toContain(person.id);
      expect(text).not.toContain(guest.id);
    });
  });
  it('H09 a removed actor or grantee is Former member', async () => {
    setup({
      entries: [event('Grant', 'folder-id', { grantee: { $: 'User', id: 'removed-id' }, role: 1 }), { ...event(), actor: { $: 'Person', id: 'removed-id' } }],
      members: [...people, { id: 'removed-id', name: 'Former member' }],
    });
    await open();
    await waitFor(() => {
      expect(rowTexts().join(' ')).toContain('Former member');
      expect(rowTexts().join(' ')).not.toContain('removed-id');
    });
  });
  it('H10 non-admin history does not reveal emails even when present in cached person data', async () => {
    setup({ members: people.map((p) => ({ ...p, email: `${p.id}@example.com` })) });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(1));
    expect(rowTexts().join(' ')).not.toContain('@example.com');
  });
  it('H11 token grant names its owner and token', async () => {
    setup({
      entries: [
        {
          ...event('Grant', 'folder-id', { grantee: { $: 'User', id: guest.id }, role: 1 }),
          actor: { $: 'Token', id: 'token-id' },
          actorLabel: 'Alex Editor via token Import helper',
          owner: person,
        },
      ],
    });
    await open();
    await waitFor(() => {
      expect(rowTexts().join(' ')).toContain('Alex Editor');
      expect(rowTexts().join(' ')).toContain('Import helper');
    });
  });
  it('H12 administrator read names who, what and when', async () => {
    setup({ entries: [{ $: 'AdminRead', actor: 'admin-id', resource: 'folder-id', path: 'Runbooks', time: '2030-01-02T03:04:05.000Z' } as any] });
    await open();
    await waitFor(() => {
      const text = rowTexts().join(' ');
      expect(text).toContain('Casey Administrator');
      expect(text).toContain('Runbooks');
      expect(text).toMatch(/read/i);
      expect(text).toContain('2030');
    });
  });
  it('H13 missing or deleted targets show meaningful fallback without ids or JSON', async () => {
    setup({ entries: [event('Restrict', 'deleted-id'), event('Restrict', 'not-in-tree-id')] });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(2));

    for (const row of rowTexts()) {
      expect(row).toMatch(/folder|page|unavailable|deleted|removed|resource/i);
      expect(row).not.toMatch(/deleted-id|not-in-tree-id|\{"|\[object Object\]/);
    }
  });
  it('H14 less common entry kinds remain meaningful list items', async () => {
    setup({
      entries: [
        { ...event(), command: { $: 'CreateSpace' } },
        { ...event(), command: { $: 'DeleteResource', id: 'folder-id' } },
        { $: 'MovedAdminGrants', actor: { $: 'Person', id: person.id }, item: 'folder-id', grants: [], time: '2030-01-02T03:04:05Z' },
        { $: 'InvitationGrantDropped', inviter: person.id, user: guest.id, resource: 'folder-id', role: 1, time: '2030-01-02T03:04:05Z' },
        event('Grant', 'space-id', { grantee: { $: 'User', id: guest.id }, role: 1 }),
      ] as any,
    });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(5));

    for (const row of rowTexts()) {
      expect(row.trim().length).toBeGreaterThan(10);
      expect(row).not.toMatch(/\{"|\[object Object\]|actor-id|folder-id|outside-id/);
    }
  });
  it('H15 initially renders at most 20 entries and allows showing the rest', async () => {
    setup({ entries: Array.from({ length: 25 }, () => event()) });
    await open();
    await waitFor(() => expect(rowTexts().length).toBeGreaterThan(0));
    expect(rowTexts().length).toBeLessThanOrEqual(20);
    await userEvent.click(screen.getByRole('button', { name: /show.*more|load.*more|show all/i }));
    await waitFor(() => expect(rowTexts()).toHaveLength(25));
  });
  it('H16 failed history reports an error and leaves the dialog usable', async () => {
    setup({ failed: true });
    await open();
    expect((await screen.findByRole('alert')).textContent?.trim()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'People with access' })).toBeTruthy();
  });
  it('H17 an open history refreshes after a change in the dialog', async () => {
    auth.isAdmin = true;
    const w = setup({ grants: [{ $: 'Fact', relation: { $: 'GrantUser' }, object: 'space-id', subject: guest.id, value: 1 }] });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(1));
    w.answer.entries = [event('Revoke', 'space-id', { grantee: { $: 'User', id: guest.id } }), event()];
    await userEvent.click(screen.getByRole('button', { name: 'Revoke access' }));
    await waitFor(() => expect(rowTexts()).toHaveLength(2));
    expect(w.requests.filter((r) => r.endsWith('/audit')).length).toBeGreaterThan(1);
  });
  it('H18 named toggle exposes expanded state, is keyboard reachable and opens a semantic list', async () => {
    setup();
    await ready();
    const user = userEvent.setup();
    const toggle = await screen.findByRole('button', { name: /Access history/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    for (let i = 0; i < 30 && document.activeElement !== toggle; i++) await user.tab();
    expect(document.activeElement).toBe(toggle);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('true'));
    await waitFor(() => expect(historyList().getAllByRole('listitem')).toHaveLength(1));
  });
  it.skipIf(!parityEnabled)('H20 both builds show the same ordered history and toggle state', async () => {
    setup({ entries: [event('Unrestrict'), event('Grant', 'folder-id', { grantee: { $: 'User', id: guest.id }, role: 2 }), event()] });
    const toggle = await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(3));
    const observation = { expanded: toggle.getAttribute('aria-expanded'), rows: rowTexts().map((text) => text.replace(/\s+/g, ' ').trim()) };
    expect(observation).toEqual(parityObservation('history', observation));
  });
  it('H21 every displayed entry includes its date and time', async () => {
    setup({ entries: [{ ...event('Unrestrict'), time: '2031-02-03T04:05:06.000Z' }, event()] });
    await open();
    await waitFor(() => expect(rowTexts()).toHaveLength(2));
    const rows = rowTexts();
    expect(rows[0]).toMatch(/2031/);
    expect(rows[1]).toMatch(/2030/);

    for (const row of rows) expect(row).toMatch(/\d{1,2}:\d{2}/);
  });
});
