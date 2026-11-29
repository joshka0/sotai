import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as authStore from './fixture.js';
import * as invites from './invites.js';
import { query } from './db/pool.js';

describe('invites.ts (round 9, real PG)', () => {
  let teardownSchema: () => Promise<void>;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });
  afterAll(async () => {
    await teardownSchema();
  });

  it('create -> list -> getByToken -> claim -> revoke', async () => {
    const admin = await authStore.createUser({ email: 'inviter@invites-test.local', name: 'Inviter', isAdmin: true });
    const space = await storage.createSpace(`Invite Lifecycle ${Date.now()}`, admin.id);

    const created = await invites.createInvite(
      { grants: [{ node: space.slug, role: 'editor' }], isAdmin: false, email: 'invitee@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
      admin.id,
      'http://fallback.test',
    );

    expect(created.createdBy).toBe('Inviter');
    expect(created.acceptedAt).toBeNull();
    expect(created.grants).toEqual([{ node: space.slug, role: 'editor' }]);
    expect(created.url).toMatch(/\/invite\/[0-9a-f]{32}$/); // 32 hex chars, matches randomBytes(16).toString('hex')

    const token = created.url.split('/invite/')[1];

    const all = await invites.listAllInvites('http://fallback.test');
    expect(all.map((i) => i.id)).toContain(created.id);

    const raw = await invites.getInviteByToken(token);
    expect(raw?.id).toBe(created.id);
    expect(invites.invalidReason(raw)).toBeUndefined(); // still valid

    const claimed = await invites.claimInviteForEmail(token, 'invitee@invites-test.local');
    expect(claimed?.id).toBe(created.id);
    expect(claimed?.grants).toEqual([{ node: space.slug, role: 'editor' }]);
    const afterClaim = await invites.getInviteByToken(token);
    expect(afterClaim?.acceptedAt).not.toBeNull();

    await invites.revokeInvite(created.id);
    const afterRevoke = await invites.getInviteByToken(token);
    expect(invites.invalidReason(afterRevoke)).toBe('revoked');
    expect(await invites.claimInviteForEmail(token, 'invitee@invites-test.local')).toBeUndefined(); // revoked -> can no longer be claimed
    expect(await invites.inviteExists(created.id)).toBe(false); // already revoked -> not returned again

    await deleteTestSpace(space.slug);
  });

  it('round 19: PUBLIC_URL (both a schemed and a schemeless value) wins over the request-origin fallback, normalized', async () => {
    const admin = await authStore.createUser({ email: 'pub-url@invites-test.local', name: 'PubUrl', isAdmin: true });
    const space = await storage.createSpace(`Invite PubUrl ${Date.now()}`, admin.id);

    const original = process.env.PUBLIC_URL;

    try {
      process.env.PUBLIC_URL = 'https://sotai.example.com';

      const created = await invites.createInvite(
        { grants: [{ node: space.slug, role: 'viewer' }], isAdmin: false, email: 'pub-url-invitee@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
        admin.id,
        'http://this-should-be-ignored.test',
      );

      expect(created.url.startsWith('https://sotai.example.com/invite/')).toBe(true);

      // Coolify's SERVICE_FQDN_APP shape (round 19 prod bug): schemeless, must become https://.
      process.env.PUBLIC_URL = 'sotai.example.com';

      const createdSchemeless = await invites.createInvite(
        { grants: [{ node: space.slug, role: 'viewer' }], isAdmin: false, email: 'pub-url-invitee@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
        admin.id,
        'http://this-should-be-ignored.test',
      );

      expect(createdSchemeless.url).toMatch(/^https:\/\/sotai\.example\.com\/invite\//);

      delete process.env.PUBLIC_URL;

      const createdFallback = await invites.createInvite(
        { grants: [{ node: space.slug, role: 'viewer' }], isAdmin: false, email: 'pub-url-invitee@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
        admin.id,
        'http://fallback-used.test',
      );

      expect(createdFallback.url.startsWith('http://fallback-used.test/invite/')).toBe(true);
    } finally {
      if (original === undefined) delete process.env.PUBLIC_URL;
      else process.env.PUBLIC_URL = original;
    }

    await deleteTestSpace(space.slug);
  });

  it('invalidReason: not_found, expired, exhausted, and the valid case', async () => {
    const admin = await authStore.createUser({ email: 'reasons@invites-test.local', name: 'Reasons', isAdmin: true });
    const space = await storage.createSpace(`Invite Reasons ${Date.now()}`, admin.id);

    expect(invites.invalidReason(undefined)).toBe('not_found');

    // Exhausted: claimed once already (an invitation is used once).
    const exhausted = await invites.createInvite({ grants: [], isAdmin: false, email: 'exhausted@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }, admin.id, 'http://fallback.test');
    const exhaustedToken = exhausted.url.split('/invite/')[1];
    expect(await invites.claimInviteForEmail(exhaustedToken, 'exhausted@invites-test.local')).toBeDefined();
    const exhaustedRaw = await invites.getInviteByToken(exhaustedToken);
    expect(invites.invalidReason(exhaustedRaw)).toBe('exhausted');
    expect(await invites.claimInviteForEmail(exhaustedToken, 'exhausted@invites-test.local')).toBeUndefined();

    // Expired: backdate expires_at directly (the public API refuses a past expiresAt).
    const expiring = await invites.createInvite({ grants: [], isAdmin: false, email: 'expiring@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }, admin.id, 'http://fallback.test');
    const expiringToken = expiring.url.split('/invite/')[1];
    await query('UPDATE invites SET expires_at = now() - interval \'1 day\' WHERE id = $1', [expiring.id]);
    expect(invites.invalidReason(await invites.getInviteByToken(expiringToken))).toBe('expired');
    expect(await invites.claimInviteForEmail(expiringToken, 'expiring@invites-test.local')).toBeUndefined(); // the atomic claim re-checks expiry too, not just invalidReason

    await deleteTestSpace(space.slug);
  });

  it('a pinned email is carried through on the invite row (route-level match/mismatch is tested via curl smoke)', async () => {
    const admin = await authStore.createUser({ email: 'pin@invites-test.local', name: 'Pin', isAdmin: true });

    const created = await invites.createInvite(
      { grants: [], isAdmin: false, email: 'pinned@example.com', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
      admin.id,
      'http://fallback.test',
    );

    expect(created.email).toBe('pinned@example.com');
    const raw = await invites.getInviteByToken(created.url.split('/invite/')[1]);
    expect(raw?.email).toBe('pinned@example.com');
  });

  it('CONCURRENCY GUARD: two parallel claims on one invitation -- exactly one wins', async () => {
    const admin = await authStore.createUser({ email: 'race@invites-test.local', name: 'Race', isAdmin: true });
    const created = await invites.createInvite({ grants: [], isAdmin: false, email: 'race-invitee@invites-test.local', expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }, admin.id, 'http://fallback.test');
    const token = created.url.split('/invite/')[1];

    // Fire both claims genuinely concurrently (no await between them) -- this is
    // exactly what two browsers racing to accept the same link produces at the
    // DB layer: two UPDATE statements against the same row, resolved by
    // Postgres's normal row-level locking, not by anything in application code.
    const [a, b] = await Promise.all([invites.claimInviteForEmail(token, 'race-invitee@invites-test.local'), invites.claimInviteForEmail(token, 'race-invitee@invites-test.local')]);
    const results = [a, b];
    const wins = results.filter((r) => r !== undefined);
    const losses = results.filter((r) => r === undefined);
    expect(wins.length).toBe(1);
    expect(losses.length).toBe(1);

    // The row is used, and the second claim found nothing to claim.
    const final = await invites.getInviteByToken(token);
    expect(final?.acceptedAt).not.toBeNull();
  });

});
