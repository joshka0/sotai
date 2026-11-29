/**
 * MT44: a transfer operation resolves its request credential before it enters
 * the authorization queue. Better Auth records each token use with a row
 * write; under admission that row lock would stall every other request with
 * the same token, on every replica, until the publication commits. Real PG.
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/** A well-formed id that names no session. */
const MISSING = 'missing-upload-0000000000';

const admission = vi.hoisted(() => ({ depth: 0 }));

vi.mock('../authorization/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../authorization/store.js')>();

  return {
    ...actual,
    transaction: async <A>(work: () => Promise<A>): Promise<A> => actual.transaction(async () => {
      admission.depth++;

      try { return await work(); } finally { admission.depth--; }
    }),
  };
});

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { beginUpload, cancelUpload, getUpload, writeChunk } = await import('./operations.js');

const { completeUpload } = await import('./complete.js');

type Caller = import('./session.js').TransferCaller;

describe('transfer credential resolution (MT44)', () => {
  let teardown: () => Promise<void>;
  let caller: Caller;
  const underAdmission: boolean[] = [];

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const user = await fixture.createUser({ email: `mt44-cred-${Date.now()}@test.local`, name: 'MT44 Caller', isAdmin: false });
    caller = {
      kind: 'session', id: 'transfer-test',
      reauthenticate: async () => {
        underAdmission.push(admission.depth > 0);

        return { user, kind: 'session', scopes: ['read', 'write'], credentialId: 'transfer-test' };
      },
      // The read-only re-check under admission; credential.test.ts covers it.
      revalidate: async () => true,
    };
  });
  afterAll(async () => teardown());

  it.each([
    ['begin', () => beginUpload(caller, { space: 'no-such-space', pageId: 'P1', filename: 'a.bin', size: 1, sha256: '0'.repeat(64), retryKey: randomBytes(24).toString('base64url') })],
    ['write', () => writeChunk(caller, MISSING, 0, 'AA==')],
    ['get', () => getUpload(caller, MISSING)],
    ['cancel', () => cancelUpload(caller, MISSING)],
    ['complete', () => completeUpload(caller, MISSING)],
  ])('%s resolves the credential outside the queue', async (_name, run) => {
    underAdmission.length = 0;
    await run().catch(() => undefined);
    expect(underAdmission.length).toBeGreaterThan(0);
    expect(underAdmission).not.toContain(true);
  });
});
