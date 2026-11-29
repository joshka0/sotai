// Verified-email resolution, part 3 (A59, A60, A76, A77): password accounts resolve from pinned-invite provenance only,
// recorded at admission or backfilled at startup from the FirstSignIn invitation event and the matching accepted invite.
// A backfill run is a restart: another server on the same database. Deleting a proof row simulates an account admitted
// before the fix; it never adds trust. The invite rows a case edits are rows the product wrote at admission.
import { beforeEach, describe, it } from 'vitest';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { PASSWORD, type Person, type World } from './world.ts';
import {
  MASKED, baseline, ekit, entryOf, epage, expect, expectProof, forgetProofs, grantEvents, proofsOf, rawAccount, resolves, restart,
  shareEmails, waitProof, type EKit,
} from './entraWorld.ts';

beforeEach(async () => { await baseline((await ekit()).ms); });

/** The invite row the product wrote when this person was admitted. */
const inviteOf = async (w: World, email: string) => (await w.pool.query('SELECT * FROM invites WHERE lower(email)=lower($1)', [email])).rows[0];

/** The FirstSignIn kernel event of a user, with its invitation. */
const firstSignIn = async (w: World, userId: string) => {
  const nat = await w.nat('user', userId);

  return (await w.pool.query("SELECT record FROM authorization_log WHERE record->>'$'='Event' AND record->'command'->>'$'='FirstSignIn' AND (record->'command'->>'user')::bigint=$1", [nat])).rows[0]?.record;
};

/** A person admitted by an invitation that `inviter` (an instance administrator) created. */
async function invitedBy(w: World, inviter: Person, label: string): Promise<Person> {
  const email = `${w.unique(label.toLowerCase())}@example.com`;
  const inv = w.ok(await w.http('/api/invites', 'POST', { email, grants: [] }, w.as(inviter)), 'invite');
  const token = new URL(inv.url, w.base).pathname.split('/').at(-1);
  const res = await fetch(new URL(`/api/invite/${token}/accept`, w.base), { method: 'POST', headers: { Origin: w.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name: label, password: PASSWORD }) });

  if (!res.ok) throw new Error(`fixture accept: HTTP ${res.status}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const state = w.ok(await w.http('/api/auth/state', 'GET', undefined, { cookie }), 'state');

  return { id: state.user.id, email, name: label, username: '', cookie };
}

/** A username for the person, set by the administrator, so the username control can run. */
async function withUsername(w: World, p: Person): Promise<string> {
  const username = w.unique('u').toLowerCase();
  w.ok(await w.http(`/api/users/${p.id}`, 'PATCH', { username }, w.as(w.admin)), 'username');

  return username;
}

/** Restarts once (startup backfill) and waits until the positive control's pinned proof is back. */
async function backfill(k: EKit, label: string, control: Person): Promise<void> {
  const x = await restart(k, label);

  try { expect(await waitProof(k.w, control.id, 'pinned_invite', 20_000), `${label}: the eligible control is backfilled at startup`).toBeTruthy(); }
  finally { await x.stop(); }
}

describe('A59 only an inviter-pinned exact-email admission establishes a password account', () => {
  it('A59_pinned_invite_resolves_while_bootstrap_raw_and_flagged_accounts_do_not_and_admission_policy_is_unchanged', { timeout: 120_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const p = await w.person('Pinned');
    await expectProof(w, p.id, 'pinned_invite', 'pinned admission');
    expect(await resolves(k, p.email), 'pinned password account resolves').toBe(true);
    expect(await resolves(k, p.email.toUpperCase()), 'case-insensitive').toBe(true);
    // Bootstrap admission and a raw account: no provenance, also with trust flags set by the caller or in the row.
    const raw = `raw.${w.unique('')}@example.com`; const rawId = await rawAccount(w, raw);
    await w.http(`/api/users/${w.admin.id}`, 'PATCH', { emailVerified: true }, w.as(w.admin));
    await w.pool.query('UPDATE users SET email_verified=true WHERE id = ANY($1::uuid[])', [[w.admin.id, rawId]]);
    expect(await proofsOf(w, w.admin.id), 'bootstrap: no provenance').toEqual([]);
    const page = await epage(k, 'Flags');
    const wire = await shareEmails(k, w.as(k.mgr), page.id, [BOOTSTRAP_EMAIL, raw], 'viewer');
    expect(wire.body.results).toEqual([MASKED(BOOTSTRAP_EMAIL), MASKED(raw)]);
    // Admission policy is unchanged: an unpinned invitation row admits nobody, and sign-up without an invitation is refused.
    const token = w.unique('unpinned').padEnd(32, '0');
    await w.pool.query("INSERT INTO invites (token, created_by, email, expires_at) VALUES ($1, $2, '', now() + interval '1 day')", [token, w.admin.id]);
    const stranger = `stranger.${w.unique('')}@example.com`;
    const accept = await fetch(new URL(`/api/invite/${token}/accept`, w.base), { method: 'POST', headers: { Origin: w.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: stranger, name: 'Stranger', password: PASSWORD }) });
    expect(accept.ok, 'an unpinned invitation admits nobody').toBe(false);
    const signup = await fetch(new URL('/api/auth/sign-up/email', w.base), { method: 'POST', headers: { Origin: w.base, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: stranger, name: 'Stranger', password: PASSWORD, emailVerified: true }) });
    expect(signup.ok, 'sign-up without an invitation is refused').toBe(false);
    expect((await w.pool.query('SELECT count(*)::int AS n FROM users WHERE lower(email)=lower($1)', [stranger])).rows[0].n).toBe(0);
  });
});

describe('A60 historical provenance uses only the approved join', () => {
  it('A60_backfill_needs_this_users_first_sign_in_event_and_an_accepted_pinned_invite_with_the_same_inviter_and_email', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const eligible = await w.person('Eligible'); const noInvite = await w.person('No invite'); const similar = await w.person('Similar');

    for (const p of [eligible, noInvite, similar]) {
      expect((await firstSignIn(w, p.id))?.command?.invitation?.$, 'fixture: an invitation FirstSignIn event exists').toBe('Some');
      await forgetProofs(w, p.id);
    }

    // No invite row of its own; a trusted-looking flag and another user's accepted pinned invite from the same inviter exist.
    await w.pool.query('DELETE FROM invites WHERE id=$1', [(await inviteOf(w, noInvite.email)).id]);
    await w.pool.query('UPDATE users SET email_verified=true WHERE id=$1', [noInvite.id]);
    // The invite row pins a similar, not the exact, address.
    const [local, domain] = similar.email.split('@');
    await w.pool.query('UPDATE invites SET email=$2 WHERE id=$1', [(await inviteOf(w, similar.email)).id, `${local}x@${domain}`]);
    await backfill(k, 'a60-backfill', eligible);
    expect(await resolves(k, eligible.email), 'the approved join backfills').toBe(true);
    const page = await epage(k, 'Join');
    const wire = await shareEmails(k, w.as(k.mgr), page.id, [noInvite.email, similar.email], 'viewer');
    expect(wire.body.results).toEqual([MASKED(noInvite.email), MASKED(similar.email)]);
  });
});

describe('A76 eligible post-migration password history is backfilled', () => {
  it('A76_first_sign_in_event_plus_accepted_pinned_invite_backfills_once_case_insensitively_and_survives_later_revocation', { timeout: 180_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const p = await w.person('Historic');
    await forgetProofs(w, p.id);
    // Later expiry and revocation of the already accepted invitation do not erase the historical pin.
    const inv = await inviteOf(w, p.email);
    expect(inv.accepted_at, 'fixture: the invitation was accepted').toBeTruthy();
    await w.pool.query("UPDATE invites SET revoked_at=now(), expires_at=now() - interval '1 day' WHERE id=$1", [inv.id]);
    const events = await grantEvents(w); const sequence = await w.logSequence();
    await backfill(k, 'a76-backfill-1', p);
    const rows = (await proofsOf(w, p.id)).filter((r) => r.includes('pinned_invite'));
    expect(rows, 'one pinned provenance row').toHaveLength(1);
    expect(rows[0], 'the backfill records the matching accepted invite').toContain(inv.id);
    await backfill(k, 'a76-backfill-2', p);
    expect((await proofsOf(w, p.id)).filter((r) => r.includes('pinned_invite')), 'idempotent: no duplicate').toEqual(rows);
    expect(await grantEvents(w), 'the backfill emits no Grant or Revoke').toBe(events);
    expect((await w.pool.query("SELECT count(*)::int AS n FROM authorization_log WHERE sequence > $1 AND record->>'$'='Event'", [sequence])).rows[0].n, 'the backfill changes no kernel log').toBe(0);
    expect(await resolves(k, p.email.toUpperCase()), 'case-insensitive exact email resolves').toBe(true);
  });
});

describe('A77 Genesis and unmatched history are not backfilled', () => {
  it('A77_genesis_wrong_inviter_similar_unaccepted_unpinned_missing_and_inviter_removed_histories_stay_username_only', { timeout: 240_000 }, async () => {
    const k = await ekit(); const { w } = k;
    const control = await w.person('Control');
    const otherAdmin = await w.person('Other admin', { admin: true });
    const remover = await w.person('Removed inviter', { admin: true });
    const wrongInviter = await w.person('Wrong inviter'); const similar = await w.person('Similar'); const unaccepted = await w.person('Unaccepted');
    const unpinned = await w.person('Unpinned'); const missing = await w.person('Missing');
    const orphan = await invitedBy(w, remover, 'Orphan');
    const variants = [wrongInviter, similar, unaccepted, unpinned, missing, orphan];

    for (const p of [control, ...variants]) await forgetProofs(w, p.id);
    await w.pool.query('UPDATE invites SET created_by=$2 WHERE id=$1', [(await inviteOf(w, wrongInviter.email)).id, otherAdmin.id]);
    const [local, domain] = similar.email.split('@');
    await w.pool.query('UPDATE invites SET email=$2 WHERE id=$1', [(await inviteOf(w, similar.email)).id, `${local}.x@${domain}`]);
    await w.pool.query('UPDATE invites SET accepted_at=NULL WHERE id=$1', [(await inviteOf(w, unaccepted.email)).id]);
    await w.pool.query("UPDATE invites SET email='' WHERE id=$1", [(await inviteOf(w, unpinned.email)).id]);
    await w.pool.query('DELETE FROM invites WHERE id=$1', [(await inviteOf(w, missing.email)).id]);
    // Current flags cannot repair missing history.
    await w.pool.query('UPDATE users SET email_verified=true WHERE id=$1', [missing.id]);
    w.ok(await w.http(`/api/users/${missing.id}`, 'PATCH', { isAdmin: true }, w.as(w.admin)), 'promote');
    // The inviter is removed: the product deletes the invites that person created.
    expect((await w.http(`/api/users/${remover.id}`, 'DELETE', {}, w.as(w.admin))).status).toBeLessThan(300);
    expect(await inviteOf(w, orphan.email), 'fixture: the orphan invite row is gone with its inviter').toBeUndefined();
    await backfill(k, 'a77-backfill', control);
    const page = await epage(k, 'Unmatched');
    const emails = [BOOTSTRAP_EMAIL, ...variants.map((p) => p.email)];
    const wire = await shareEmails(k, w.as(k.mgr), page.id, emails, 'viewer');
    expect(wire.body.results, 'every unmatched history is masked').toEqual(emails.map(MASKED));

    for (const p of variants) {
      const username = await withUsername(w, p);
      const byName = await w.share(w.as(k.mgr), { node: { id: page.id }, people: [{ username }], role: 'viewer' });
      expect(entryOf(byName), `${p.name}: username control`).toEqual({ person: { username }, status: 'granted' });
    }

    expect(await resolves(k, control.email), 'the eligible control resolves').toBe(true);
  });
});
