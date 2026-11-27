/**
 * Entra delegated admission (issue #17), J14: asset transfer reauthentication and revalidation.
 * One test group per item of docs/design/entra-delegated-admission-FAILURE-LIST.md,
 * written from that list by an author who did not write the product change.
 * Real PostgreSQL, the real credential resolution and a fake Entra.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { beginUpload, getUpload } from '../assetTransfer/operations.js';
import { TransferError, transferCaller, type TransferCaller } from '../assetTransfer/session.js';
import { HttpError } from '../errors.js';
import * as fixture from '../fixture.js';
import { advanceClock, KEY_SET_CACHE_SECONDS } from '../../e2e/jwks-lock/fakeEntra.js';
import { admissionServer, agentKey, bearer, resolved, seconds, sql, unlinkAccount, BEYOND_TOLERANCE_SECONDS } from '../../e2e/jwks-lock/admissionServer.js';
import type { Identity } from './identity.js';
import { runWithWriteCredential } from './writeCredential.js';

vi.setConfig({ testTimeout: 30_000 });

let s: Awaited<ReturnType<typeof admissionServer>>;

beforeAll(async () => { s = await admissionServer(); }, 120_000);
afterEach(async () => { await s.reset(); });
afterAll(async () => { await s?.close(); });

// ---- J14

/**
 * A transfer operation of an MCP request with `headers`: the route resolves the credential, the operation
 * resolves it again before its queue (`reauthenticate`) and revalidates inside it. `afterReauthentication`
 * runs between the two.
 */
async function transfer<A>(headers: Record<string, string>, operation: (caller: TransferCaller) => Promise<A>, afterReauthentication: () => Promise<void> = async () => {}, claimed?: { kind: Identity['kind']; id: string }): Promise<A | string> {
  return runWithWriteCredential(undefined, headers, async () => {
    const identity = await resolved(headers);
    const caller = transferCaller(headers, claimed?.kind ?? identity.kind, claimed?.id ?? identity.credentialId);

    const reauthenticate = async () => {
      const again = await caller.reauthenticate();
      await afterReauthentication();

      return again;
    };

    return operation({ ...caller, reauthenticate }).catch((cause: unknown) => {
      if (cause instanceof TransferError) return cause.code;

      // The common admission refuses with 401; the transfer tools report that as permission_denied (server/mcp/assetTransfer.ts).
      if (cause instanceof HttpError && cause.status === 401) return 'permission_denied';
      throw cause;
    });
  });
}

async function target(): Promise<{ space: string; pageId: string; filename: string; size: number; sha256: string }> {
  const page = await fixture.createPage({ space: s.space, parentPath: '', kind: 'doc', title: `J14 ${randomUUID()}` });

  return { space: s.space, pageId: page.id, filename: 'j14.txt', size: 1, sha256: '0'.repeat(64) };
}

const retryKey = () => randomBytes(24).toString('base64url');

test('J14 an asset transfer carries the verified result of its reauthentication to the revalidation in the queue', async () => {
  const world = s.entra.world(), person = await s.person(), manifest = await target();
  let mark = 0;

  const begun = await transfer(bearer(s.entra.token(world, person.oid)), (caller) => beginUpload(caller, { ...manifest, retryKey: retryKey() }), async () => {
    advanceClock(KEY_SET_CACHE_SECONDS + 1);
    s.entra.unavailable(world.keysPath);
    s.entra.unavailable(world.discoveryPath);
    mark = s.entra.mark();
  });

  expect(begun).toMatchObject({ state: 'receiving' });
  expect(await s.entra.since(mark), 'Entra requests during the revalidation').toEqual([]);
});

test.each(['the account mapping is deleted after reauthentication', 'the token expires after reauthentication', 'the token has only read scope', 'the caller claims the credential of another app', 'the caller claims another credential kind'] as const)('J14 an asset transfer is refused when %s', async (reason) => {
  const world = s.entra.world(), person = await s.person(), manifest = await target();
  const scp = reason === 'the token has only read scope' ? 'Sotai.Read' : 'Sotai.Write';
  const headers = bearer(s.entra.token(world, person.oid, { exp: seconds() + 60, scp }));

  const changes = {
    'the account mapping is deleted after reauthentication': async () => { await unlinkAccount(person); },
    'the token expires after reauthentication': async () => advanceClock(60 + BEYOND_TOLERANCE_SECONDS),
    'the token has only read scope': async () => {},
    'the caller claims the credential of another app': async () => {},
    'the caller claims another credential kind': async () => {},
  };

  const claims = {
    'the account mapping is deleted after reauthentication': undefined,
    'the token expires after reauthentication': undefined,
    'the token has only read scope': undefined,
    'the caller claims the credential of another app': { kind: 'entraDelegated', id: agentKey(world, person, randomUUID()) },
    'the caller claims another credential kind': { kind: 'personalToken', id: agentKey(world, person) },
  } as const;

  expect(await transfer(headers, (caller) => beginUpload(caller, { ...manifest, retryKey: retryKey() }), changes[reason], claims[reason])).toBe('permission_denied');
  expect((await sql('SELECT upload_id FROM asset_upload_sessions WHERE user_id = $1', [person.user.id])).rows).toEqual([]);
});

test('J14 an upload belongs to its owner and credential: another person and another app do not find it, another token of the same app and person does', async () => {
  const world = s.entra.world(), person = await s.person(), other = await s.person(), otherApp = randomUUID(), manifest = await target();
  s.entra.configure(world, { ENTRA_DELEGATED_CLIENT_IDS: `${world.caller},${otherApp}` });
  const begun = await transfer(bearer(s.entra.token(world, person.oid)), (caller) => beginUpload(caller, { ...manifest, retryKey: retryKey() }));
  expect(begun).toMatchObject({ state: 'receiving' });
  const uploadId = (await sql('SELECT upload_id FROM asset_upload_sessions WHERE user_id = $1', [person.user.id])).rows.map((row: { upload_id: string }) => row.upload_id)[0];
  const read = (token: string) => transfer(bearer(token), (caller) => getUpload(caller, uploadId));
  expect(await read(s.entra.token(world, other.oid))).toBe('upload_not_found');
  expect(await read(s.entra.token(world, person.oid, { azp: otherApp }))).toBe('upload_not_found');
  expect(await read(s.entra.token(world, person.oid))).toMatchObject({ uploadId, state: 'receiving' });
});
