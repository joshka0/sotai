// Audit and failures (A35-A38): the space audit, rollback, races and the demo refusal.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { startServer } from './stack.ts';
import { World, type Person } from './world.ts';
import {
  ALL_ROLES,
  ROLE_NUMBER,
  body,
  directGrantFacts,
  directUserGrants,
  hasResults,
  kit,
  labelOf,
  newPage,
  nodeAt,
  person,
  roleOf,
  world,
} from './fixture.ts';

const granted = (wire: { status: number; body: any; text: string }, count = 1) => {
  expect(wire.status, wire.text.slice(0, 300)).toBe(200);
  expect(wire.body.results).toHaveLength(count);

  for (const r of wire.body.results) expect(r.status, wire.text).toBe('granted');
};

const FLAGS: Record<string, string[]> = {
  viewer: ['read'],
  commenter: ['read', 'comment'],
  editor: ['read', 'comment', 'create', 'edit'],
  manager: ['read', 'comment', 'create', 'edit', 'manage', 'share'],
};

describe('A35 every accepted token command is audited once', () => {
  it('A35_token_grants_and_revokes_appear_once_in_the_space_audit_labelled_with_owner_and_token', async () => {
    const k = await kit();
    const { w } = k;
    const ownerName = `Auditowner${w.unique('')}`;
    const owner = await w.person(ownerName);
    await w.grant(k.space, 'user', owner.id, 'manager');
    const token = await w.pat(owner, ['read', 'write'], `audit-token-${w.unique('')}`);
    const page = await newPage(k, 'Audited');
    const alex = await w.person('Alex');
    const lookalike = await w.page(w.admin, k.otherSpace, '', 'Elsewhere');
    const before = await w.logSequence();
    granted(await w.share(w.bearer(token.token), body({ id: page.id }, [person(alex.email)], 'viewer')));
    const unknown = await w.share(w.bearer(token.token), body({ id: page.id }, [person(`ghost.${w.unique('')}@example.com`)], 'viewer'));
    expect(unknown.body.results[0].error).toBe('no such user');
    expect(
      (await w.share(w.bearer(token.token), body({ id: lookalike.id }, [person(alex.email)], 'viewer'))).status,
      'refused: no event',
    ).toBeGreaterThanOrEqual(403);
    expect((await w.shareMcp(token.token, body({ id: page.id }, [person(alex.email)], 'none'))).isError).toBe(false);
    expect((await w.http(`/api/nodes/${page.id}/grants/user/${alex.id}`, 'PUT', { role: 'commenter' }, w.bearer(token.token))).status).toBe(200);
    expect((await w.http(`/api/nodes/${page.id}/grants/user/${alex.id}`, 'DELETE', undefined, w.bearer(token.token))).status).toBe(200);
    const accepted = await w.events(before);
    expect(accepted, 'four accepted token commands').toHaveLength(4);
    const audit = (await w.auditOf(k.space)).body.entries as any[];
    const mine = audit.filter((e) => e.actor?.$ === 'Token' && e.actor.id === token.id);
    expect(mine, 'exactly one entry per accepted command').toHaveLength(4);
    expect(mine.map((e) => e.command.$).sort()).toEqual(['Grant', 'Grant', 'Revoke', 'Revoke']);

    for (const entry of mine) {
      expect(entry.command.resource).toBe(page.id);
      const label = labelOf(entry, token.name);
      expect([`${ownerName} via token ${token.name}`, `${owner.email} via token ${token.name}`], JSON.stringify(entry)).toContain(label);
    }

    expect(JSON.stringify((await w.auditOf(k.otherSpace)).body), 'unrelated space').not.toContain(token.id);

    for (const role of ['viewer', 'editor'] as const) {
      const reader = await w.member(k.space, role, `reader${role}`);
      expect(JSON.stringify((await w.auditOf(k.space, reader)).body), `${role} reads no token entries`).not.toContain(token.id);
    }

    const outsider = await w.person('Outsider');
    expect(JSON.stringify((await w.auditOf(k.space, outsider)).body), 'an outsider reads none').not.toContain(token.id);

    // Person entries (INTENT rule 140, spec-frozen-10): every Grant and Revoke by a person on a page enters the
    // space audit once, for an instance administrator (rule 28; a command two rules cover gets one entry) and for
    // a non-administrator alike. They stay Person entries: no Token actor, no token label.
    const personEntries = (entries: any[], who: Person) =>
      entries.filter((e) => e.actor?.$ === 'Person' && e.actor.id === who.id && e.command.resource === page.id);

    const adminBefore = personEntries(audit, w.admin).length;
    expect(personEntries(audit, k.mgr), 'fixture: the manager made no command on the page yet').toEqual([]);
    granted(await w.share(w.as(w.admin), body({ id: page.id }, [person(alex.email)], 'viewer')));
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(alex.email)], 'commenter')));
    const after = (await w.auditOf(k.space)).body.entries as any[];
    expect(personEntries(after, w.admin).length - adminBefore, 'one Person entry for the administrator').toBe(1);
    const managers = personEntries(after, k.mgr);
    expect(managers, 'exactly one Person entry for a non-administrator').toHaveLength(1);
    expect(managers[0].command).toMatchObject({ $: 'Grant', resource: page.id, grantee: { $: 'User', id: alex.id }, role: ROLE_NUMBER.commenter });
    expect(labelOf(managers[0], token.name), 'a Person entry carries no token label').toBeUndefined();
    expect(
      after.filter((e) => e.actor?.$ === 'Token' && e.actor.id === token.id),
      'the token entries are unchanged',
    ).toHaveLength(4);
    expect(JSON.stringify((await w.auditOf(k.otherSpace)).body), 'unrelated space').not.toContain(k.mgr.id);
    // Readers are unchanged (rule 140): not a viewer or editor of the space, not an outsider, and not a manager of
    // the page who is not a manager of the space.
    const pageManager = await w.person('Pagemanager');
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(pageManager.email)], 'manager')));
    const readers = [await w.member(k.space, 'viewer', 'personviewer'), await w.member(k.space, 'editor', 'personeditor'), outsider, pageManager];

    for (const reader of readers) expect(JSON.stringify((await w.auditOf(k.space, reader)).body), `${reader.id} reads no Person entry`).not.toContain(k.mgr.id);
  });
});

describe('A36 a commit failure leaves nothing and reports no success', () => {
  it('A36_a_failed_commit_rolls_back_the_whole_batch_and_returns_a_request_failure_on_rest_and_mcp', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Rollback');
    const alex = await w.person('Alex');
    const bea = await w.person('Bea');
    const token = await w.pat(k.mgr);
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(alex.email)], 'viewer')));
    await w.share(w.as(k.mgr), body({ id: page.id }, [person(alex.email)], 'none'));
    const people = [person(alex.email), person(bea.email)];
    await w.pool.query(
      "CREATE OR REPLACE FUNCTION sn_inject_commit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'share-node gate: injected commit failure'; END $$",
    );
    await w.pool.query(
      'CREATE CONSTRAINT TRIGGER sn_inject_commit_failure AFTER INSERT ON authorization_log DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sn_inject_commit_failure()',
    );
    let rest: any;
    let mcp: any;
    let sequence = 0;

    try {
      sequence = await w.logSequence();
      rest = await w.share(w.as(k.mgr), body({ id: page.id }, people, 'editor'));
      mcp = await w.shareMcp(token.token, body({ id: page.id }, people, 'editor'));
    } finally {
      await w.pool.query('DROP TRIGGER IF EXISTS sn_inject_commit_failure ON authorization_log');
      await w.pool.query('DROP FUNCTION IF EXISTS sn_inject_commit_failure()');
    }

    expect(rest.status, rest.text).toBeGreaterThanOrEqual(500);
    expect(rest.text).not.toContain('granted');
    expect(mcp.isError, mcp.text).toBe(true);
    expect(mcp.text).not.toContain('granted');
    expect(await w.events(sequence), 'nothing was committed').toEqual([]);
    expect(await directUserGrants(w, page.id)).toEqual({});
    expect(await roleOf(w, alex, page.id)).toBe('status 404');
    expect(await roleOf(w, bea, page.id)).toBe('status 404');
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, people, 'editor')), 2);
  });
});

describe('A37 resolution happens inside the authorization transaction', () => {
  it('A37_a_recipient_removal_or_target_deletion_that_wins_admission_is_respected', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'Race');
    const doomed = await w.person('Doomed');
    const survivor = await w.person('Survivor');
    granted(await w.share(w.as(k.mgr), body({ id: page.id }, [person(survivor.email)], 'viewer')));
    await w.share(w.as(k.mgr), body({ id: page.id }, [person(survivor.email)], 'none'));
    // The removal is queued first; the share arrives while it waits and runs after it.
    let queue = await w.holdQueue();

    try {
      const sequence = await w.logSequence();
      const removal = w.http(`/api/users/${doomed.id}`, 'DELETE', {}, w.as(w.admin));
      removal.catch(() => undefined);
      expect(await queue.waitFor(1, 8000), 'the removal waits in the authorization queue').toBe(true);
      const share = w.share(w.as(k.mgr), body({ id: page.id }, [person(doomed.email), person(survivor.email)], 'viewer'));
      share.catch(() => undefined);
      await new Promise((r) => setTimeout(r, 1500));
      await queue.release();
      expect((await removal).status).toBe(204);
      const wire = await share;
      expect(wire.status, wire.text).toBe(200);
      expect(wire.body.results).toEqual([
        { person: { email: doomed.email }, status: 'error', error: 'no such user' },
        { person: { email: survivor.email }, status: 'granted' },
      ]);
      const events = await w.events(sequence);
      expect(events.map((e) => e.command.granteeId)).toEqual([{ $: 'User', id: survivor.id }]);
    } finally {
      await queue.release();
    }

    // The target deletion wins: nothing lands on it, by id or by path, and a replacement at the same path starts empty.
    const gone = await newPage(k, 'Gone');
    const grantee = await w.person('Grantee');
    granted(await w.share(w.as(k.mgr), body({ space: k.space, path: gone.path }, [person(grantee.email)], 'viewer')));
    await w.share(w.as(k.mgr), body({ id: gone.id }, [person(grantee.email)], 'none'));
    queue = await w.holdQueue();

    try {
      const sequence = await w.logSequence();
      const deletion = w.http(`/api/nodes/${gone.id}`, 'DELETE', undefined, w.as(w.admin));
      deletion.catch(() => undefined);
      expect(await queue.waitFor(1, 8000), 'the deletion waits in the authorization queue').toBe(true);
      const byId = w.share(w.as(k.mgr), body({ id: gone.id }, [person(grantee.email)], 'viewer'));
      byId.catch(() => undefined);
      const byPath = w.share(w.as(k.mgr), body({ space: k.space, path: gone.path }, [person(grantee.email)], 'viewer'));
      byPath.catch(() => undefined);
      await new Promise((r) => setTimeout(r, 1500));
      await queue.release();
      expect((await deletion).status).toBe(200);

      for (const wire of [await byId, await byPath]) {
        expect(wire.status, wire.text).toBe(404);
        expect(hasResults(wire)).toBe(false);
      }

      expect(await w.events(sequence)).toEqual([]);
    } finally {
      await queue.release();
    }

    const replacement = await w.page(w.admin, k.space, '', gone.path.replace(/\.md$/, ''));
    expect(await directUserGrants(w, replacement.id), 'no stale grant on the replacement').toEqual({});
  });
});

describe('A38 the demo access-change refusal still holds', () => {
  it('A38_a_demo_account_cannot_share_through_rest_or_mcp_and_a_normal_account_on_the_same_server_can', async () => {
    const k = await kit();
    const { w } = k;
    const demo = await w.member(k.space, 'manager', 'demomanager');
    const demoToken = await w.pat(demo);
    const regular = await w.member(k.space, 'manager', 'regularmanager');
    const regularToken = await w.pat(regular);
    const page = await newPage(k, 'Demo');
    const grantee = await w.person('Grantee');

    const server = await startServer(
      {
        SOTAI_DEMO_MODE: 'true',
        SOTAI_DEMO_ACCOUNTS: JSON.stringify([
          { email: demo.email, password: 'Share-node-local-password-482!', name: 'Demo', role: 'manager', description: 'gate' },
        ]),
      },
      path.join(import.meta.dirname, 'artifacts/demo-server.log'),
      world().server.databaseUrl,
    );

    const v = new World(server);
    v.admin = w.admin;

    try {
      granted(await v.share(v.as(regular), body({ id: page.id }, [person(grantee.email)], 'viewer')));
      expect(
        (await v.shareMcp(regularToken.token, body({ id: page.id }, [person(grantee.email)], 'none'))).isError,
        'control: a normal account can use MCP',
      ).toBe(false);
      const sequence = await w.logSequence();
      const rest = await v.share(v.as(demo), body({ id: page.id }, [person(grantee.email)], 'editor'));
      expect(rest.status, rest.text).toBe(403);
      expect(rest.text).toMatch(/demo/i);
      expect(hasResults(rest)).toBe(false);
      const viaMcp = await v.shareMcp(demoToken.token, body({ id: page.id }, [person(grantee.email)], 'editor'));
      expect(viaMcp.isError, viaMcp.text).toBe(true);
      expect(viaMcp.text).toMatch(/demo/i);
      expect(await w.events(sequence), 'no grant event lands').toEqual([]);
    } finally {
      await v.close();
      await server.stop();
    }
  }, 600_000);
});
