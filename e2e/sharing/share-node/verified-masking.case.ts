// Verified-email resolution, part 1 (A53, A63-A67, A70-A72): the masked result, the request path, and what does not change.
// Every case runs on the Entra server of global-setup.ts against the fake Microsoft (fakeMicrosoft.ts). No real Microsoft host is called.
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'vitest';
import {
  D1, D2, D3, MASKED, T1, T2, T3, baseline, ekit, entryOf, epage, expectProof, grantEvents, msPerson, proofsOf, quiet, rawAccount,
  expect, requireProofTable, resolves, shareEmails, shiftProofs, signInMicrosoft, type EKit,
} from './entraWorld.ts';
import { medianMs } from './entraWorld.ts';
import { labelOf } from './fixture.ts';

beforeEach(async () => { await baseline((await ekit()).ms); });

/** A Microsoft account whose stored email is in another allowed tenant's verified domain: known, but unverified. */
const spoofed = (k: EKit) => msPerson(k, T1, D2);

const unknownEmail = (k: EKit, domain = D2) => `nobody.${k.w.unique('')}@${domain}`;

/** Strings a masked answer must never carry about the account behind an unverified email. */
const leaks = (userId: string) => [userId, T1, T2, T3, 'entra', 'microsoft', 'tenant', 'verified', 'domain', 'pending', 'suggest'];

describe('A53 an unverified stored email is indistinguishable from a missing account', () => {
  it('A53_rest_and_mcp_mask_unknown_and_unverified_emails_identically_for_grant_and_none_even_with_graph_down', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const page = await epage(k, 'Masked');
    const u = await spoofed(k);
    const unknown = unknownEmail(k);
    const before = await w.logSequence();

    for (const graph of ['ok', 'down', 'slow'] as const) {
      await ms.tenant(T1, { mode: graph, delayMs: 4000 }); await ms.tenant(T2, { mode: graph, delayMs: 4000 });
      const mark = await ms.mark();

      for (const role of ['viewer', 'none'] as const) {
        const rest = await shareEmails(k, w.as(k.mgr), page.id, [unknown, u.email], role);
        expect(rest.status, rest.text).toBe(200);
        expect(rest.body.results, `REST ${role}, Graph ${graph}`).toEqual([MASKED(unknown), MASKED(u.email)]);

        for (const s of leaks(u.person.id)) expect(rest.text.toLowerCase(), `REST must not carry ${s}`).not.toContain(s.toLowerCase());
        const mcp = await w.shareMcp(k.mgrToken.token, { node: { id: page.id }, people: [{ email: unknown }, { email: u.email }], role });
        expect(mcp.isError, mcp.text).toBe(false);
        expect(mcp.structured?.results, `MCP ${role}, Graph ${graph}`).toEqual([MASKED(unknown), MASKED(u.email)]);

        for (const s of leaks(u.person.id)) expect(mcp.text.toLowerCase(), `MCP must not carry ${s}`).not.toContain(s.toLowerCase());
      }

      expect(await ms.graphSince(mark), `Graph ${graph}: a share request makes no token or Graph call`).toEqual([]);
    }

    expect(await w.events(before), 'no Grant or Revoke for a masked entry').toEqual([]);
    // Timing class: with Graph answering after 4 s, a Graph call on either path would add seconds. Generous bound.
    await ms.tenant(T1, { mode: 'slow', delayMs: 4000 }); await ms.tenant(T2, { mode: 'slow', delayMs: 4000 });
    const tUnknown = await medianMs(9, () => shareEmails(k, w.as(k.mgr), page.id, [unknownEmail(k)], 'viewer'));
    const tUnverified = await medianMs(9, () => shareEmails(k, w.as(k.mgr), page.id, [u.email], 'viewer'));
    expect(tUnknown, 'unknown email: database-only time').toBeLessThan(2000);
    expect(tUnverified, 'unverified email: database-only time').toBeLessThan(2000);
    expect(Math.abs(tUnknown - tUnverified), `same timing class (unknown ${tUnknown} ms, unverified ${tUnverified} ms)`).toBeLessThan(1000);
  });
});

describe('A63 recipient validation still applies to an email with a valid proof', () => {
  it('A63_system_removed_and_unadmitted_stay_masked_and_a_verified_disabled_person_follows_kernel_validation', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const page = await epage(k, 'Recipients');
    // Positive control: an ordinary verified recipient.
    const ok = await msPerson(k, T1, D1);
    await expectProof(w, ok.person.id, 'entra_graph', 'ordinary recipient');
    expect(await resolves(k, ok.email, page.id), 'ordinary verified recipient resolves').toBe(true);
    // System and never-admitted rows in a verified domain.
    const sysEmail = `system.${w.unique('')}@${D1}`;
    await w.pool.query("INSERT INTO users (id, email, name, is_admin, username, is_system) VALUES (gen_random_uuid(), $1, 'System', false, $2, true)", [sysEmail, w.unique('sys').toLowerCase()]);
    const rawEmail = `raw.${w.unique('')}@${D1}`; await rawAccount(w, rawEmail);
    // A removed verified person.
    const gone = await msPerson(k, T1, D1);
    await expectProof(w, gone.person.id, 'entra_graph', 'person before removal');
    expect((await w.http(`/api/users/${gone.person.id}`, 'DELETE', {}, w.as(w.admin))).status, 'remove user').toBeLessThan(300);
    const before = await w.logSequence();
    const wire = await shareEmails(k, w.as(k.mgr), page.id, [sysEmail, rawEmail, gone.email], 'viewer');
    expect(wire.body.results).toEqual([MASKED(sysEmail), MASKED(rawEmail), MASKED(gone.email)]);
    expect(await w.events(before)).toEqual([]);
    // A verified, admitted, then disabled person: the email share gives what the kernel gives for the username share.
    const off = await msPerson(k, T1, D1);
    await expectProof(w, off.person.id, 'entra_graph', 'person before disabling');
    const username = w.unique('off').toLowerCase();
    w.ok(await w.http(`/api/users/${off.person.id}`, 'PATCH', { username }, w.as(w.admin)), 'username');
    w.ok(await w.http(`/api/users/${off.person.id}`, 'PATCH', { disabled: true }, w.as(w.admin)), 'disable');
    const byEmail = entryOf(await shareEmails(k, w.as(k.mgr), (await epage(k, 'Off')).id, [off.email], 'viewer'));
    const byName = entryOf(await w.share(w.as(k.mgr), { node: { id: (await epage(k, 'Off2')).id }, people: [{ username }], role: 'viewer' }));
    expect(byEmail.status, 'email share of a disabled verified person follows the kernel').toBe(byName.status);
    expect(byEmail.error).toBe(byName.error);
    expect((await w.http('/api/auth/state', 'GET', undefined, { cookie: off.person.cookie })).body?.user?.id, 'still cannot use a session').not.toBe(off.person.id);
  });
});

describe('A64 username and id grants are unchanged', () => {
  it('A64_usernames_and_id_routes_still_grant_a_person_whose_email_is_unverified', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const page = await epage(k, 'Ids');
    const u = await spoofed(k);
    const username = w.unique('unv').toLowerCase();
    w.ok(await w.http(`/api/users/${u.person.id}`, 'PATCH', { username }, w.as(w.admin)), 'username');
    expect(await resolves(k, u.email), 'the unverified email is masked').toBe(false);
    const byName = await w.share(w.as(k.mgr), { node: { id: page.id }, people: [{ username }], role: 'commenter' });
    expect(byName.body.results).toEqual([{ person: { username }, status: 'granted' }]);
    expect((await w.access(u.person, page.id)).role).toBe('commenter');
    expect((await w.http(`/api/nodes/${page.id}/grants/user/${u.person.id}`, 'PUT', { role: 'editor' }, w.as(k.mgr))).status, 'id grant').toBe(200);
    expect((await w.access(u.person, page.id)).role).toBe('editor');
    expect((await w.http(`/api/nodes/${page.id}/grants/user/${u.person.id}`, 'DELETE', undefined, w.as(k.mgr))).status, 'id revoke').toBe(200);
    // Email trust is not actor authority: the unverified person can still share what they manage.
    const own = await epage(k, 'Own'); await w.grant(own.id, 'user', u.person.id, 'manager');
    const other = await w.person('Plain');
    const shared = await w.share(w.as(u.person), { node: { id: own.id }, people: [{ username: other.username }], role: 'viewer' });
    expect(shared.body?.results, shared.text).toEqual([{ person: { username: other.username }, status: 'granted' }]);
  });
});

describe('A65 a Graph outage selects no distinct sharing response or slow path', () => {
  it('A65_down_403_timeout_and_malformed_graph_leave_unknown_unverified_and_stale_masked_and_fresh_proof_resolving', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const fresh = await msPerson(k, T1, D1);
    await expectProof(w, fresh.person.id, 'entra_graph', 'fresh control');
    const stale = await msPerson(k, T1, D1);
    await expectProof(w, stale.person.id, 'entra_graph', 'stale control');
    expect(await shiftProofs(w, stale.person.id, '-25 hours', 'entra_graph')).toBeGreaterThan(0);
    const u = await spoofed(k);
    const other = await w.person('Batch other');

    for (const mode of ['down', 'forbidden', 'slow', 'malformed'] as const) {
      for (const t of [T1, T2, T3]) await ms.tenant(t, { mode, delayMs: 6000 });
      const page = await epage(k, `Outage ${mode}`);
      const unknown = unknownEmail(k, D1);
      const mark = await ms.mark(); const started = Date.now();
      const wire = await w.share(w.as(k.mgr), { node: { id: page.id }, people: [{ email: unknown }, { email: u.email }, { email: stale.email }, { email: fresh.email }, { username: other.username }], role: 'viewer' });
      const took = Date.now() - started;
      expect(wire.status, `${mode}: ${wire.text}`).toBe(200);
      expect(wire.body.results, `Graph ${mode}`).toEqual([
        MASKED(unknown), MASKED(u.email), MASKED(stale.email),
        { person: { email: fresh.email }, status: 'granted' }, { person: { username: other.username }, status: 'granted' },
      ]);
      expect(took, `Graph ${mode}: no wait on Graph`).toBeLessThan(3000);
      expect(await ms.graphSince(mark), `Graph ${mode}: no call`).toEqual([]);
    }
  });
});

describe('A66 authority is checked before the person and proof lookup', () => {
  it('A66_entries_after_lost_authority_are_forbidden_and_no_share_starts_or_joins_a_graph_refresh', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const page = await epage(k, 'Lost');
    const v = await msPerson(k, T1, D1); await expectProof(w, v.person.id, 'entra_graph', 'verified');
    const u = await spoofed(k);
    const owner = await w.person('Self demoting'); await w.grant(page.id, 'user', owner.id, 'manager');
    const mark = await ms.mark();
    const wire = await w.share(w.as(owner), { node: { id: page.id }, people: [{ email: owner.email }, { email: v.email }, { email: u.email }, { email: unknownEmail(k) }], role: 'viewer' });
    expect(wire.body.results.slice(1).map((r: any) => r.error), wire.text).toEqual(['forbidden', 'forbidden', 'forbidden']);
    expect(await ms.graphSince(mark)).toEqual([]);
    // A share while that person's sign-in refresh is held at Graph neither waits for it nor starts another.
    const hold = await ms.hold(new RegExp(`^${T1} GET /v1\\.0/users/${v.oid}`, 'i'));
    const signing = signInMicrosoft(w, ms, v.identity);

    try {
      expect(await hold.arrived(15_000), 'the sign-in proof refresh reads Graph for that account (after auth commit)').toBe(true);
      const m2 = await ms.mark(); const started = Date.now();
      const during = await shareEmails(k, w.as(k.mgr), (await epage(k, 'During')).id, [v.email, u.email], 'viewer');
      expect(Date.now() - started, 'the share does not wait for the held refresh').toBeLessThan(2000);
      expect(during.body.results).toEqual([{ person: { email: v.email }, status: 'granted' }, MASKED(u.email)]);
      expect(await ms.graphSince(m2), 'the share starts no Graph call').toEqual([]);
    } finally { await hold.release(); await signing; await quiet(ms); }
  });
});

describe('A67 a verified-email grant keeps the actor and audit shape', () => {
  it('A67_person_and_token_actors_and_token_labels_are_unchanged_and_masked_entries_write_nothing', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const page = await epage(k, 'Audit');
    const v = await msPerson(k, T1, D1); await expectProof(w, v.person.id, 'entra_graph', 'verified');
    const u = await spoofed(k);
    const token = await w.pat(k.mgr, ['read', 'write'], `vt-${w.unique('')}`);
    const before = await w.logSequence();
    expect(entryOf(await shareEmails(k, w.as(k.mgr), page.id, [v.email], 'viewer')).status).toBe('granted');
    expect(entryOf(await shareEmails(k, w.bearer(token.token), page.id, [v.email], 'editor')).status).toBe('granted');
    expect(entryOf(await shareEmails(k, w.bearer(token.token), page.id, [v.email], 'none')).status).toBe('revoked');
    const events = await w.events(before);
    expect(events.map((e) => [e.actor.$, e.actor.external, e.command.$, e.command.granteeId?.$, e.command.granteeId?.id])).toEqual([
      ['Person', k.mgr.id, 'Grant', 'User', v.person.id], ['Token', token.id, 'Grant', 'User', v.person.id], ['Token', token.id, 'Revoke', 'User', v.person.id],
    ]);
    const audit = ((await w.auditOf(k.space)).body.entries as any[]).filter((e) => e.actor?.$ === 'Token' && e.actor.id === token.id);
    expect(audit).toHaveLength(2);

    for (const e of audit) expect([`${k.mgr.name} via token ${token.name}`, `${k.mgr.email} via token ${token.name}`]).toContain(labelOf(e, token.name));
    const auditSize = JSON.stringify((await w.auditOf(k.space)).body.entries).length;
    const mid = await w.logSequence();

    for (const who of [w.as(k.mgr), w.bearer(token.token)]) expect(entryOf(await shareEmails(k, who, page.id, [u.email], 'viewer'))).toEqual(MASKED(u.email));
    expect(await w.events(mid), 'a masked match appends no event').toEqual([]);
    expect(JSON.stringify((await w.auditOf(k.space)).body.entries).length, 'and no audit entry').toBe(auditSize);
  });
});

describe('A70 grantor credentials and directory rules do not weaken', () => {
  it('A70_bad_bearers_cannot_borrow_a_cookie_or_a_verified_recipient_and_tokens_still_cannot_list_users', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const page = await epage(k, 'Creds');
    const v = await msPerson(k, T1, D1); await expectProof(w, v.person.id, 'entra_graph', 'verified recipient');
    const revoked = await w.pat(k.mgr); await w.revokeToken(k.mgr, revoked);
    const readOnly = await w.pat(k.mgr, ['read']);
    const before = await w.logSequence();

    for (const [label, token, cookie] of [['invalid', 'folio_pat_invalid', undefined], ['revoked', revoked.token, undefined], ['revoked with a cookie', revoked.token, k.mgr.cookie]] as const) {
      const wire = await w.share({ token, cookie }, { node: { id: page.id }, people: [{ email: v.email }], role: 'viewer' });
      expect(wire.status, label).toBe(401);
      expect(wire.body?.results, label).toBeUndefined();
    }

    const ro = await shareEmails(k, w.bearer(readOnly.token), page.id, [v.email], 'viewer');
    expect(ro.status, 'read-only token').toBe(403);
    expect(await w.events(before)).toEqual([]);
    expect((await w.http('/api/users', 'GET', undefined, w.bearer(k.mgrToken.token))).status, 'a token cannot list users').toBeGreaterThanOrEqual(401);
    // Positive control: the same verified recipient through a valid write token.
    expect(entryOf(await shareEmails(k, w.bearer(k.mgrToken.token), page.id, [v.email], 'viewer')).status).toBe('granted');
  });
});

describe('A71 local proof classification and refresh publication are proved', () => {
  it('A71_native_email_trust_agrees_with_the_proven_Bend_model', { timeout: 300_000 }, async () => {
    const { runEmailTrustDifferential } = await import('../../email-trust/differential.ts');
    const result = await runEmailTrustDifferential();
    expect(result.status).toBe('passed');
    expect(result.comparisons).toBeGreaterThan(4000);
  });
});

describe('A72 both builds use the same local trust, data shape and errors', () => {
  it('A72_proof_schema_sources_and_masked_rest_mcp_results_are_recorded_and_match_the_other_build', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w } = k;
    await requireProofTable(w);
    const v = await msPerson(k, T1, D1);
    const p = await w.person('Pinned digest');
    const vRow = await expectProof(w, v.person.id, 'entra_graph', 'Graph proof');
    const pRow = await expectProof(w, p.id, 'pinned_invite', 'pinned proof');
    const columns = (await w.pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='account_email_proofs' ORDER BY column_name")).rows;
    const accountColumns = (await w.pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='accounts' ORDER BY column_name")).rows;
    const page = await epage(k, 'Digest');
    const unknown = 'nobody@digest.example';
    const rest = await shareEmails(k, w.as(k.mgr), page.id, [unknown], 'viewer');
    const mcp = await w.shareMcp(k.mgrToken.token, { node: { id: page.id }, people: [{ email: unknown }], role: 'viewer' });
    expect(rest.body.results).toEqual([MASKED(unknown)]);
    expect(mcp.structured?.results).toEqual(rest.body.results);
    const build = process.env.SHARE_NODE_BUILD ?? 'default';
    const digest = { build, proofColumns: columns, accountColumns, sources: [vRow.includes('entra_graph'), pRow.includes('pinned_invite')], rest: rest.body.results, mcp: mcp.structured?.results };
    const dir = path.join(import.meta.dirname, 'artifacts');
    fs.writeFileSync(path.join(dir, `verified-email-digest-${build}.json`), JSON.stringify(digest, null, 2));

    for (const file of fs.readdirSync(dir).filter((f) => f.startsWith('verified-email-digest-') && f !== `verified-email-digest-${build}.json`)) {
      const other = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      expect({ ...other, build }, `matches ${file}`).toEqual(digest);
    }
  });
});
