import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { APP_ID, ORIGIN, OTHER_TENANT, TENANT } from '../entra/fakeEntra.ts';
import { AUDIENCE, CALLER, ENV, Client, field, fixture, object } from './client.ts';

export interface Case { id: string; name: string; run: () => Promise<void> }

export async function fixtures(c: Client) {
  const a = await c.person('Alex Vale'), b = await c.person('Blair Reed');
  const admin = { cookie: c.world.admin.cookie };
  const makeSpace = async (name: string) => object(c.ok(await c.http('/api/spaces', 'POST', { name }, admin), 'create space'));
  const spaceA = await makeSpace('Alex workspace'), spaceB = await makeSpace('Blair workspace');

  for (const [space, person] of [[spaceA, a], [spaceB, b]] as const) {
    c.ok(await c.http(`/api/nodes/${field(space, 'id')}/grants/user/${person.id}`, 'PUT', { role: 'editor' }, admin), 'grant owner rights');
  }

  const page = async (space: Record<string, unknown>, title: string, text: string) => {
    const id = field(c.ok(await c.http('/api/pages', 'POST', { parent: field(space, 'id'), title, kind: 'doc' }, admin), 'create page'), 'id');
    c.ok(await c.http(`/api/pages/${id}`, 'PUT', { markdown: `# ${title}\n\n${text}` }, admin), 'write page');

    return id;
  };

  const marker = 'delegatedcanary';
  const openA = await page(spaceA, 'Alex notes', `${marker} alexvisible`);
  const hiddenA = await page(spaceA, 'Restricted notes', `${marker} hiddencanary`);
  c.ok(await c.http(`/api/nodes/${hiddenA}/restriction`, 'PUT', undefined, admin), 'restrict page');
  const openB = await page(spaceB, 'Blair notes', `${marker} blairvisible`);
  const patA = await c.pat(a, ['read', 'write']), readPatA = await c.pat(a, ['read']);
  const patB = await c.pat(b, ['read', 'write']);

  // Controls check both the seeded access shape and the MCP transport before any new behavior is tested.
  for (const [pat, visible, forbidden] of [[patA, openA, hiddenA], [patB, openB, openA]]) {
    await c.admitted(pat);
    assert.equal(field(await c.data(pat, 'sotai_read_page', { id: visible }), 'id'), visible);
    assert.equal((await c.tool(pat, 'sotai_read_page', { id: forbidden })).isError, true);
    const search = JSON.stringify(await c.data(pat, 'sotai_search_pages', { query: marker }));
    assert.ok(search.includes(visible), 'fixture search index must contain the visible page');
    assert.ok(!search.includes(forbidden), 'fixture search must filter the forbidden page');
  }

  const link = field(c.ok(await c.http(`/api/nodes/${openA}/share-links`, 'POST', {}, { cookie: a.cookie }), 'share link fixture'), 'id');
  assert.equal(await c.socket(openA, { cookie: a.cookie }), 101, 'cookie socket control');
  const oauth = await c.oauth(a);
  await c.admitted(oauth);

  return { a, b, admin, spaceA, spaceB, openA, hiddenA, openB, marker, patA, readPatA, patB, link, oauth };
}

export function cases(c: Client, f: Awaited<ReturnType<typeof fixtures>>): Case[] {
  const valid = () => c.token(f.a.oid);

  const negative = (id: string, name: string, claims: Record<string, unknown>, options: Parameters<Client['token']>[2] = {}): Case => ({ id, name, run: async () => {
    assert.equal((await c.initialize(c.token(f.a.oid, claims, options))).status, 401, `${id}: invalid credential must be refused`);
    await c.admitted(valid());
  } });

  const ids = (data: unknown, key: string, id: string) => z.array(z.record(z.string(), z.unknown())).parse(object(data)[key]).map(row => field(row, id));
  const now = () => Math.floor(Date.now() / 1000);
  const key = (user: string) => `entra:${CALLER}:${user}`;
  const audit = async (user: string) => object(c.ok(await c.http(`/api/agents/${encodeURIComponent(key(user))}/audit`, 'GET', undefined, f.admin), 'agent audit'));

  return [
    { id: 'E03', name: 'both allowed audiences admit Sotai.Read and Sotai.Write tokens', run: async () => {
      for (const aud of [AUDIENCE, APP_ID]) for (const scp of ['Sotai.Read', 'Sotai.Write', 'openid Sotai.Read profile']) await c.admitted(c.token(f.a.oid, { aud, scp }));
    } },
    negative('E01', 'unpublished signing key', {}, { outsideKey: true }),
    negative('E01', 'unknown key id', {}, { kid: 'absent-key' }),
    negative('E01', 'RS384 is refused even with the published RSA key', {}, { alg: 'RS384' }),
    negative('E02', 'different v2 issuer', { iss: `${ORIGIN}/${OTHER_TENANT}/v2.0` }),
    negative('E02', 'v1 issuer', { iss: `${ORIGIN}/${TENANT}/` }),
    negative('E03', 'unrelated audience', { aud: 'api://unrelated-resource' }),
    negative('E04', 'outside tenant', { tid: OTHER_TENANT }),
    negative('E05', 'unapproved caller', { azp: randomUUID() }),
    negative('E05', 'missing caller', { azp: undefined }),
    negative('E06', 'missing delegated scope', { scp: undefined }),
    negative('E06', 'app-only roles', { scp: undefined, roles: ['Sotai.Write'] }),
    negative('E06', 'unrelated delegated scope', { scp: 'User.Read' }),
    negative('E06', 'scope names cannot match a substring', { scp: 'Other.Sotai.Read Sotai.Write.All' }),
    { id: 'E07', name: 'expiration and not-before outside skew refuse; inside skew admit', run: async () => {
      assert.equal((await c.initialize(c.token(f.a.oid, { exp: now() - 360 }))).status, 401);
      assert.equal((await c.initialize(c.token(f.a.oid, { nbf: now() + 360 }))).status, 401);
      await c.admitted(c.token(f.a.oid, { exp: now() - 240 }));
      await c.admitted(c.token(f.a.oid, { nbf: now() + 240 }));
    } },
    negative('R01', 'unknown object id', { oid: randomUUID() }),
    negative('R01', 'missing object id', { oid: undefined }),
    { id: 'R02', name: 'already disabled and later disabled people are refused', run: async () => {
      const person = await fixture('disabled user seed', () => c.person('Casey Moss'));
      const token = c.token(person.oid);
      await c.admitted(token);
      c.ok(await c.http(`/api/users/${person.id}`, 'PATCH', { disabled: true }, f.admin), 'disable person');
      assert.equal((await c.initialize(token)).status, 401, 'same token after disable');
      assert.equal((await c.initialize(c.token(person.oid))).status, 401, 'fresh token for already disabled person');
      await c.admitted(valid());
    } },
    { id: 'R03', name: 'read scope denies create and update without writes; write scope performs both', run: async () => {
      const read = c.token(f.a.oid, { scp: 'Sotai.Read' });
      await c.admitted(read);
      const before = await c.data(f.patA, 'sotai_read_page', { id: f.openA });
      const createArgs = { space: field(f.spaceA, 'slug'), parentPath: '', title: 'Forbidden new page', markdown: 'mustnotbewritten' };

      for (const token of [f.readPatA, read]) {
        const create = await c.tool(token, 'sotai_create_page', createArgs);
        assert.equal(create.isError, true, 'read-only create must refuse');
        const update = await c.tool(token, 'sotai_update_page', { id: f.openA, markdown: '# Unexpected replacement\n\nmustnotbewritten' });
        assert.equal(update.isError, true, 'read-only update must refuse');
      }

      assert.deepEqual(await c.data(f.patA, 'sotai_read_page', { id: f.openA }), before, 'refused update must leave page unchanged');
      assert.deepEqual(ids(await c.data(f.patA, 'sotai_search_pages', { query: 'mustnotbewritten' }), 'hits', 'id'), [], 'refused create must leave no page');
      const write = valid();
      const made = await c.data(write, 'sotai_create_page', { ...createArgs, title: 'Permitted new page', markdown: 'createdwithdelegation' });
      const id = field(made, 'id');
      await c.data(write, 'sotai_update_page', { id, markdown: '# Permitted new page\n\nupdatedwithdelegation' });
      assert.match(field(await c.data(f.patA, 'sotai_read_page', { id }), 'markdown'), /updatedwithdelegation/);
    } },
    { id: 'R04', name: 'write delegation never lists, searches or reads inaccessible pages', run: async () => {
      const token = valid();
      const spaces = ids(await c.data(token, 'sotai_list_spaces'), 'spaces', 'slug');
      assert.ok(spaces.includes(field(f.spaceA, 'slug')));
      assert.ok(!spaces.includes(field(f.spaceB, 'slug')));
      const tree = JSON.stringify(await c.data(token, 'sotai_list_tree', { space: field(f.spaceA, 'slug') }));
      assert.ok(tree.includes(f.openA)); assert.ok(!tree.includes(f.hiddenA));
      const hits = ids(await c.data(token, 'sotai_search_pages', { query: f.marker }), 'hits', 'id');
      assert.ok(hits.includes(f.openA)); assert.ok(!hits.includes(f.hiddenA)); assert.ok(!hits.includes(f.openB));

      for (const id of [f.hiddenA, f.openB]) {
        const result = await c.tool(token, 'sotai_read_page', { id });
        assert.equal(result.isError, true); assert.doesNotMatch(JSON.stringify(result), /hiddencanary|blairvisible/);
      }

      assert.match(field(await c.data(token, 'sotai_read_page', { id: f.openA }), 'markdown'), /alexvisible/);
    } },
    { id: 'R05', name: 'two people through one app keep separate spaces, search results and pages', run: async () => {
      for (const [person, space, visible, hidden] of [[f.a, f.spaceA, f.openA, f.openB], [f.b, f.spaceB, f.openB, f.openA], [f.a, f.spaceA, f.openA, f.openB]] as const) {
        const token = c.token(person.oid);
        const spaces = ids(await c.data(token, 'sotai_list_spaces'), 'spaces', 'slug');
        assert.deepEqual(spaces, [field(space, 'slug')]);
        const hits = ids(await c.data(token, 'sotai_search_pages', { query: f.marker }), 'hits', 'id');
        assert.deepEqual(hits, [visible]);
        assert.equal(field(await c.data(token, 'sotai_read_page', { id: visible }), 'id'), visible);
        assert.equal((await c.tool(token, 'sotai_read_page', { id: hidden })).isError, true);
      }
    } },
    { id: 'R07', name: 'repeat app-person calls retain the same agent without another creation', run: async () => {
      await c.admitted(valid());
      const before = await audit(f.a.id);
      z.array(z.unknown()).parse(before.entries);
      const bindings = () => fixture('agent binding observer', () => c.world.rows<{ id: string; nat: number }>('SELECT id, nat::float8 AS nat FROM authorization_ids WHERE kind = $1 AND id LIKE $2 ORDER BY id', ['agent', `entra:${CALLER}:%`]));
      const initial = await bindings();
      assert.equal(initial.filter(row => row.id === key(f.a.id)).length, 1, 'one binding for the designed key');
      const creations = () => fixture('agent creation observer', () => c.world.count("SELECT count(*) n FROM authorization_log WHERE record->'command'->>'$' = 'CreateAgent'"));
      const count = await creations();

      for (let i = 0; i < 3; i++) await c.data(valid(), 'sotai_list_spaces');
      assert.deepEqual(await audit(f.a.id), before, 'repeat calls cannot create another agent audit');
      // The public agent audit exposes revokes only. Read-only DB evidence observes stable identity and creation count.
      assert.deepEqual(await bindings(), initial, 'the same agent identity must survive every call');
      assert.equal(await creations(), count, 'no second agent may be created');
    } },
    { id: 'S01', name: 'Entra tokens cannot authenticate REST, socket or share-link revoke', run: async () => {
      const token = valid();
      const rest = await c.http('/api/spaces', 'GET', undefined, { token });
      const anonymous = await c.http('/api/spaces');
      assert.equal(anonymous.status, 401); assert.equal(rest.status, anonymous.status);
      assert.equal((await c.http('/api/spaces', 'GET', undefined, { cookie: f.a.cookie })).status, 200);
      const socketAnonymous = await c.socket(f.openA, {});
      assert.equal(socketAnonymous, 401); assert.equal(await c.socket(f.openA, { token }), socketAnonymous);
      assert.equal((await c.http(`/api/share-links/${f.link}`, 'DELETE', undefined, { token })).status, 401);
      assert.equal((await c.http(`/api/share-links/${f.link}`, 'DELETE')).status, 401);
      assert.equal((await c.http(`/api/nodes/${f.openA}?share=${f.link}`)).status, 200, 'refused revoke must leave the link usable');
      await c.admitted(token);
    } },
    { id: 'S02', name: 'MCP ignores a more privileged cookie and an invalid token cannot fall back', run: async () => {
      assert.equal((await c.initialize(c.token(f.a.oid, { azp: randomUUID() }), f.admin.cookie)).status, 401);
      const token = c.token(f.a.oid, { scp: 'Sotai.Read' });
      await c.admitted(token, f.admin.cookie);
      const result = await c.tool(token, 'sotai_read_page', { id: f.hiddenA }, f.admin.cookie);
      assert.equal(result.isError, true, 'admin cookie cannot widen page rights');
      assert.equal((await c.tool(token, 'sotai_create_page', { space: field(f.spaceA, 'slug'), parentPath: '', title: 'Cookie escalation' }, f.admin.cookie)).isError, true);
    } },
    { id: 'S03', name: 'Sotai prefixes never fall through to delegated JWT verification', run: async () => {
      for (const prefix of ['sotai_pat_', 'sotai_oat_']) {
        const mark = c.fake.mark();
        const token = `${prefix}${valid()}`;
        assert.equal(token.split('.').length, 3, 'prefixed bearer retains JWT shape');
        assert.equal((await c.initialize(token)).status, 401);
        assert.deepEqual(c.fake.since(mark, /openid-configuration|discovery\/v2\.0\/keys/), [], 'Sotai prefix must not start Entra discovery');
      }

      await c.admitted(valid());
    } },
    { id: 'S04', name: 'existing PAT and Sotai OAuth initialize, read and write as before', run: async () => {
      for (const token of [f.patA, f.oauth]) {
        await c.admitted(token);
        assert.equal(field(await c.data(token, 'sotai_read_page', { id: f.openA }), 'id'), f.openA);
        const id = field(await c.data(token, 'sotai_create_page', { space: field(f.spaceA, 'slug'), parentPath: '', title: `Legacy ${randomUUID()}`, markdown: 'legacycreated' }), 'id');
        await c.data(token, 'sotai_update_page', { id, markdown: '# Legacy control\n\nlegacyupdated' });
        assert.match(field(await c.data(token, 'sotai_read_page', { id }), 'markdown'), /legacyupdated/);
        assert.equal((await c.tool(token, 'sotai_read_page', { id: f.hiddenA })).isError, true);
      }
    } },
    { id: 'R06', name: 'admin revocation persists for one app-person key and leaves another person active', run: async () => {
      const a = valid(), b = c.token(f.b.oid);
      await c.admitted(a); await c.admitted(b);
      c.ok(await c.http(`/api/agents/${encodeURIComponent(key(f.a.id))}`, 'DELETE', undefined, f.admin), 'revoke delegated agent');
      assert.equal((await c.initialize(a)).status, 401);
      assert.equal((await c.initialize(valid())).status, 401, 'a fresh token must not recreate a revoked agent');
      assert.equal(field(await c.data(b, 'sotai_read_page', { id: f.openB }), 'id'), f.openB);
      assert.ok(JSON.stringify(await audit(f.a.id)).includes('RevokeAgent'), 'revocation must appear in public audit');
    } },
    { id: 'E08', name: 'empty caller allowlist disables delegation and restoring it admits a token', run: async () => {
      // Use Blair: R06 deliberately revoked Alex.
      const token = c.token(f.b.oid);

      try {
        await fixture('restart without delegated callers', () => c.world.stack.restart({ ...ENV, ENTRA_DELEGATED_CLIENT_IDS: '' }));

        for (const scp of ['Sotai.Read', 'Sotai.Write']) assert.equal((await c.initialize(c.token(f.b.oid, { scp }))).status, 401);
      } finally { await fixture('restore delegated callers', () => c.world.stack.restart(ENV)); }

      await c.admitted(token);
    } },
    { id: 'E09', name: 'unavailable JWKS fails closed and the next request after recovery succeeds', run: async () => {
      await fixture('restart for cold JWKS cache', () => c.world.stack.restart(ENV));
      const token = c.token(f.b.oid), mark = c.fake.mark();
      c.fake.keySetAvailable = false;

      try { assert.equal((await c.initialize(token)).status, 401); }
      finally { c.fake.keySetAvailable = true; }

      const recovered = await c.initialize(token);
      assert.equal(recovered.status, 200, 'the next call after JWKS recovery must succeed');
      assert.ok(c.fake.since(mark, /discovery\/v2\.0\/keys/).some(request => request.status === 503), 'the outage must reach the real verifier');
      assert.ok(c.fake.since(mark, /discovery\/v2\.0\/keys/).some(request => request.status === 200), 'recovery must refetch keys');
    } },
  ];
}
