/** HTTP acceptance with the same isolated real-Postgres world as myNotesFolder.test.ts. */
import { describe, expect, it } from 'vitest';
import { useAgentWorld } from '../agentHidden.fixture.js';
import { query } from '../db/pool.js';
import * as S from './store.js';
import { requestFor } from './identity.js';
import { wire } from './wire.js';
import * as K from '../authz/kernel.js';
import { spaceEvents } from '../authz/audits.js';
import type * as T from '../authz/types.js';
import * as fixture from '../fixture.js';
import { sessionHeadersFor } from '../auth/testSessions.js';

describe('Access history and Only me HTTP acceptance (real PG)', () => {
  const w = useAgentWorld();
  let serial = 0;

  async function folder(restricted = true) {
    const name = `Personal notes ${++serial}`;
    const res = await w.call('editor', 'POST', '/api/folders', { parent: w.space, name, ...(restricted ? { restricted: true } : {}) });
    expect(res.status, res.text).toBe(201);

    return { id: res.json().id as string, name };
  }

  async function audit(who: 'spaceAdmin' | 'instanceAdmin' = 'spaceAdmin') {
    const res = await w.call(who, 'GET', `/api/nodes/${w.space}/audit`);
    expect(res.status, res.text).toBe(200);

    return res.json();
  }

  async function share(id: string, user = w.users.grantee.id) {
    const r = await w.call('editor', 'PUT', `/api/nodes/${id}/grants/user/${user}`, { role: 'viewer' });
    expect(r.status, r.text).toBe(200);
  }

  it('H08 HTTP names every actor and grantee, including a guest outside the space', async () => {
    const f = await folder();
    await share(f.id);
    const body = await audit();
    expect(body.people).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: w.users.editor.id, name: w.users.editor.name }),
        expect.objectContaining({ id: w.users.grantee.id, name: w.users.grantee.name }),
      ]),
    );
  });
  it('H09 HTTP names a removed person Former member', async () => {
    const f = await folder();
    await share(f.id, w.users.outsider.id);
    const gone = await w.call('instanceAdmin', 'DELETE', `/api/users/${w.users.outsider.id}`);
    expect(gone.status, gone.text).toBe(204);
    const body = await audit();
    expect(body.people).toBeInstanceOf(Array);
    expect(body.people).toContainEqual({ id: w.users.outsider.id, name: 'Former member' });
  });
  it('H10 HTTP includes emails for instance administrators only', async () => {
    await folder();
    const manager = await audit();
    expect(manager.people).toBeInstanceOf(Array);
    expect(manager.people.length).toBeGreaterThan(0);

    for (const p of manager.people) expect(p).not.toHaveProperty('email');
    await S.transaction(async () => {
      await S.apply(
        { $: 'Person', id: await S.id('user', w.users.instanceAdmin.id) },
        { $: 'Grant', resource: await S.id('node', w.space), grantee: { $: 'User', id: await S.id('user', w.users.instanceAdmin.id) }, role: 4 },
      );
    });
    const admin = await audit('instanceAdmin');
    expect(admin.people).toEqual(expect.arrayContaining([expect.objectContaining({ id: w.users.editor.id, email: w.users.editor.email })]));
  });
  it('O03 HTTP creates an already restricted folder managed by its creator', async () => {
    const f = await folder();
    const node = (await w.call('editor', 'GET', `/api/nodes/${f.id}`)).json();
    expect(node.restricted).toBe(true);
    expect(node.role).toBe('manager');
    expect((await w.call('viewer', 'GET', `/api/nodes/${f.id}`)).status).toBe(404);
  });
  it('O04 tree and search used by quick switcher hide restricted content from another member and retain manager access', async () => {
    const f = await folder();
    // Search indexes pages, not folders. A named page inside the folder checks the same ACL boundary.
    const made = await w.call('editor', 'POST', '/api/pages', { parent: f.id, space: w.space, title: f.name });
    expect(made.status, made.text).toBe(201);
    const page = made.json().id as string;

    for (const who of ['viewer', 'spaceAdmin'] as const) {
      const tree = await w.call(who, 'GET', `/api/spaces/${w.space}/tree`);
      expect(tree.status).toBe(200);
      const search = await w.call(who, 'GET', `/api/search?space=${w.space}&q=${encodeURIComponent(f.name)}`);
      expect(search.status, search.text).toBe(200);

      if (who === 'viewer') {
        expect(tree.text).not.toContain(f.id);
        expect(search.text).not.toContain(page);
      } else {
        expect(tree.text).toContain(f.id);
        expect(search.text).toContain(page);
      }
    }
  });
  it('O06 HTTP refused restricted creation leaves no folder or authorization log write', async () => {
    const before = await query<{ count: string }>('SELECT count(*) FROM authorization_log');
    const res = await w.call('editorToken', 'POST', '/api/folders', { parent: w.space, name: 'Refused notes', restricted: true });
    expect(res.status).toBe(403);
    expect((await w.call('spaceAdmin', 'GET', `/api/spaces/${w.space}/tree`)).text).not.toContain('Refused notes');
    expect(await query('SELECT count(*) FROM authorization_log')).toEqual(before);
  });
  it('O10 HTTP guest creates a restricted folder inside their writable shared folder', async () => {
    const parent = await folder();
    const grant = await w.call('editor', 'PUT', `/api/nodes/${parent.id}/grants/user/${w.users.grantee.id}`, { role: 'editor' });
    expect(grant.status, grant.text).toBe(200);
    const res = await w.call('grantee', 'POST', '/api/folders', { parent: parent.id, name: 'Guest notes', restricted: true });
    expect(res.status, res.text).toBe(201);
    const node = (await w.call('grantee', 'GET', `/api/nodes/${res.json().id}`)).json();
    expect(node.restricted).toBe(true);
    expect(node.role).toBe('manager');
  });
  it('H21 HTTP gives every audit entry a parseable event time', async () => {
    await folder();
    const body = await audit();
    expect(body.entries.length).toBeGreaterThan(0);

    for (const entry of body.entries) {
      expect(entry).toHaveProperty('time');
      expect(Number.isFinite(new Date(entry.time).getTime())).toBe(true);
    }
  });
  it('H22 event times match the authorization log for restrict, grant, revoke, unrestrict, batch, invitation and moved grants', async () => {
    const f = await folder();
    await share(f.id);
    expect((await w.call('editor', 'PUT', `/api/nodes/${f.id}/grants/user/${w.users.instanceAdmin.id}`, { role: 'manager' })).status).toBe(200);
    expect((await w.call('editor', 'DELETE', `/api/nodes/${f.id}/grants/user/${w.users.grantee.id}`)).status).toBe(200);
    expect((await w.call('editor', 'DELETE', `/api/nodes/${f.id}/restriction`)).status).toBe(200);

    const admin = { $: 'Person' as const, id: await S.id('user', w.users.instanceAdmin.id) },
      space = await S.id('node', w.space),
      target = await S.id('node', f.id),
      grantee = await S.id('user', w.users.grantee.id);

    const destination = (await fixture.createSpace('Destination for moved grants', w.users.spaceAdmin.id)).slug;
    await S.transaction(async () => {
      await S.apply(admin, {
        $: 'AdminBatch',
        changes: [
          { $: 'SpaceGrant', space, grantee: { $: 'User', id: admin.id }, role: 4 },
          { $: 'SpaceGrant', space: await S.id('node', destination), grantee: { $: 'User', id: admin.id }, role: 4 },
          { $: 'SpaceGrant', space, grantee: { $: 'User', id: grantee }, role: 1 },
          { $: 'SpaceGrant', space, grantee: { $: 'User', id: await S.id('user', w.users.viewer.id) }, role: 2 },
        ],
      });
      // FirstSignIn requires a new kernel user, not an already-known account.
      const freshUser = Math.max(...(await S.current()).ids.filter((i) => i.kind === 'user').map((i) => i.nat)) + 1000;
      await S.apply(
        { $: 'SignIn' },
        {
          $: 'FirstSignIn',
          user: freshUser,
          synced: false,
          invitation: {
            $: 'Some',
            value: {
              $: 'Invitation',
              inviter: admin.id,
              grants: [
                { $: 'InvitationGrant', resource: target, role: 1 },
                { $: 'InvitationGrant', resource: space, role: 1 },
              ],
            },
          },
        },
      );
      await S.apply(admin, { $: 'Grant', resource: target, grantee: { $: 'User', id: admin.id }, role: 4 });
      await S.apply(admin, { $: 'MoveResource', id: target, destination: await S.id('node', destination) });
    });
    // Attribute each row to its own accepted event, independently of when a reader acquired audit access.
    // spaceEvents is the kernel's ungated space audit; H23 separately checks the reader gate.
    const log = await query<{ record: T.State }>('SELECT record FROM authorization_log ORDER BY sequence');

    for (const slug of [w.space, destination]) {
      const nat = await S.id('node', slug);
      let state: T.State | undefined;
      let expected: { entry: unknown; time: number }[] = [];

      for (const { record } of log) {
        if (record.$ === 'Genesis') {
          state = record;
          continue;
        }

        if (!state || record.$ !== 'Event') continue;
        const before = spaceEvents(state, nat);
        state = { ...record, before: state };
        const after = spaceEvents(state, nat);
        const added = after.slice(0, Math.max(0, after.length - before.length));
        expected = [...((await wire(added)) as unknown[]).map((entry) => ({ entry, time: record.now })), ...expected];
      }

      const body = (await w.call('spaceAdmin', 'GET', `/api/nodes/${slug}/audit`)).json();
      expect(body.entries.length).toBeGreaterThan(0);
      expect(body.entries.map(({ time, ...entry }: any) => ({ entry, time: new Date(time).getTime() }))).toEqual(expected);
    }
  });
  it('H23 removing times leaves exactly the kernel audit, in content count and order', async () => {
    await folder();
    const body = await audit();
    const expected = await wire(K.audit((await S.current()).state, await requestFor(w.users.spaceAdmin), await S.id('node', w.space)));
    expect(body.entries.filter((e: any) => e.$ !== 'AdminRead').map(({ time: _, ...entry }: any) => entry)).toEqual(expected);
  });
  it('H24 newest-first times include the administrator read original recorded time', async () => {
    const f = await folder();
    const made = await w.call('editor', 'POST', '/api/pages', { parent: f.id, space: w.space, title: 'Administrator read target' });
    expect(made.status, made.text).toBe(201);
    const adminReader = await fixture.createUser({ email: 'audit-reader@example.com', name: 'Audit Reader', isAdmin: true, username: 'auditreader' });
    const read = await w.app.inject({ method: 'GET', url: `/api/pages/${made.json().id}`, headers: await sessionHeadersFor(adminReader.id) });
    expect(read.statusCode, read.body).toBe(200);

    const rows = await query<{ at: Date; meta: { resource: string } }>(
      "SELECT at,meta FROM audit_log WHERE action='access.admin_read' AND target=$1 ORDER BY at DESC",
      [w.space],
    );

    expect(rows.length).toBeGreaterThan(0);
    await folder(); // A later kernel event must sort ahead of the earlier administrator read.
    const body = await audit();
    const entry = body.entries.find((e: any) => e.$ === 'AdminRead' && e.resource === rows[0].meta.resource);
    expect(entry).toBeDefined();
    expect(new Date(entry.time).getTime()).toBe(rows[0].at.getTime());
    const times = body.entries.map((e: any) => new Date(e.time).getTime());
    expect(times.every(Number.isFinite)).toBe(true);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
  it('H25 denied readers receive an empty audit without names, timestamps or counts', async () => {
    await folder();

    for (const who of ['editor', 'viewer', 'grantee', 'editorToken'] as const) {
      const res = await w.call(who, 'GET', `/api/nodes/${w.space}/audit`);
      expect(res.status).toBe(200);
      const body = res.json();
      expect(body.entries).toEqual([]);
      expect(body.people ?? []).toEqual([]);
      expect(Object.keys(body).filter((k) => k !== 'entries' && k !== 'people')).toEqual([]);
    }
  });
});
