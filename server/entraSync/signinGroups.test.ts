/**
 * The membership step at a plain first Microsoft sign-in (ADR 0043): when it runs, what it adds, the generation
 * fence, and a Graph failure. Graph is a stubbed `fetch`; the kernel and the database are real.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setUpTestSchema } from '../db/testSchema.js';

const TENANT = '11111111-1111-4111-8111-111111111111';

const GRAPH = 'https://graph.acme.example/v1.0';

const ISSUER = `https://login.acme.example/${TENANT}/v2.0`;

process.env.ENTRA_TENANT_ID = TENANT;

process.env.ENTRA_CLIENT_ID = 'client-id';

process.env.ENTRA_CLIENT_SECRET = 'client-secret';

process.env.ENTRA_GRAPH_URL = GRAPH;

process.env.ENTRA_ISSUER = ISSUER;

process.env.ENTRA_SYNC_INTERVAL_MINUTES = '15';

const { __resetAuthConfigForTests } = await import('../auth/config.js');

const S = await import('../authorization/store.js');

const { ensureUser } = await import('../authorization/syncUsers.js');

const { createGroup, deleteGroup } = await import('../authorization/syncGroups.js');

const { addSigninGroups, firstSignIn } = await import('./signinGroups.js');

const { startGeneration } = await import('./runStore.js');

const { snapshot } = await import('../authz/replay.js');

const { has } = await import('../authz/facts.js');

const { query } = await import('../db/pool.js');

/** A fake Graph: a token, then the person's groups in two pages. `before` runs before each group page is answered. */
function fakeGraph(groups: string[], answer: { status?: number; before?: () => Promise<void> | void } = {}) {
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));

    if (url.pathname.endsWith('/oauth2/v2.0/token')) return Response.json({ access_token: 'token' });
    expect(new Headers(init?.headers).get('ConsistencyLevel')).toBe('eventual');
    await answer.before?.();

    if (answer.status) return new Response('{}', { status: answer.status, headers: { 'retry-after': '1' } });
    const second = url.searchParams.get('page') === '2';
    const half = Math.ceil(groups.length / 2);

    return Response.json({
      value: (second ? groups.slice(half) : groups.slice(0, half)).map(id => ({ '@odata.type': '#microsoft.graph.group', id })),
      ...(second ? {} : { '@odata.nextLink': `${url.origin}${url.pathname}?page=2` }),
    });
  });
}

let n = 0;

async function person() {
  const oid = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const { userId } = await ensureUser({ oid, email: `person${n}@acme.example`, name: `Person ${n}`, active: true }, 'graph');

  return { userId, objectId: oid, tenant: TENANT };
}

async function group(key: string) { return S.transaction(() => createGroup(key, `Group ${key.slice(-4)}`)); }

async function isMember(groupKey: string, userId: string) {
  const facts = snapshot((await S.current()).state);

  return has(facts, { $: 'Fact', relation: { $: 'MemberUser' }, object: await S.id('group', groupKey), subject: await S.id('user', userId), value: 0 });
}

const gid = (i: number) => `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`;

describe('Entra group memberships at first sign-in (ADR 0043)', () => {
  let teardown: () => Promise<void>;
  beforeAll(async () => { __resetAuthConfigForTests(); teardown = await setUpTestSchema(); });
  afterAll(async () => { await teardown(); __resetAuthConfigForTests(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('runs only for a plain first Microsoft sign-in that created a synced user, with the schedule on', () => {
    const microsoft = { objectId: 'oid', tenant: TENANT };
    const plain = { microsoft, createdUser: { id: 'u1', synced: true }, signedInUser: 'u1', linkedUser: 'u1' };
    expect(firstSignIn(plain, 302)).toEqual({ userId: 'u1', objectId: 'oid', tenant: TENANT });
    expect(firstSignIn(plain, 400)).toBeUndefined();
    expect(firstSignIn({ ...plain, createdUser: { id: 'u1', synced: false } }, 302)).toBeUndefined(); // invited
    expect(firstSignIn({ microsoft, signedInUser: 'u1' }, 302)).toBeUndefined(); // a later sign-in
    expect(firstSignIn({ microsoft, linkedUser: 'u1' }, 302)).toBeUndefined(); // a link
    expect(firstSignIn({ ...plain, microsoft: { objectId: 'oid', tenant: 'other' } }, 302)).toBeUndefined();
    process.env.ENTRA_SYNC_INTERVAL_MINUTES = '0';
    __resetAuthConfigForTests();

    try { expect(firstSignIn(plain, 302)).toBeUndefined(); }
    finally { process.env.ENTRA_SYNC_INTERVAL_MINUTES = '15'; __resetAuthConfigForTests(); }
  });

  it('adds the person to live synced groups only, as Sync with the signin audit, across pages', async () => {
    const who = await person();
    const [live, member, deleted] = [gid(1), gid(2), gid(3)];
    await group(live);
    const memberNat = await group(member);
    await S.transaction(async () => S.apply({ $: 'Sync' }, { $: 'AddMember', group: memberNat, member: { $: 'User', id: await S.id('user', who.userId) } }));
    const deletedNat = await group(deleted);
    await S.transaction(() => deleteGroup(deletedNat));
    fakeGraph([live.toUpperCase(), member, deleted, gid(4) /* not assigned */]);

    expect(await addSigninGroups(who)).toEqual({ added: 1, skipped: 1 });
    expect(await isMember(live, who.userId)).toBe(true);
    const audit = await query<{ meta: unknown }>(`SELECT meta FROM audit_log WHERE action = 'group.member_added' AND target = $1`, [who.userId]);
    expect(audit.map(r => r.meta)).toEqual([{ actor: 'sync', via: 'signin', group: live }]);
  });

  it('writes nothing once a run started after the generation read', async () => {
    const who = await person();
    await group(gid(5));
    fakeGraph([gid(5)], { before: async () => { await startGeneration(); } });
    expect(await addSigninGroups(who)).toEqual({ added: 0, skipped: 0, failed: 'superseded' });
    expect(await isMember(gid(5), who.userId)).toBe(false);
  });

  it('stops with no write when Graph throttles, without a retry', async () => {
    const who = await person();
    await group(gid(6));
    let calls = 0;
    fakeGraph([gid(6)], { status: 429, before: () => { calls++; } });
    expect(await addSigninGroups(who)).toEqual({ added: 0, skipped: 0, failed: 'graph' });
    expect(calls).toBe(1);
    expect(await isMember(gid(6), who.userId)).toBe(false);
  });
});
