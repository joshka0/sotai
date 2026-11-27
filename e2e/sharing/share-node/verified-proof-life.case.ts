// Verified-email resolution, part 4 (A68, A69, A75, A79-A81): proof lifetime, renewal, invalidation, refresh ordering,
// the scheduled sync cadence and the sign-in refresh budget. Graph is the fake Microsoft; elapsed time is simulated by
// moving the timestamps of a proof row (shiftProofs), never by adding trust.
import { beforeEach, describe, it } from 'vitest';
import { PASSWORD } from './world.ts';
import {
  D1, D2, D3, MASKED, T1, T2, T3, baseline, ekit, entryOf, epage, expect, expectProof, isolatedKit, msAccount, msPerson,
  proofClock, proofsOf, quiet, resolves, restart, runSync, shareEmails, shiftProofs, signInMicrosoft, waitProof, type EKit,
} from './entraWorld.ts';

beforeEach(async () => { await baseline((await ekit()).ms); });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('A68 a proof is renewed only by a successful same-binding Graph read', () => {
  it('A68_lookups_never_touch_proof_failed_or_negative_refresh_leaves_no_positive_proof_and_allowlist_removal_is_immediate', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;
    const v = await msPerson(k, T1, D1);
    await expectProof(w, v.person.id, 'entra_graph', 'initial proof');
    const rows = await proofsOf(w, v.person.id);
    const page = await epage(k, 'Lookups');

    for (const role of ['viewer', 'none', 'editor'] as const) await shareEmails(k, w.as(k.mgr), page.id, [v.email], role);
    await shareEmails(k, w.bearer(k.mgrToken.token), page.id, [v.email], 'commenter');
    expect(await proofsOf(w, v.person.id), 'share requests never alter the proof').toEqual(rows);
    // A failed refresh (Graph down at sign-in) leaves no current positive proof, and stamps nothing new.
    await shiftProofs(w, v.person.id, '-2 hours');
    const aged = await proofClock(w, v.person.id);
    await ms.tenant(T1, { mode: 'down' });
    expect((await signInMicrosoft(w, ms, v.identity)).person, 'sign-in still succeeds').toBeTruthy(); await quiet(ms);
    expect((await proofClock(w, v.person.id)) ?? 0, 'no new success timestamp').toBeLessThanOrEqual(aged ?? 0);
    expect(await resolves(k, v.email), 'no fallback to the older positive proof after a failed refresh').toBe(false);
    await ms.tenant(T1, { mode: 'ok' });
    await signInMicrosoft(w, ms, v.identity); await quiet(ms);
    expect(await resolves(k, v.email), 'a successful refresh restores eligibility').toBe(true);
    // A negative refresh: the domain is no longer verified.
    await ms.tenant(T1, { domains: [{ id: D1, isVerified: false }] });
    await signInMicrosoft(w, ms, v.identity); await quiet(ms);
    expect(await resolves(k, v.email), 'a negative refresh leaves no positive proof').toBe(false);
    await baseline(ms);
    await signInMicrosoft(w, ms, v.identity); await quiet(ms);
    expect(await resolves(k, v.email)).toBe(true);
    // Removing the stored tenant from the allowlist invalidates eligibility immediately (a server configured without T2).
    const t2 = await msPerson(k, T2, D2);
    await expectProof(w, t2.person.id, 'entra_graph', 'T2 proof');
    expect(await resolves(k, t2.email), 'allowed tenant: resolves').toBe(true);
    const x = await restart(k, 'a68-allowlist', { ENTRA_TENANT_ID: `${T1},${T3}` });

    try {
      const mark = await ms.mark();
      // Send through the restarted server (its allowlist drops T2); shareEmails uses the kit's world.
      const wire = await shareEmails({ ...k, w: x.world }, x.world.as(k.mgr), (await epage(k, 'Not allowed')).id, [t2.email], 'viewer');
      expect(entryOf(wire), 'tenant no longer allowed: masked at once').toEqual(MASKED(t2.email));
      expect(await ms.graphSince(mark)).toEqual([]);
    } finally { await x.stop(); }
  });
});

describe('A69 no proof survives failed admission or personal-data removal', () => {
  it('A69_insert_and_commit_failures_leave_no_proof_capture_binds_the_account_and_removal_erases_evidence', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w, ms } = k;

    const noProofFor = async (email: string, label: string) => {
      if (!(await w.pool.query("SELECT to_regclass('account_email_proofs') IS NOT NULL AS p")).rows[0].p) return expect(false, `${label}: account_email_proofs exists`).toBe(true);
      const n = (await w.pool.query("SELECT count(*)::int AS n FROM account_email_proofs t WHERE lower(row_to_json(t)::text) LIKE '%' || lower($1) || '%'", [email])).rows[0].n;
      expect(n, `${label}: no proof row for ${email}`).toBe(0);
    };

    const invite = async (email: string) => {
      const inv = w.ok(await w.http('/api/invites', 'POST', { email, grants: [] }, w.as(w.admin)), 'invite');
      const token = new URL(inv.url, w.base).pathname.split('/').at(-1);

      return fetch(new URL(`/api/invite/${token}/accept`, w.base), { method: 'POST', headers: { Origin: w.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name: 'Failing', password: PASSWORD }) });
    };

    const failures = [
      ['account insert', "CREATE OR REPLACE FUNCTION sn_fail_admission() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.email LIKE 'failadmit.%' THEN RAISE EXCEPTION 'gate: injected account insert failure'; END IF; RETURN NEW; END $$",
        'CREATE TRIGGER sn_fail_admission BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION sn_fail_admission()', 'DROP TRIGGER IF EXISTS sn_fail_admission ON users'],
      ['deferred commit', "CREATE OR REPLACE FUNCTION sn_fail_admission() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.record->'command'->>'$' = 'FirstSignIn' THEN RAISE EXCEPTION 'gate: injected commit failure'; END IF; RETURN NULL; END $$",
        'CREATE CONSTRAINT TRIGGER sn_fail_admission AFTER INSERT ON authorization_log DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sn_fail_admission()', 'DROP TRIGGER IF EXISTS sn_fail_admission ON authorization_log'],
    ] as const;

    for (const [label, fn, trigger, drop] of failures) {
      const email = `failadmit.${w.unique('')}@example.com`;
      const ms1 = msAccount(ms, w, T1, D1, { local: `failadmit.${w.unique('')}` }); await ms.tenant(T1, { users: [ms1.graphUser] });
      await w.pool.query(fn); await w.pool.query(trigger);

      try {
        expect((await invite(email)).ok, `${label}: password admission fails`).toBe(false);
        expect((await signInMicrosoft(w, ms, ms1.identity)).person, `${label}: Microsoft admission fails`).toBeNull();
      } finally { await w.pool.query(drop); await w.pool.query('DROP FUNCTION IF EXISTS sn_fail_admission()'); }

      await quiet(ms);

      for (const e of [email, ms1.email]) {
        expect((await w.pool.query('SELECT count(*)::int AS n FROM users WHERE lower(email)=lower($1)', [e])).rows[0].n, `${label}: rolled back`).toBe(0);
        await noProofFor(e, label);
      }
    }

    // A successful capture binds the exact account row, user, email and source.
    const p = await w.person('Captured');
    const pRow = await expectProof(w, p.id, 'pinned_invite', 'pinned capture');
    const pAccount = (await w.pool.query("SELECT id FROM accounts WHERE user_id=$1 AND provider_id='credential'", [p.id])).rows[0].id;
    expect(pRow).toContain(pAccount); expect(pRow.toLowerCase()).toContain(p.email.toLowerCase());
    const v = await msPerson(k, T1, D1);
    const vRow = await expectProof(w, v.person.id, 'entra_graph', 'Graph capture');
    const vAccount = (await w.pool.query("SELECT id FROM accounts WHERE user_id=$1 AND provider_id='entra'", [v.person.id])).rows[0].id;

    for (const part of [vAccount, v.oid, T1, D1, v.email]) expect(vRow.toLowerCase(), `Graph proof binds ${part}`).toContain(part.toLowerCase());

    // Removal erases retained email evidence; a later account with the same address inherits nothing.
    for (const who of [p.id, v.person.id]) expect((await w.http(`/api/users/${who}`, 'DELETE', {}, w.as(w.admin))).status).toBeLessThan(300);
    expect(await proofsOf(w, p.id), 'removed password user: no evidence').toEqual([]);
    expect(await proofsOf(w, v.person.id), 'removed Microsoft user: no evidence').toEqual([]);
    await noProofFor(v.email, 'after removal');
    const heir = await msPerson(k, T3, D3, { local: v.local, emailDomain: D1 });
    expect(heir.email).toBe(v.email);
    expect(await proofsOf(w, heir.person.id)).toEqual([]);
    expect(await resolves(k, v.email), 'the new account with the old address is masked').toBe(false);
  });
});

describe('A75 the age boundary is 24 hours and is never extended on use', () => {
  it('A75_a_proof_resolves_just_under_24_hours_not_just_over_not_from_the_future_and_pinned_evidence_never_ages', { timeout: 180_000 }, async () => {
    // Exactly 24 h is accepted and 24 h + 1 ms is not: a black-box request cannot hit a millisecond against the database clock,
    // so this case brackets the boundary by seconds; the millisecond edge belongs to the pure decision and its proof (A71).
    const k = await ekit(); const { w, ms } = k;
    const v = await msPerson(k, T1, D1);
    await expectProof(w, v.person.id, 'entra_graph', 'proof');
    await shiftProofs(w, v.person.id, '-23 hours -59 minutes -30 seconds');
    const before = await proofClock(w, v.person.id);
    expect(await resolves(k, v.email), 'age just under 24 h: usable').toBe(true);
    expect(await proofClock(w, v.person.id), 'lookup does not advance the observation').toBe(before);
    await shiftProofs(w, v.person.id, '-40 seconds');
    expect(await resolves(k, v.email), 'age just over 24 h: unknown').toBe(false);
    const f = await msPerson(k, T1, D1);
    await expectProof(w, f.person.id, 'entra_graph', 'future proof');
    await shiftProofs(w, f.person.id, '1 hour');
    expect(await resolves(k, f.email), 'a future observation fails closed').toBe(false);
    // Sign-in without successful Graph evidence never advances the observation.
    const s = await msPerson(k, T1, D1);
    await expectProof(w, s.person.id, 'entra_graph', 'sign-in proof');
    await shiftProofs(w, s.person.id, '-2 hours');
    const aged = await proofClock(w, s.person.id);
    await ms.tenant(T1, { mode: 'down' });
    await signInMicrosoft(w, ms, s.identity); await quiet(ms);
    expect((await proofClock(w, s.person.id)) ?? 0, 'a failed refresh does not advance checkedAt').toBeLessThanOrEqual(aged ?? 0);
    // Pinned password evidence has no Graph-age expiry.
    const p = await w.person('Old pin');
    await expectProof(w, p.id, 'pinned_invite', 'pinned');
    await shiftProofs(w, p.id, '-30 days', 'pinned_invite');
    expect(await resolves(k, p.email), 'pinned evidence 30 days old still resolves').toBe(true);
  });
});

describe('A79 a late refresh cannot restore evidence after a newer failure', () => {
  it('A79_an_older_held_sync_success_completing_after_a_newer_failed_sign_in_refresh_publishes_nothing', { timeout: 240_000 }, async () => {
    // The Quint/TLC model and its trace replay of a planted missing-generation check belong to A71.
    const k = await isolatedKit('a79-ordering'); const { w, ms } = k;

    try {
      const v = await msPerson(k, T1, D1, { assign: true });
      await expectProof(w, v.person.id, 'entra_graph', 'initial proof');
      expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
      expect(await resolves(k, v.email)).toBe(true);
      // The older refresh: a sync whose domain read gets a positive answer, held before it reaches the server.
      const hold = await ms.hold(new RegExp(`^${T1} GET /v1\\.0/domains`));
      const older = runSync(w);
      let arrived = false;

      try {
        arrived = await hold.arrived(20_000);
        expect(arrived, 'the sync reads the tenant domains for its proof refresh').toBe(true);
        // The newer refresh fails: sign-in while Graph is down.
        await ms.tenant(T1, { mode: 'down' });
        expect((await signInMicrosoft(w, ms, v.identity)).person).toBeTruthy();
        await sleep(500);
        expect(await resolves(k, v.email), 'the newer failed refresh leaves no positive proof').toBe(false);
        await ms.tenant(T1, { mode: 'ok' });
      } finally { await hold.release(); }

      await older; await quiet(ms);
      expect(await resolves(k, v.email), 'the older success completing late does not restore the proof').toBe(false);
      // Progress: a new successful refresh establishes the proof again.
      expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
      expect(await resolves(k, v.email), 'a newer successful refresh restores eligibility').toBe(true);
    } finally { await k.stop(); }
  });
});

describe('A80 the scheduled sync refreshes unchanged and never-signed-in accounts', () => {
  it('A80_scheduled_runs_renew_on_success_leave_no_positive_proof_on_failure_and_interval_zero_schedules_nothing', { timeout: 300_000 }, async () => {
    const k = await isolatedKit('a80-schedule', { ENTRA_SYNC_INTERVAL_MINUTES: '0.05' }); const { w, ms } = k;

    try {
      const v = await msPerson(k, T1, D1, { assign: true });
      const n = msAccount(ms, w, T1, D1); await ms.tenant(T1, { users: [n.graphUser], assign: [n.oid] });
      const userOf = async (oid: string) => (await w.pool.query("SELECT user_id FROM accounts WHERE provider_id='entra' AND account_id=$1", [oid])).rows[0]?.user_id as string | undefined;
      let nId: string | undefined;

      for (let i = 0; i < 60 && !nId; i++) { await sleep(500); nId = await userOf(n.oid); }

      expect(nId, 'fixture: a scheduled run provisions the assigned account').toBeTruthy();
      const ids = [v.person.id, nId!];

      for (const id of ids) await expectProof(w, id, 'entra_graph', 'scheduled proof');

      for (const id of ids) await shiftProofs(w, id, '-2 hours');
      const aged = await Promise.all(ids.map((id) => proofClock(w, id)));
      const renewed = async () => (await Promise.all(ids.map((id) => proofClock(w, id)))).every((c, i) => (c ?? 0) > (aged[i] ?? Infinity));
      let ok = false;

      for (let i = 0; i < 40 && !ok; i++) { await sleep(500); ok = await renewed(); }

      expect(ok, 'a scheduled run renews both proofs from successful own-tenant reads').toBe(true);
      // Failed scheduled reads leave no current positive proof.
      await ms.tenant(T1, { mode: 'down' });
      const mark = await ms.mark();
      let attempted = false;

      for (let i = 0; i < 40 && !attempted; i++) { await sleep(500); attempted = (await ms.graphSince(mark, T1)).length > 0; }

      expect(attempted, 'fixture: a scheduled run tried Graph while it was down').toBe(true);
      await sleep(1000);
      // Shared while Graph is still down (a share never calls Graph), so no later successful run can interfere.
      const page = await epage(k, 'After failure');
      const wire = await shareEmails(k, w.as(k.mgr), page.id, [v.email, n.email], 'viewer');
      expect(wire.body.results, 'failed scheduled refresh: no positive proof').toEqual([MASKED(v.email), MASKED(n.email)]);
      await ms.tenant(T1, { mode: 'ok' });
    } finally { await k.stop(); }

    // Interval zero (the shared server): proof ages out, nothing is scheduled, and a share starts no refresh.
    const s = await ekit();
    const z = await msPerson(s, T1, D1);
    await expectProof(s.w, z.person.id, 'entra_graph', 'interval zero proof');
    await shiftProofs(s.w, z.person.id, '-25 hours');
    const mark = await s.ms.mark();
    expect(await resolves(s, z.email), 'aged out').toBe(false);
    await sleep(4000);
    expect(await s.ms.graphSince(mark), 'no scheduled run and no refresh from the share').toEqual([]);
    expect(await resolves(s, z.email)).toBe(false);
  });
});

describe('A81 the sign-in refresh runs after auth commit within a three-second budget', () => {
  it('A81_graph_reads_start_after_auth_commit_slow_or_throttled_graph_is_cut_at_the_budget_and_a_later_sync_proves', { timeout: 300_000 }, async () => {
    const shared = await ekit();
    // Hold authTransaction at COMMIT: a deferred trigger on the binding insert records the time and sleeps 1.5 s.
    const a = msAccount(shared.ms, shared.w, T3, D3); await shared.ms.tenant(T3, { users: [a.graphUser] });
    await shared.w.pool.query('CREATE TABLE IF NOT EXISTS sn_commit_marks (oid text, at timestamptz)');
    await shared.w.pool.query('CREATE TABLE IF NOT EXISTS sn_hold_oids (oid text)');
    await shared.w.pool.query('INSERT INTO sn_hold_oids VALUES ($1)', [a.oid]);
    await shared.w.pool.query("CREATE OR REPLACE FUNCTION sn_hold_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.account_id IN (SELECT oid FROM sn_hold_oids) THEN INSERT INTO sn_commit_marks VALUES (NEW.account_id, clock_timestamp()); PERFORM pg_sleep(1.5); END IF; RETURN NULL; END $$");
    await shared.w.pool.query('CREATE CONSTRAINT TRIGGER sn_hold_commit AFTER INSERT ON accounts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sn_hold_commit()');
    let signedIn;
    const mark = await shared.ms.mark();

    try { signedIn = await signInMicrosoft(shared.w, shared.ms, a.identity); await quiet(shared.ms); }
    finally {
      await shared.w.pool.query('DROP TRIGGER IF EXISTS sn_hold_commit ON accounts');
      await shared.w.pool.query('DROP FUNCTION IF EXISTS sn_hold_commit()');
    }

    const commitMark = (await shared.w.pool.query('SELECT at FROM sn_commit_marks WHERE oid=$1', [a.oid])).rows[0]?.at;
    await shared.w.pool.query('DROP TABLE IF EXISTS sn_commit_marks, sn_hold_oids');
    expect(signedIn?.person, 'sign-in succeeds').toBeTruthy();
    expect(commitMark, 'fixture: the binding insert reached COMMIT under the hold').toBeTruthy();
    const reads = await shared.ms.graphSince(mark, T3);
    expect(reads.length, 'the sign-in refresh reads Graph').toBeGreaterThan(0);
    const commitEnd = new Date(commitMark).getTime() + 1500;

    for (const r of reads) expect(r.at, `${r.path} starts after auth COMMIT (commit end ${commitEnd})`).toBeGreaterThanOrEqual(commitEnd - 300);
    await expectProof(shared.w, signedIn!.person!.id, 'entra_graph', 'a fast successful refresh publishes after commit');
    // Budget: slow and throttled Graph are cut at three seconds; no positive proof, no late publication; a later sync proves.
    const k = await isolatedKit('a81-budget'); const { w, ms } = k;

    try {
      for (const [mode, extra] of [['slow', { delayMs: 8000 }], ['throttle', { retryAfter: '30' }]] as const) {
        const u = msAccount(ms, w, T1, D1); await ms.tenant(T1, { users: [u.graphUser], assign: [u.oid] });
        await ms.tenant(T1, { mode, ...extra });
        const signed = await signInMicrosoft(w, ms, u.identity);
        expect(signed.person, `${mode}: sign-in still succeeds`).toBeTruthy();
        expect(signed.ms, `${mode}: sign-in returns within the 3 s refresh budget plus ordinary sign-in time`).toBeLessThan(6500);
        await sleep(mode === 'slow' ? 9000 : 1000);
        await ms.tenant(T1, { mode: 'ok' }); await quiet(ms);
        expect(await proofsOf(w, signed.person!.id), `${mode}: no positive proof, also after the late response`).toEqual([]);
        expect(await resolves(k, u.email), `${mode}: masked`).toBe(false);
        expect((await runSync(w)).body?.outcome).toBe('ok'); await quiet(ms);
        await expectProof(w, signed.person!.id, 'entra_graph', `${mode}: a later sync establishes the proof`);
        expect(await resolves(k, u.email), `${mode}: resolves after the sync`).toBe(true);
      }
    } finally { await k.stop(); }
  });
});
