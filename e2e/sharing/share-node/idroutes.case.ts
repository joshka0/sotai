// The existing id routes under the amended kernel, and the review regressions (A45-A52).
// PUT and DELETE /api/nodes/:id/grants/:type/:who are the Grant and Revoke commands the amendment changes.
import { describe, expect, it } from 'vitest';
import { body, directGrantFacts, kit, labelOf, newPage, person, roleOf } from './fixture.ts';

const put = (w: any, who: any, node: string, kind: string, id: string, role: string) => w.http(`/api/nodes/${node}/grants/${kind}/${id}`, 'PUT', { role }, who);

const del = (w: any, who: any, node: string, kind: string, id: string) => w.http(`/api/nodes/${node}/grants/${kind}/${id}`, 'DELETE', undefined, who);

const tokenEntries = (entries: any[], tokenId: string) => entries.filter((e) => e.actor?.$ === 'Token' && e.actor.id === tokenId);

describe('A45 an authorised token can grant Group 0', () => {
  it('A45_token_grant_to_everyone_changes_access_as_a_group_grant_and_is_audited_once', async () => {
    const k = await kit(); const { w } = k;
    const owner = await w.member(k.space, 'manager', 'everyoneowner'); const token = await w.pat(owner);
    const page = await newPage(k, 'Everyone'); await w.restrict(page.id);
    const observer = await w.person('Observer');
    expect(await roleOf(w, observer, page.id), 'fixture: closed before').toBe('status 404');
    const before = await w.logSequence();
    const wire = await put(w, w.bearer(token.token), page.id, 'group', 'everyone', 'viewer');
    expect(wire.status, wire.text).toBe(200);
    expect(await roleOf(w, observer, page.id), 'everyone now reads the page').toBe('viewer');
    expect((await w.http(`/api/nodes/${page.id}`, 'GET')).status, 'Group 0 is not Anonymous').toBe(404);
    const events = await w.events(before);
    expect(events).toHaveLength(1);
    expect(events[0].actor).toMatchObject({ $: 'Token', external: token.id });
    expect(events[0].command.granteeId).toEqual({ $: 'Group', id: 'everyone' });
    const entries = tokenEntries((await w.auditOf(k.space)).body.entries, token.id);
    expect(entries).toHaveLength(1);
    expect(entries[0].command.grantee).toMatchObject({ $: 'Group', id: 'everyone' });
  });
});

describe('A46 a token cannot grant to Anonymous', () => {
  it('A46_token_grant_to_anonymous_is_invalid_and_leaves_no_event_or_audit_entry', async () => {
    const k = await kit(); const { w } = k;
    const owner = await w.member(k.space, 'manager', 'anonowner'); const token = await w.pat(owner);
    const page = await newPage(k, 'Anon'); const alex = await w.person('Alex');
    expect((await put(w, w.bearer(token.token), page.id, 'user', alex.id, 'viewer')).status, 'control: the token holds Share and an authorised owner').toBe(200);
    const before = await w.logSequence();
    const grant = await put(w, w.bearer(token.token), page.id, 'anonymous', '-', 'viewer');
    expect(grant.status, grant.text).toBe(400); expect(grant.body?.reason).toBe('invalid');
    const revoke = await del(w, w.bearer(token.token), page.id, 'anonymous', '-');
    expect(revoke.status, revoke.text).toBe(400); expect(revoke.body?.reason).toBe('invalid');
    expect(await w.events(before)).toEqual([]);
    expect(tokenEntries((await w.auditOf(k.space)).body.entries, token.id), 'only the control is audited').toHaveLength(1);
  });
});

describe('A47 a token cannot grant to an Agent', () => {
  it('A47_grants_to_self_owned_unknown_and_foreign_agents_are_refused_with_the_owner_decision_and_masking', async () => {
    const k = await kit(); const { w } = k;
    const owner = await w.member(k.space, 'manager', 'agentowner'); const stranger = await w.person('Stranger');
    const token = await w.pat(owner); const sibling = await w.pat(owner); const foreign = await w.pat(stranger);
    const page = await newPage(k, 'Agents'); const alex = await w.person('Alex');
    expect((await put(w, w.bearer(token.token), page.id, 'user', alex.id, 'viewer')).status, 'control').toBe(200);
    expect((await put(w, w.as(owner), page.id, 'agent', sibling.id, 'viewer')).status, 'the owner can grant its own agent, so the token refusal is the new rule').toBe(200);
    expect((await del(w, w.as(owner), page.id, 'agent', sibling.id)).status).toBe(200);
    const before = await w.logSequence(); const factsBefore = await directGrantFacts(w, page.id);
    const own = await w.http(`/api/nodes/${page.id}`, 'GET', undefined, w.bearer(token.token));
    const probes: Array<[string, string, number]> = [['itself', token.id, 400], ['another owned agent', sibling.id, 400], ['an unknown agent', '00000000-0000-4000-8000-00000000dead', 404], ['a foreign agent', foreign.id, 404]];

    for (const [label, id, status] of probes) {
      const wire = await put(w, w.bearer(token.token), page.id, 'agent', id, 'editor');
      expect(wire.status, `${label}: ${wire.text}`).toBe(status);
    }

    expect(await w.events(before), 'no accepted event').toEqual([]);
    expect(await directGrantFacts(w, page.id)).toEqual(factsBefore);
    const after = await w.http(`/api/nodes/${page.id}`, 'GET', undefined, w.bearer(token.token));
    expect(after.body.role, 'no allowance increase').toBe(own.body.role);
    expect(after.body.can).toEqual(own.body.can);
  });
});

describe('A48 a token can clean up a foreign-agent grant but not probe for one', () => {
  it('A48_revoke_of_an_existing_foreign_agent_grant_is_accepted_and_audited_and_an_absent_one_is_not_found', async () => {
    const k = await kit(); const { w } = k;
    const owner = await w.member(k.space, 'manager', 'cleanowner'); const stranger = await w.person('Stranger');
    const token = await w.pat(owner); const foreign = await w.pat(stranger);
    const page = await newPage(k, 'Foreign');
    await w.grant(page.id, 'agent', foreign.id, 'viewer'); // an instance administrator may name a foreign agent
    expect((await directGrantFacts(w, page.id)).some((f) => f.startsWith('GrantAgent:'))).toBe(true);
    const before = await w.logSequence();
    const revoke = await del(w, w.bearer(token.token), page.id, 'agent', foreign.id);
    expect(revoke.status, revoke.text).toBe(200);
    expect((await directGrantFacts(w, page.id)).some((f) => f.startsWith('GrantAgent:'))).toBe(false);
    const events = await w.events(before);
    expect(events).toHaveLength(1);
    expect(events[0].actor).toMatchObject({ $: 'Token', external: token.id });
    expect(events[0].command).toMatchObject({ $: 'Revoke', granteeId: { $: 'Agent', id: foreign.id } });
    const entries = tokenEntries((await w.auditOf(k.space)).body.entries, token.id);
    expect(entries).toHaveLength(1);
    const again = await del(w, w.bearer(token.token), page.id, 'agent', foreign.id);
    expect(again.status, again.text).toBe(404);
    expect(await w.events(before)).toHaveLength(1);
    expect(tokenEntries((await w.auditOf(k.space)).body.entries, token.id)).toHaveLength(1);
  });
});

describe('A49 cookie editors do not gain named-grant rights', () => {
  it('A49_regression_guard_cookie_editor_grant_and_revoke_still_fail_and_a_manager_keeps_the_existing_decisions', async () => {
    const k = await kit(); const { w } = k;
    const editor = await w.member(k.space, 'editor'); const page = await newPage(k, 'EditorRoute');
    const alex = await w.person('Alex'); const own = await w.pat(k.mgr);
    expect((await w.access(editor, page.id)).can?.share, 'the editor holds Share').toBe(true);
    const before = await w.logSequence();
    expect((await put(w, w.as(editor), page.id, 'user', alex.id, 'viewer')).status).toBe(403);
    expect((await del(w, w.as(editor), page.id, 'user', alex.id)).status).toBe(403);
    expect(await w.events(before)).toEqual([]);
    expect((await put(w, w.as(k.mgr), page.id, 'user', alex.id, 'viewer')).status, 'manager: user').toBe(200);
    expect((await put(w, w.as(k.mgr), page.id, 'group', 'everyone', 'viewer')).status, 'manager: group').toBe(200);
    expect((await put(w, w.as(k.mgr), page.id, 'agent', own.id, 'editor')).status, 'manager: its own agent').toBe(200);
    expect((await put(w, w.as(k.mgr), page.id, 'anonymous', '-', 'viewer')).status, 'manager: anonymous stays invalid').toBe(400);
    expect((await del(w, w.as(k.mgr), page.id, 'user', alex.id)).status).toBe(200);
  });
});

describe('A50 each entry is decided against the state after the previous one', () => {
  for (const transport of ['rest', 'mcp'] as const) {
    for (const role of ['viewer', 'none'] as const) {
      it(`A50_${transport}_entry_that_removes_the_callers_authority_stops_later_entries_${role}`, async () => {
        const k = await kit(); const { w } = k;
        const owner = await w.person(`Sequential${transport}${role}`);
        const page = await newPage(k, `Seq${transport}${role}`);
        await w.grant(page.id, 'user', owner.id, 'manager');
        const token = await w.pat(owner);
        const run = (people: unknown[], r: string, node = page.id): Promise<any> => transport === 'rest' ? w.share(w.as(owner), body({ id: node }, people, r)) : w.shareMcp(token.token, body({ id: node }, people, r));
        const result = (x: any) => transport === 'rest' ? x.body : x.structured;
        const carl = await w.person('Carl'); const alex = await w.person('Alex');
        const control = await run([person(carl.email)], 'viewer');
        expect(result(control)?.results, 'control: the caller can share before the demotion').toEqual([{ person: { email: carl.email }, status: 'granted' }]);
        await run([person(carl.email)], 'none');
        const ghost = person(`ghost.${w.unique('')}@example.com`);
        const before = await w.logSequence();
        const wire = await run([person(owner.email), ghost, person(alex.email)], role);
        expect(transport === 'rest' ? wire.status : wire.isError, transport === 'rest' ? wire.text : wire.text).toBe(transport === 'rest' ? 200 : false);
        expect(result(wire).results).toEqual([
          { person: { email: owner.email }, status: role === 'none' ? 'revoked' : 'granted' },
          { person: ghost, status: 'error', error: 'forbidden' },
          { person: { email: alex.email }, status: 'error', error: 'forbidden' },
        ]);
        const events = await w.events(before);
        expect(events, 'entry 1 is applied, entries 2 and 3 add no event').toHaveLength(1);
        expect(events[0].command.granteeId).toEqual({ $: 'User', id: owner.id });
        expect(events[0].actor.$).toBe(transport === 'rest' ? 'Person' : 'Token');
        expect(await roleOf(w, alex, page.id)).toBe('status 404');

        if (transport === 'mcp') expect(tokenEntries((await w.auditOf(k.space)).body.entries, token.id).filter((e) => e.command.resource === page.id).length, 'entry 1 is audited').toBeGreaterThanOrEqual(1);
      });
    }
  }
});

describe('A51 the audit label survives every route and token revocation', () => {
  it('A51_id_route_and_share_node_token_commands_keep_the_owner_via_token_label_with_no_secret', async () => {
    const k = await kit(); const { w } = k;
    const ownerName = `Labelowner${w.unique('')}`;
    const owner = await w.person(ownerName); await w.grant(k.space, 'user', owner.id, 'manager');
    const token = await w.pat(owner, ['read', 'write'], `label-token-${w.unique('')}`);
    const page = await newPage(k, 'Labelled'); const alex = await w.person('Alex'); const bea = await w.person('Bea');
    expect((await w.shareMcp(token.token, body({ id: page.id }, [person(alex.email)], 'viewer'))).isError).toBe(false);
    expect((await put(w, w.bearer(token.token), page.id, 'user', bea.id, 'editor')).status).toBe(200);
    expect((await del(w, w.bearer(token.token), page.id, 'user', bea.id)).status).toBe(200);
    expect((await w.share(w.bearer(token.token), body({ id: page.id }, [person(alex.email)], 'none'))).status).toBe(200);
    const labels = async () => tokenEntries((await w.auditOf(k.space)).body.entries, token.id).map((e) => labelOf(e, token.name));
    const expected = [`${ownerName} via token ${token.name}`, `${owner.email} via token ${token.name}`];
    const first = await labels();
    expect(first, 'four accepted commands, four labelled entries').toHaveLength(4);

    for (const label of first) expect(expected).toContain(label);
    await w.revokeToken(owner, token);
    expect(await labels(), 'ordinary token revocation keeps the labels').toEqual(first);

    for (const table of ['authorization_ids', 'authorization_log', 'authorization_retries', 'authorization_nodes', 'audit_log']) {
      const hit = await w.pool.query(`SELECT count(*)::int AS n FROM ${table} t WHERE t::text LIKE '%' || $1 || '%'`, [token.token.slice(-24)]);
      expect(hit.rows[0].n, `${table} holds no bearer secret`).toBe(0);
    }

    expect(JSON.stringify((await w.auditOf(k.space)).body)).not.toContain(token.token.slice(-24));
    expect((await w.http(`/api/users/${owner.id}`, 'DELETE', {}, w.as(w.admin))).status).toBe(204);
    const erased = JSON.stringify((await w.auditOf(k.space)).body);
    expect(erased, 'user removal erases the owner name').not.toContain(ownerName);
    expect(erased).not.toContain(owner.email);
    const removedLabels = await labels();

    for (const label of removedLabels) expect(label).toBe(`Former member via token ${token.name}`);
    expect(removedLabels).toHaveLength(4);
  });
});

describe('A52 the formal amendment carries D1 and D2', () => {
  it.todo('A52_not_testable_through_the_server: the model and differential checks need the reviewed amended Bend model (see the report)');
});
