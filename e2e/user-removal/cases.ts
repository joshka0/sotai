import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { API, type Actor, SCIM, object, ok } from './http.ts';
import { Database } from './database.ts';
import { seed } from './fixtures.ts';
import { Observations } from './observations.ts';
import { presence } from './presence.ts';
import { type Case, save } from './evidence.ts';

export async function removalCases(
  api: API,
  db: Database,
  admin: Actor,
  mode: 'admin' | 'scim',
  observer: Observations,
): Promise<{ cases: Case[]; close: () => void }> {
  const target = await seed(api, db, admin, `target-${mode}`);
  await observer.prepare(target);
  const peer = await presence(api, target);
  peer.show();
  await observer.presenceBefore(target);
  const removed = await api.remove(admin, target.id, mode);
  save(api.folder, `${mode}-removal.json`, { status: removed.status });
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name: `${mode}: ${name}`, run });
  test('U1', 'every personal table is empty', async () => {
    const after = await db.personalState(target);
    save(api.folder, `${mode}-personal-after.json`, after);
    assert.deepEqual(
      Object.fromEntries(Object.entries(after).map(([table, value]) => [table, value.count])),
      Object.fromEntries(Object.keys(target.personalBefore).map((table) => [table, 0])),
    );
  });
  test('U2', 'user id remains as an anonymous disabled tombstone', async () => {
    const user = await db.user(target.id);

    const expected = {
      name: 'Former member',
      email: `removed-${target.id}@invalid`,
      username: null,
      image: null,
      password_hash: null,
      google_sub: null,
      lang: null,
      disabled: true,
      is_admin: false,
    };

    const failures = Object.entries(expected)
      .filter(([key, value]) => user[key] !== value)
      .map(([key]) => key);

    save(api.folder, `${mode}-tombstone.json`, { id: user.id, failures });
    assert.deepEqual(failures, [], 'tombstone fields differ');
  });
  test('U3', 'team history, references, bodies and versions retain their ids', async () => {
    const after = await db.teamState(target, target.page);
    save(api.folder, `${mode}-team-after.json`, after);
    assert.deepEqual(after, target.before);
    assert.deepEqual(
      await db.rows('SELECT * FROM authorization_log WHERE sequence<=$1 ORDER BY sequence', [object(target.kernelPrefix.at(-1)).sequence]),
      target.kernelPrefix,
    );
    assert.equal(removed.status, 204, 'team retention requires a completed removal');
  });
  test('U4', 'API, MCP, presence and rendered screens expose no old identity', () => observer.after(target));
  test('U5', 'old cookie, PAT, OAuth access/refresh and open socket stop working', async () => {
    const cookie = await api.http('/api/spaces', 'GET', undefined, { cookie: target.cookie });
    const pat = await api.http('/api/spaces', 'GET', undefined, { token: target.pat });
    const oauth = await api.mcp(target.oauth.access);

    const refresh = await api.http(
      target.oauth.endpoint,
      'POST',
      new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: target.oauth.clientId,
        refresh_token: target.oauth.refresh,
        resource: `${api.stack.base}/mcp`,
      }),
    );

    const until = Date.now() + 3500;

    while (peer.isOpen() && Date.now() < until) await delay(50);
    const results = { cookie: cookie.status, pat: pat.status, oauth: oauth.status, refresh: refresh.status, socketOpen: peer.isOpen() };
    save(api.folder, `${mode}-old-credentials.json`, results);
    assert.equal(results.cookie, 401);
    assert.equal(results.pat, 401);
    assert.equal(results.oauth, 401);
    assert.ok([400, 401].includes(results.refresh));
    assert.equal(results.socketOpen, false);
  });
  test('U6', 'old password and OIDC cannot reach the former account', async () => {
    const password = await api.login(target.email);
    const sso = await api.sso(target.email);
    const user = object(ok(sso.state, 'post-removal OIDC state')).user;
    const id = user ? object(user).id : null;
    save(api.folder, `${mode}-old-signin.json`, { passwordStatus: password.status, oidcUserId: id });
    assert.ok([400, 401, 403].includes(password.status), 'old password must be refused without relying on throttling');
    assert.notEqual(id, target.id, 'OIDC restored the former account');
  });
  test('A5', 'one removal audit event has actor, target and time without personal data', async () => {
    const rows = await db.rows("SELECT * FROM audit_log WHERE action='user.removed' AND target=$1", [target.id]);
    save(api.folder, `${mode}-removal-audit.json`, rows);
    assert.equal(rows.length, 1);
    assert.ok(rows[0].at);
    assert.equal(rows[0].target, target.id);

    if (mode === 'admin') assert.equal(rows[0].actor_id, admin.id);
    else {
      assert.equal(object(rows[0].meta).actor, 'sync', 'Sync audit actor must be identified');
      assert.equal(object(rows[0].meta).via, 'scim', 'the audit row must name the transport');
    }

    const text = JSON.stringify(rows).toLowerCase();
    assert.ok(!text.includes(target.name.toLowerCase()) && !text.includes(target.email.toLowerCase()));
  });
  test('A3', 'already removed user changes nothing (admin 204, scim 404)', async () => {
    const before = await db.globalState();
    const result = await api.remove(admin, target.id, mode);
    const after = await db.globalState();
    save(api.folder, `${mode}-repeat.json`, { status: result.status, unchanged: JSON.stringify(before) === JSON.stringify(after) });
    assert.equal(result.status, mode === 'admin' ? 204 : 404);
    assert.deepEqual(after, before);
  });

  return { cases, close: peer.close };
}

export function safetyCases(api: API, db: Database, admin: Actor): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });
  test('A1', 'non-admin cannot remove another user', async () => {
    const member = await api.invite(admin, 'ordinary');
    const before = await db.user(admin.id);
    const wire = await api.remove(member, admin.id, 'admin');
    assert.equal(wire.status, 403);
    assert.deepEqual(await db.user(admin.id), before);
  });

  for (const kind of ['missing', 'wrong'] as const)
    test('A1', `SCIM refuses ${kind} bearer`, async () => {
      const before = await db.user(admin.id);
      const result = await api.http(`/scim/v2/Users/${admin.id}`, 'DELETE', undefined, kind === 'missing' ? {} : { token: 'wrong-local-value' });
      assert.equal(result.status, 401);
      assert.deepEqual(await db.user(admin.id), before);
    });
  test('A1', 'an admin PAT cannot authorize removal', async () => {
    const token = await api.pat(admin);
    const before = await db.user(admin.id);
    assert.equal((await api.http(`/api/users/${admin.id}`, 'DELETE', { confirmSelfRemoval: true }, { token })).status, 403);
    assert.deepEqual(await db.user(admin.id), before);
  });

  for (const mode of ['admin', 'scim'] as const)
    test('A3', `${mode}: unknown user is 404 without changes`, async () => {
      const before = await db.globalState();
      assert.equal((await api.remove(admin, randomUUID(), mode)).status, 404);
      assert.deepEqual(await db.globalState(), before);
    });

  for (const mode of ['admin', 'scim'] as const)
    test('A4', `${mode}: commit fault rolls back everything; retry succeeds`, async () => {
      const target = await seed(api, db, admin, `fault-${mode}`);
      const before = await db.globalState();
      await db.fault(target.id, true);

      try {
        let caught = false;

        try {
          await db.client.query('BEGIN');
          await db.client.query("UPDATE users SET name='Former member' WHERE id=$1", [target.id]);
          await db.client.query('COMMIT');
        } catch (error) {
          caught = error instanceof Error && 'code' in error && error.code === 'P0001';
        } finally {
          await db.client.query('ROLLBACK');
        }

        assert.ok(caught, 'deferred database fault control did not fire');
        const wire = await api.remove(admin, target.id, mode);
        const after = await db.globalState();
        save(api.folder, `${mode}-rollback.json`, { status: wire.status, unchanged: JSON.stringify(after) === JSON.stringify(before) });
        assert.equal(wire.status, 500, 'injected commit failure must surface');
        assert.deepEqual(after, before, 'partial removal committed');
      } finally {
        await db.fault(target.id, false);
      }

      assert.equal((await api.remove(admin, target.id, mode)).status, 204, 'retry without the fault must succeed');
      assert.ok(Object.values(await db.personalState(target)).every((row) => row.count === 0));
    });
  test('A6', 'SCIM active PATCH still disables and enables without erasure', async () => {
    const target = await api.oidcActor('patch-control@example.com');
    const before = await db.digest('SELECT * FROM accounts WHERE user_id=$1 ORDER BY id', [target.id]);
    assert.ok(before.count > 0);

    for (const active of [false, true]) {
      const response = await api.http(
        `/scim/v2/Users/${target.id}`,
        'PATCH',
        { Operations: [{ op: 'replace', path: 'active', value: active }] },
        { token: SCIM },
      );

      ok(response, 'SCIM active PATCH');
      const user = await db.user(target.id);
      assert.equal(user.disabled, !active);
      assert.equal(user.name, target.name);
      assert.deepEqual(await db.digest('SELECT * FROM accounts WHERE user_id=$1 ORDER BY id', [target.id]), before);
    }
  });
  test('A2', 'self-removal requires confirmation and permits it with another admin', async () => {
    const other = await api.invite(admin, 'self-admin', true);
    const before = await db.user(other.id);
    assert.equal((await api.http(`/api/users/${other.id}`, 'DELETE', {}, { cookie: other.cookie })).status, 409, 'missing confirmation field');
    assert.deepEqual(await db.user(other.id), before);
    assert.equal((await api.remove(other, other.id, 'admin')).status, 409);
    assert.deepEqual(await db.user(other.id), before);
    assert.equal((await api.remove(other, other.id, 'admin', true)).status, 204);
    assert.equal((await db.user(other.id)).disabled, true);
  });
  test('A2', 'last enabled admin cannot be removed even with confirmation', async () => {
    // An Entra-linked administrator is a valid target for both channels.
    const last = await api.oidcActor('last-admin-control@example.com');
    ok(await api.http(`/api/users/${last.id}`, 'PATCH', { isAdmin: true }, { cookie: admin.cookie }), 'promote last-admin control');

    for (const user of await db.rows('SELECT id FROM users WHERE is_admin AND NOT disabled AND id<>$1', [last.id]))
      ok(await api.http(`/api/users/${user.id}`, 'PATCH', { isAdmin: false }, { cookie: last.cookie }), 'prepare last-admin fixture');
    const enabled = await db.rows('SELECT id FROM users WHERE is_admin AND NOT disabled');
    assert.equal(enabled.length, 1);
    assert.equal(enabled[0].id, last.id);
    const before = await db.user(last.id);

    for (const mode of ['admin', 'scim'] as const) {
      assert.equal((await api.remove(last, last.id, mode, true)).status, 409, `${mode}: last enabled administrator`);
      assert.deepEqual(await db.user(last.id), before);
    }
  });

  return cases;
}
