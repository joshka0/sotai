// Verified-email resolution, part 2 (A54-A58, A61, A62, A73, A74, A78): Microsoft/Entra proof capture by sign-in and sync,
// tenant scoping, domain exactness, bindings. Graph is the fake Microsoft (fakeMicrosoft.ts); no real Microsoft host is called.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, it } from 'vitest';
import {
  D1, D2, D3, MASKED, T1, T2, T3, baseline, bindingOf, ekit, entryOf, epage, expect, expectProof, msAccount, msPerson, proofsOf,
  isolatedKit, proofClock, quiet, resolves, restart, runSync, shareEmails, signInMicrosoft, syncedPerson, waitProof, type EKit,
} from './entraWorld.ts';
import { SECRET } from './fakeMicrosoft.ts';

beforeEach(async () => { await baseline((await ekit()).ms); });

/** The tenants whose token endpoint or Graph the fake saw since `mark`. */
const tenantsSince = async (k: EKit, mark: number) => [...new Set((await k.ms.graphSince(mark)).map((e) => e.tenant))].sort();

describe('A54 a signed identity with another tenant\'s domain gets no proof', () => {
  it('A54_tenant_a_identity_with_tenant_b_domain_is_masked_and_a_same_tenant_verified_admission_resolves', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const spoof = await msPerson(k, T1, D2);
    expect(await proofsOf(w, spoof.person.id), 'no proof for a T1 identity with a T2 domain').toEqual([]);
    expect(await resolves(k, spoof.email), 'the known spoofed account is masked as unknown').toBe(false);
    const real = await msPerson(k, T2, D2);
    await expectProof(w, real.person.id, 'entra_graph', 'same-tenant verified admission');
    expect(await resolves(k, real.email), 'the same-tenant verified account resolves').toBe(true);
  });
});

describe('A55 legitimate Microsoft email sharing needs no Graph during the request', () => {
  it('A55_a_fresh_local_proof_resolves_case_insensitively_for_every_role_and_revoke_with_graph_down', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const v = await msPerson(k, T1, D1);
    await expectProof(w, v.person.id, 'entra_graph', 'proof captured at sign-in');
    for (const t of [T1, T2, T3]) await ms.tenant(t, { mode: 'down' });
    const page = await epage(k, 'Graph down');
    const mark = await ms.mark(); const before = await w.logSequence();
    for (const role of ['viewer', 'commenter', 'editor', 'manager'] as const) {
      const wire = await shareEmails(k, w.as(k.mgr), page.id, [v.email.toUpperCase()], role);
      expect(entryOf(wire), role).toEqual({ person: { email: v.email.toUpperCase() }, status: 'granted' });
      expect((await w.access(v.person, page.id)).role, role).toBe(role);
    }
    expect(entryOf(await shareEmails(k, w.as(k.mgr), page.id, [v.email], 'none')).status).toBe('revoked');
    expect(await ms.graphSince(mark), 'no Graph call while sharing').toEqual([]);
    const events = await w.events(before);
    expect(events.map((e) => `${e.actor.$}:${e.command.$}`)).toEqual(['Person:Grant', 'Person:Grant', 'Person:Grant', 'Person:Grant', 'Person:Revoke']);
  });
});

describe('A56 UPN-only accounts are eligible and aliases are not selectors', () => {
  it('A56_a_upn_proof_resolves_canonical_mail_resolves_and_aliases_names_and_similar_addresses_do_not', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const upn = await msPerson(k, T1, D1, { upnOnly: true });
    const row = await expectProof(w, upn.person.id, 'entra_graph', 'UPN-only account');
    expect(row.toLowerCase(), 'the proof records the matched UPN value').toContain(upn.email);
    expect(row, 'the proof names the UPN attribute').toMatch(/upn|userprincipalname/i);
    expect(await resolves(k, upn.email), 'canonical UPN resolves').toBe(true);
    const mail = await msPerson(k, T1, D1);
    await expectProof(w, mail.person.id, 'entra_graph', 'mail account');
    expect(await resolves(k, mail.email), 'canonical mail resolves').toBe(true);
    // An alias known to Graph as mail of the UPN-only user's directory entry does not become a selector.
    const name = w.unique('alias').toLowerCase();
    const page = await epage(k, 'Aliases');
    const aliases = [`${upn.local}+x@${D1}`, `${upn.local}@sub.${D1}`, `${upn.local}1@${D1}`, `${upn.local}@${D2}`, `${name}@${D1}`];
    const wire = await shareEmails(k, w.as(k.mgr), page.id, aliases, 'viewer');
    expect(wire.body.results).toEqual(aliases.map(MASKED));
    const display = await w.share(w.as(k.mgr), { node: { id: page.id }, people: [{ username: upn.local }], role: 'viewer' });
    expect(display.body?.results, 'the email local part is not a username').toEqual([{ person: { username: upn.local }, status: 'error', error: 'no such user' }]);
  });
});

describe('A57 proof collection uses the recipient\'s own tenant only', () => {
  it('A57_the_signed_tid_selects_the_only_tenant_queried_and_order_or_sharer_tenant_never_lends_domains', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const a = msAccount(ms, w, T2, D2); await ms.tenant(T2, { users: [a.graphUser] });
    const mark = await ms.mark();
    const signed = await signInMicrosoft(w, ms, a.identity); await quiet(ms);
    expect(signed.person).toBeTruthy();
    expect(await tenantsSince(k, mark), 'the sign-in refresh asks only the recipient tenant T2').toEqual([T2]);
    const row = await expectProof(w, signed.person!.id, 'entra_graph', 'T2 recipient');
    expect(row).toContain(T2); expect(row).not.toContain(T1); expect(row).not.toContain(T3);
    expect(await bindingOf(w, signed.person!.id), 'the binding stores the signed tid').toContain(T2);
    // A T1 sharer (Microsoft manager) shares with the T2 recipient: eligibility does not depend on the sharer.
    const sharer = await msPerson(k, T1, D1);
    const page = await epage(k, 'Cross tenant'); await w.grant(page.id, 'user', sharer.person.id, 'manager');
    const m2 = await ms.mark();
    expect(entryOf(await shareEmails(k, w.as(sharer.person), page.id, [a.email], 'viewer')).status).toBe('granted');
    expect(await ms.graphSince(m2)).toEqual([]);
    // A T3 identity with T1's domain: T1 verifies it, T3 does not; no other tenant lends it.
    const borrow = msAccount(ms, w, T3, D1); await ms.tenant(T3, { users: [borrow.graphUser] }); await ms.tenant(T1, { users: [{ ...borrow.graphUser }] });
    const m3 = await ms.mark();
    const b = await signInMicrosoft(w, ms, borrow.identity); await quiet(ms);
    expect(b.person).toBeTruthy();
    expect(await tenantsSince(k, m3), 'only T3 is asked').toEqual([T3]);
    expect(await proofsOf(w, b.person!.id)).toEqual([]);
    expect(await resolves(k, borrow.email)).toBe(false);
    // The configuration order does not change eligibility: a server with the allowlist reversed.
    const x = await restart(k, 'a57-reversed', { ENTRA_TENANT_ID: `${T3},${T2},${T1}` });
    try {
      await quiet(ms);
      const c = msAccount(ms, w, T2, D2); await ms.tenant(T2, { users: [c.graphUser] });
      const m4 = await ms.mark();
      const cs = await signInMicrosoft(x.world, ms, c.identity); await quiet(ms);
      expect(cs.person).toBeTruthy();
      expect(await tenantsSince(k, m4), 'reversed order: still only T2').toEqual([T2]);
      expect(await waitProof(w, cs.person!.id, 'entra_graph'), 'reversed order: T2 proof').toContain(T2);
      expect(await resolves(k, borrow.email), 'reversed order: the borrowed domain stays masked').toBe(false);
    } finally { await x.stop(); }
  });
});

describe('A58 domain evidence is exact', () => {
  it('A58_only_exact_complete_verified_domain_ids_create_a_proof', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const exact = 'exact-gamma.example';
    await ms.tenant(T3, { domains: [
      { id: D3, isVerified: true }, { id: exact, isVerified: true }, { id: 'unverified-gamma.example', isVerified: false },
      { id: 'parent-gamma.example', isVerified: true }, { id: 'corp-gamma.example', isVerified: true }, { id: '*.wild-gamma.example', isVerified: true },
    ] });
    const bad = ['unverified-gamma.example', 'sub.parent-gamma.example', 'gamma.example', 'x-corp-gamma.example', 'corp-gamma.example.evil.example', 'a.wild-gamma.example', 'other.example'];
    for (const domain of bad) {
      const p = await msPerson(k, T3, domain);
      expect(await proofsOf(w, p.person.id), `${domain}: no proof`).toEqual([]);
      expect(await resolves(k, p.email), `${domain}: masked`).toBe(false);
    }
    const good = await msPerson(k, T3, exact);
    const row = await expectProof(w, good.person.id, 'entra_graph', 'exact verified domain');
    expect(row).toContain(exact);
    expect(await resolves(k, good.email), 'exact verified domain resolves').toBe(true);
  });
});

describe('A61 missing or crossed binding evidence fails closed', () => {
  it('A61_object_id_mismatch_mail_mismatch_missing_tenant_and_foreign_proof_fields_never_resolve', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    // Graph answers the object id with a user whose id differs.
    const mism = msAccount(ms, w, T1, D1);
    await ms.tenant(T1, { users: [{ ...mism.graphUser, key: mism.oid, id: randomUUID() }] });
    const m1 = await signInMicrosoft(w, ms, mism.identity); await quiet(ms);
    expect(m1.person).toBeTruthy();
    expect(await proofsOf(w, m1.person!.id), 'object id mismatch: no proof').toEqual([]);
    expect(await resolves(k, mism.email)).toBe(false);
    // Graph mail and UPN differ from the stored canonical email.
    const other = await msPerson(k, T1, D1, { graph: { mail: `someone.else.${w.unique('')}@${D1}`, userPrincipalName: `someone.else.${w.unique('')}@${D1}` } });
    expect(await proofsOf(w, other.person.id), 'mail/UPN mismatch: no proof').toEqual([]);
    expect(await resolves(k, other.email)).toBe(false);
    // An Entra binding without a stored tenant (a row the product cannot create after the fix): never guessed, never scanned.
    const loose = msAccount(ms, w, T1, D1); await ms.tenant(T1, { users: [loose.graphUser] }); await ms.tenant(T2, { users: [loose.graphUser] });
    const looseId = (await w.pool.query("INSERT INTO users (id, email, name, is_admin, username, is_system) VALUES (gen_random_uuid(), $1, 'Loose', false, $2, false) RETURNING id", [loose.email, w.unique('loose').toLowerCase()])).rows[0].id;
    await w.pool.query("INSERT INTO accounts (id, account_id, provider_id, user_id, created_at, updated_at) VALUES (gen_random_uuid(), $1, 'entra', $2, now(), now())", [loose.oid, looseId]);
    const mark = await ms.mark();
    const x = await restart(k, 'a61-startup');
    try {
      await quiet(ms);
      expect((await ms.since(mark)).filter((e) => e.path.includes(loose.oid)), 'no tenant is guessed or scanned for a binding without a tenant').toEqual([]);
      expect(await proofsOf(w, looseId)).toEqual([]);
    } finally { await x.stop(); }
    expect(await resolves(k, loose.email)).toBe(false);
    // Proof fields copied from another account do not qualify the copy.
    const v = await msPerson(k, T1, D1); const vRow = await expectProof(w, v.person.id, 'entra_graph', 'donor');
    const u = await msPerson(k, T1, D2);
    if (vRow !== '{}') {
      const cols = (await w.pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='account_email_proofs' AND column_name='user_id'")).rows;
      expect(cols.length, 'account_email_proofs.user_id (the user the proof belongs to)').toBe(1);
      await w.pool.query("INSERT INTO account_email_proofs SELECT (jsonb_populate_record(t, jsonb_build_object('user_id', $2::text))).* FROM account_email_proofs t WHERE user_id::text=$1 LIMIT 1", [v.person.id, u.person.id]).catch(() => undefined);
    }
    expect(await resolves(k, u.email), 'a proof whose account, object, tenant and email belong to another user is not this user\'s proof').toBe(false);
    expect(await resolves(k, v.email), 'the donor still resolves').toBe(true);
  });
});

describe('A62 identity changes invalidate incompatible proof', () => {
  it('A62_conversion_to_microsoft_drops_pinned_provenance_and_a_synced_email_change_needs_new_evidence', { timeout: 240_000 }, async () => {
    const k = await isolatedKit('a62-sync'); const { w, ms } = k;
    try {
    // A pinned-invite password account in a domain that T1 does not verify.
    const email = `${w.unique('conv')}@conv-unowned.example`;
    const p = await w.person('Converted', { email });
    await expectProof(w, p.id, 'pinned_invite', 'pinned admission');
    expect(await resolves(k, email), 'pinned password account resolves before conversion').toBe(true);
    const oid = randomUUID();
    await ms.tenant(T1, { users: [{ id: oid, displayName: 'Converted', mail: email, userPrincipalName: email, accountEnabled: true }], assign: [oid] });
    expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
    expect(await bindingOf(w, p.id), 'the sync converted the account').toContain(oid);
    expect((await proofsOf(w, p.id)).filter((r) => r.includes('pinned_invite')), 'conversion removes pinned provenance').toEqual([]);
    expect(await resolves(k, email), 'a converted account follows the Microsoft rule: no verified domain, masked').toBe(false);
    // A synced account whose directory email moves to an unverified domain.
    const s = await syncedPerson(k);
    await expectProof(w, s.userId, 'entra_graph', 'synced account');
    expect(await resolves(k, s.email)).toBe(true);
    const moved = `${w.unique('moved')}@moved-unowned.example`;
    await ms.tenant(T1, { users: [{ id: s.oid, displayName: 'Moved', mail: moved, userPrincipalName: moved, accountEnabled: true }] });
    expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
    expect((await w.pool.query('SELECT email FROM users WHERE id=$1', [s.userId])).rows[0].email, 'the sync changed the email').toBe(moved);
    expect((await proofsOf(w, s.userId)).filter((r) => r.includes(s.email)), 'proof for the old email is gone').toEqual([]);
    expect(await resolves(k, moved), 'the new email has no verified domain').toBe(false);
    // Back to a verified address: a new trusted refresh establishes only the current binding.
    const back = `${w.unique('back')}@${D1}`;
    await ms.tenant(T1, { users: [{ id: s.oid, displayName: 'Back', mail: back, userPrincipalName: back, accountEnabled: true }] });
    expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
    expect(await resolves(k, back), 'the new verified email resolves after a trusted refresh').toBe(true);
    expect(await resolves(k, moved)).toBe(false);
    } finally { await k.stop(); }
  });
});

describe('A73 a tenant without Graph consent supplies no proof and breaks nothing', () => {
  it('A73_startup_logs_the_tenant_without_secrets_its_users_stay_masked_and_other_tenants_still_prove', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    await ms.tenant(T3, { mode: 'noConsent' });
    const t3user = msAccount(ms, w, T3, D3); await ms.tenant(T3, { users: [t3user.graphUser] });
    const x = await restart(k, 'a73-no-consent');
    try {
      await quiet(ms);
      const log = fs.readFileSync(x.log, 'utf8');
      const line = log.split('\n').find((l) => l.toLowerCase().includes(T3));
      expect(line, 'startup logs a line naming the tenant without Graph consent').toBeTruthy();
      expect(log, 'no client secret in the log').not.toContain(SECRET);
      expect(log, 'no user email of that tenant in the log').not.toContain(t3user.email);
      const mark = await ms.mark();
      const signed = await signInMicrosoft(x.world, ms, t3user.identity); await quiet(ms);
      expect(signed.person, 'ordinary admission continues').toBeTruthy();
      expect(await tenantsSince(k, mark), 'no other tenant is tried for a T3 user').not.toContain(T1);
      expect(await tenantsSince(k, mark)).not.toContain(T2);
      expect(await proofsOf(w, signed.person!.id)).toEqual([]);
      const page = await epage(k, 'No consent');
      const m2 = await ms.mark();
      const wire = await shareEmails(k, x.world.as(k.mgr), page.id, [t3user.email], 'viewer');
      expect(wire.status, wire.text).toBe(200);
      expect(entryOf(wire), 'masked, not 503').toEqual(MASKED(t3user.email));
      expect(await ms.graphSince(m2)).toEqual([]);
      const ok = msAccount(ms, w, T1, D1); await ms.tenant(T1, { users: [ok.graphUser] });
      const okSigned = await signInMicrosoft(x.world, ms, ok.identity); await quiet(ms);
      await expectProof(w, okSigned.person!.id, 'entra_graph', 'a readable tenant still proves');
      expect(await resolves(k, ok.email)).toBe(true);
    } finally { await x.stop(); }
  });
});

describe('A74 a sync-provisioned account needs no interactive sign-in', () => {
  it('A74_the_sync_stores_tenant_and_proof_so_sharing_resolves_before_any_sign_in_and_refreshes_unchanged_accounts', { timeout: 180_000 }, async () => {
    const k = await isolatedKit('a74-sync'); const { w, ms } = k;
    try {
      const s = await syncedPerson(k);
      expect(await bindingOf(w, s.userId), 'the sync binding stores the sync tenant').toContain(T1);
      const row = await expectProof(w, s.userId, 'entra_graph', 'sync-provisioned account');
      expect(row).toContain(T1);
      expect((await w.pool.query('SELECT count(*)::int AS n FROM sessions WHERE user_id=$1', [s.userId])).rows[0].n, 'never signed in').toBe(0);
      expect(await resolves(k, s.email), 'resolves before any Microsoft sign-in').toBe(true);
      // Unchanged bound accounts, the never-signed-in one and one that signed in, are refreshed by the next run.
      const signed = await msPerson(k, T1, D1, { assign: true });
      expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
      const before = [await proofClock(w, s.userId), await proofClock(w, signed.person.id)];
      await new Promise((r) => setTimeout(r, 1500));
      const mark = await ms.mark();
      const run = await runSync(w);
      expect(run.body?.outcome, run.text.slice(0, 300)).toBe('ok'); await quiet(ms);
      expect(run.body?.counts ?? {}, 'nothing changed in the directory').toEqual({});
      expect((await ms.since(mark)).some((e) => e.kind === 'graph' && e.tenant === T1 && e.path.startsWith('/v1.0/domains')), 'the run reads the tenant domains').toBe(true);
      const after = [await proofClock(w, s.userId), await proofClock(w, signed.person.id)];
      for (const i of [0, 1]) {
        expect(after[i], `account ${i}: a proof time exists after the run`).not.toBeNull();
        expect((after[i] ?? 0) > (before[i] ?? Infinity), `account ${i}: the observation time advanced (${before[i]} -> ${after[i]})`).toBe(true);
      }
    } finally { await k.stop(); }
  });
});

describe('A78 the binding tenant comes only from the validated tid or the sync run', () => {
  it('A78_unvalidated_tid_does_not_set_the_binding_and_a_conflicting_tid_neither_overwrites_nor_proves', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    // The userinfo document (not validated) claims T2; the signed ID token says T1.
    const a = msAccount(ms, w, T1, D1); await ms.tenant(T1, { users: [a.graphUser] }); await ms.tenant(T2, { users: [a.graphUser] });
    const mark = await ms.mark();
    const signed = await signInMicrosoft(w, ms, { ...a.identity, userinfoTid: T2 }); await quiet(ms);
    expect(signed.person).toBeTruthy();
    const binding = await bindingOf(w, signed.person!.id);
    expect(binding).toContain(T1); expect(binding).not.toContain(T2);
    expect(await tenantsSince(k, mark)).toEqual([T1]);
    await expectProof(w, signed.person!.id, 'entra_graph', 'T1 proof');
    // The same object id signs in with a signed tid of T2 whose domain it holds: no overwrite, no T2 proof.
    const spoof = msAccount(ms, w, T1, D2); await ms.tenant(T1, { users: [spoof.graphUser] }); await ms.tenant(T2, { users: [spoof.graphUser] });
    const first = await signInMicrosoft(w, ms, spoof.identity); await quiet(ms);
    expect(first.person).toBeTruthy();
    expect(await bindingOf(w, first.person!.id)).toContain(T1);
    const m2 = await ms.mark();
    await signInMicrosoft(w, ms, { ...spoof.identity, tid: T2 }); await quiet(ms);
    const after = await bindingOf(w, first.person!.id);
    expect(after, 'the bound tenant is not silently overwritten').toContain(T1);
    expect(after).not.toContain(T2);
    expect((await ms.graphSince(m2)).filter((e) => e.tenant === T2), 'the conflicting tenant is not queried').toEqual([]);
    expect((await proofsOf(w, first.person!.id)).filter((r) => r.includes(T2))).toEqual([]);
    expect(await resolves(k, spoof.email), 'no proof follows the conflict').toBe(false);
    // A sync binding takes its tenant from the sync run.
    const iso = await isolatedKit('a78-sync');
    try {
      const s = await syncedPerson(iso);
      expect(await bindingOf(iso.w, s.userId), 'the sync binding tenant is the sync run tenant').toContain(T1);
      expect(await bindingOf(iso.w, s.userId)).not.toContain(T2);
    } finally { await iso.stop(); }
  });
});
