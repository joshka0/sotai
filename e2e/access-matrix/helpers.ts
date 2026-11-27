// Fixtures and audit readers shared by the access matrix cases.
import assert from 'node:assert/strict';
import { type World, type Person, type Role, type Wire, as, unique } from './client.ts';

export type Room = { space: { id: string; slug: string; name: string }; mona: Person };

export type AdminRead = { actor: string; time: string; resource: string; path?: string };

export type Grant = { actor: string; kind: 'Grant' | 'Revoke'; grantee: string; role?: number };

export const forbidden = (status: number, label: string) => assert.equal(status, 403, `${label}: expected 403, got ${status}`);

export const refused = (wire: Wire, label: string, secret?: string) => {
  assert.ok([401, 403, 404].includes(wire.status), `${label}: expected a refusal (401, 403 or 404), got ${wire.status}`);

  if (secret) assert.ok(!wire.text.includes(secret), `${label}: the refusal leaks content`);
};

export const ROLE = { none: 0, viewer: 1, commenter: 2, editor: 3, manager: 4 } as const;

/**
 * A new space whose manager is `mona`. The instance admin (Dana) creates it and
 * then removes her own grant, so everything she reads in it is admin-only
 * (rule 105). Pages are written by `mona`, so Dana does not hold a creator grant.
 */
export async function room(w: World, label = 'Planning'): Promise<Room> {
  const space = await w.space(label);
  const mona = await w.person('mona');
  await w.grant(space.id, mona, 'manager');
  await w.revoke(space.id, w.admin);
  const own = (await w.http(`/api/nodes/${space.id}`, 'GET', undefined, as(w.admin))).body;
  assert.equal(own?.role, 'viewer', 'harness: after removing her grant the admin holds only the admin read rank');

  return { space, mona };
}

/** Mona's markdown page in the room. */
export const pageIn = (w: World, r: Room, title: string, markdown: string, parent = r.space.id, kind: 'doc' | 'table' | 'board' | 'form' | 'base' = 'doc') =>
  w.page(r.mona.cookie, parent, `${title} ${unique()}`, kind === 'doc' ? markdown : undefined, kind);

/** The audit of a space as its manager reads it (rule 107): admin reads and role changes. */
export async function audit(w: World, space: string, reader: Person): Promise<{ reads: AdminRead[]; grants: Grant[]; status: number; wire: Wire }> {
  const wire = await w.http(`/api/nodes/${space}/audit`, 'GET', undefined, as(reader));
  const entries: any[] = wire.body?.entries ?? [];

  const reads = entries
    .filter((e) => e.$ === 'AdminRead')
    .map((e) => ({ actor: e.actor, time: e.time, resource: e.resource, ...(e.path !== undefined ? { path: e.path } : {}) }) as AdminRead);

  const grants = entries
    .filter((e) => e.$ === 'AuditEntry' && (e.command?.$ === 'Grant' || e.command?.$ === 'Revoke'))
    .map((e) => ({ actor: e.actor?.id, kind: e.command.$, grantee: e.command.grantee?.id, role: e.command.role }) as Grant);

  return { reads, grants, status: wire.status, wire };
}

const key = (r: AdminRead) => `${r.actor}|${r.resource}|${r.path ?? ''}`;

const tally = (reads: AdminRead[]) => {
  const m = new Map<string, number>();

  for (const r of reads) m.set(key(r), (m.get(key(r)) ?? 0) + 1);

  return m;
};

/** Runs `action` and returns the admin-read entries that it added to the audit of the room. */
export async function added(w: World, r: Room, action: () => Promise<unknown>): Promise<AdminRead[]> {
  const before = tally((await audit(w, r.space.id, r.mona)).reads);
  await action();
  const after = (await audit(w, r.space.id, r.mona)).reads;
  const seen = new Map(before);
  const fresh: AdminRead[] = [];

  for (const entry of after) {
    const left = seen.get(key(entry)) ?? 0;

    if (left > 0) seen.set(key(entry), left - 1);
    else fresh.push(entry);
  }

  return fresh;
}

/** Asserts that `action` wrote exactly one admin-read entry per listed resource, for the instance admin, now. */
export async function expectReads(w: World, r: Room, resources: string[], action: () => Promise<unknown>, label: string, path?: string) {
  const fresh = await added(w, r, action);
  assert.deepEqual(fresh.map((e) => e.resource).sort(), [...resources].sort(), `${label}: the new admin-read entries name exactly the opened resources`);

  for (const entry of fresh) {
    assert.equal(entry.actor, w.admin.id, `${label}: the entry names the admin who read`);
    assert.ok(Math.abs(Date.parse(entry.time) - Date.now()) < 5 * 60_000, `${label}: the entry has the time of the read (${entry.time})`);

    if (path !== undefined) assert.equal(entry.path, path, `${label}: the entry names the file path`);
  }

  return fresh;
}

/** Asserts that `action` wrote no admin-read entry. */
export async function expectNoReads(w: World, r: Room, action: () => Promise<unknown>, label: string) {
  const fresh = await added(w, r, action);
  assert.deepEqual(fresh, [], `${label}: no admin-read entry is written`);
}

/** A GET as the instance admin that must return the marker, as the control that the read happened. */
export async function open(w: World, route: string, markers: string[], label: string, who: { cookie: string } = w.admin) {
  const wire = await w.http(route, 'GET', undefined, as(who));
  assert.equal(wire.status, 200, `${label}: ${route} answers 200, got ${wire.status} ${wire.text.slice(0, 200)}`);

  for (const marker of markers) assert.ok(wire.text.includes(marker), `${label}: the answer holds "${marker}"`);

  return wire;
}

/** Effective rank of `who` on a node: the role name, or 'none' when the node is not readable. */
export async function roleOf(w: World, node: string, who: Person): Promise<string> {
  const wire = await w.http(`/api/nodes/${node}`, 'GET', undefined, as(who));

  return wire.status === 200 ? String(wire.body.role) : 'none';
}

export type Change = { space: string; subject: { type: string; id: string }; role: string };

export const user = (id: string) => ({ type: 'user', id });

export const everyone = { type: 'group', id: 'everyone' };

export const change = (space: string, subject: { type: string; id: string }, role: string): Change => ({ space, subject, role });

export const batch = (w: World, changes: unknown, auth: { cookie?: string; token?: string } = as(w.admin)) =>
  w.http('/api/admin/access/batch', 'POST', { changes }, auth);

export async function matrix(w: World) {
  return w.ok(await w.http('/api/admin/access/matrix', 'GET', undefined, as(w.admin)), 'matrix') as {
    groups: { id: string; name: string }[];
    spaces: { id: string; name: string; grants: { type: string; id: string; role: Role }[] }[];
  };
}

/** The space-level role the matrix reports for a subject, or 'none'. */
export async function matrixRole(w: World, space: string, type: string, id: string) {
  const grants = (await matrix(w)).spaces.find((s) => s.id === space)?.grants ?? [];

  return grants.find((g) => g.type === type && g.id === id)?.role ?? 'none';
}
