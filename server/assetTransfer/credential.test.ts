/**
 * MT11: a transfer operation resolves its credential before admission, then
 * re-checks the raw credential read-only inside its transaction. A personal
 * access token or an MCP OAuth access token that expires, is revoked or loses
 * its write scope in between refuses the operation; a completion publishes
 * nothing. Real PG, real token rows.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeEntra, APP_ID, ISSUER, SECRET, TENANT } from '../../e2e/entra/fakeEntra.js';
import { setUpTestSchema } from '../db/testSchema.js';
import { getPool } from '../db/pool.js';
import * as fixture from '../fixture.js';
import { authConfig, __resetAuthConfigForTests } from '../auth/config.js';
import { MCP_ACCESS_TOKEN_PREFIX } from '../auth/betterAuth.js';
import { createPersonalToken } from '../auth/tokens.js';
import { resolveIdentity } from '../auth/identity.js';
import { TRANSFER_CHUNK_BYTES } from './limits.js';
import { beginUpload, cancelUpload, getUpload, writeChunk } from './operations.js';
import { completeUpload } from './complete.js';
import { transferCaller, type TransferCaller } from './session.js';

const hashed = (value: string) => createHash('sha256').update(value).digest('base64url');

const sql = (text: string, values: unknown[] = []) => getPool().query(text, values);

interface Credential { caller: TransferCaller; revoke: () => Promise<unknown>; expire: () => Promise<unknown>; narrow: () => Promise<unknown> }

describe('transfer credential under admission (MT11)', () => {
  let teardown: () => Promise<void>;
  let userId: string;
  let space: string;
  let pageId: string;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const user = await fixture.createUser({ email: `mt11-${Date.now()}@test.local`, name: 'MT11 Caller', isAdmin: false });
    userId = user.id;
    space = (await fixture.createSpace(`MT11 ${Date.now()}`, user.id)).slug;
    pageId = (await fixture.createPage({ space, parentPath: '', kind: 'doc', title: 'Target' })).id;
  }, 30_000);
  afterAll(async () => teardown());
  // At most two active sessions per user: each case starts from none.
  afterEach(async () => { await sql('DELETE FROM asset_upload_sessions WHERE user_id = $1', [userId]); });

  async function personalToken(): Promise<Credential> {
    const created = await createPersonalToken(userId, `mt11 ${randomUUID()}`, ['read', 'write']);
    const headers = { authorization: `Bearer ${created.token}` };
    const identity = (await resolveIdentity(headers, 'mcp'))!;

    return {
      caller: transferCaller(headers, identity.kind, identity.credentialId),
      revoke: () => sql('DELETE FROM api_keys WHERE id = $1', [identity.credentialId]),
      expire: () => sql("UPDATE api_keys SET expires_at = now() - interval '1 second' WHERE id = $1", [identity.credentialId]),
      narrow: () => sql(`UPDATE api_keys SET metadata = '{"scopes":["read"]}' WHERE id = $1`, [identity.credentialId]),
    };
  }

  async function oauthToken(): Promise<Credential> {
    const clientId = `mt11-${randomUUID()}`;
    const raw = randomBytes(32).toString('base64url');
    await sql('INSERT INTO oauth_clients (client_id, name, scopes, redirect_uris, created_at, updated_at) VALUES ($1, $2, $3, $4, now(), now())', [clientId, 'MT11 client', JSON.stringify(['read', 'write']), JSON.stringify(['https://client.example/callback'])]);
    await sql('INSERT INTO oauth_consents (client_id, user_id, scopes, created_at, updated_at) VALUES ($1, $2, $3, now(), now())', [clientId, userId, JSON.stringify(['read', 'write'])]);
    await sql(`INSERT INTO oauth_access_tokens (token, client_id, user_id, resources, expires_at, created_at, scopes)
      VALUES ($1, $2, $3, $4, now() + interval '1 hour', now(), $5)`, [hashed(raw), clientId, userId, JSON.stringify([authConfig().mcpResource]), JSON.stringify(['read', 'write'])]);
    const headers = { authorization: `Bearer ${MCP_ACCESS_TOKEN_PREFIX}${raw}` };
    const identity = (await resolveIdentity(headers, 'mcp'))!;

    return {
      caller: transferCaller(headers, identity.kind, identity.credentialId),
      // The provider's /oauth2/revoke deletes the token row; the connection and its agent stay.
      revoke: () => sql('DELETE FROM oauth_access_tokens WHERE token = $1', [hashed(raw)]),
      expire: () => sql("UPDATE oauth_access_tokens SET expires_at = now() - interval '1 second' WHERE token = $1", [hashed(raw)]),
      narrow: () => sql(`UPDATE oauth_access_tokens SET scopes = '["read"]' WHERE token = $1`, [hashed(raw)]),
    };
  }

  /** The caller, with `change` applied right after the next credential resolution: after the precheck, before admission. */
  function changedAfterResolution(caller: TransferCaller, change: () => Promise<unknown>): TransferCaller {
    let armed = true;

    return { ...caller, reauthenticate: async () => {
      const identity = await caller.reauthenticate();

      if (armed) { armed = false; await change(); }

      return identity;
    } };
  }

  async function readyUpload(caller: TransferCaller): Promise<string> {
    const bytes = Buffer.from(`mt11 ${randomUUID()}`);
    const begun = await beginUpload(caller, { space, pageId, filename: 'mt11.txt', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), retryKey: randomBytes(24).toString('base64url') });
    const uploadId = String(begun.uploadId);
    await writeChunk(caller, uploadId, 0, bytes.toString('base64'));
    expect(bytes.length).toBeLessThan(TRANSFER_CHUNK_BYTES);

    return uploadId;
  }

  const stateOf = async (uploadId: string) => (await sql('SELECT state FROM asset_upload_sessions WHERE upload_id = $1', [uploadId])).rows[0]?.state;
  const refusal = (promise: Promise<unknown>) => promise.then(() => 'accepted', (error: { code?: string }) => error.code ?? String(error));

  it('starts an upload for an Entra delegated caller and records its credential kind (ADR 0029)', async () => {
    const fake = new FakeEntra();
    const clientId = randomUUID();
    const oid = randomUUID();
    await sql("INSERT INTO accounts (account_id, provider_id, user_id, updated_at) VALUES ($1, 'entra', $2, now())", [oid, userId]);
    vi.stubEnv('ENTRA_TENANT_ID', TENANT);
    vi.stubEnv('ENTRA_CLIENT_ID', APP_ID);
    vi.stubEnv('ENTRA_CLIENT_SECRET', SECRET);
    vi.stubEnv('ENTRA_ISSUER', ISSUER);
    vi.stubEnv('ENTRA_DELEGATED_CLIENT_IDS', clientId);
    __resetAuthConfigForTests();

    try {
      await fake.listen();
      const headers = { authorization: `Bearer ${fake.accessToken({ oid, azp: clientId, scp: 'Sotai.Write' })}` };
      const identity = await resolveIdentity(headers, 'mcp');
      expect(identity?.kind).toBe('entraDelegated');

      if (!identity) throw new Error('the delegated token did not resolve');
      const begun = await beginUpload(transferCaller(headers, identity.kind, identity.credentialId), {
        space, pageId, filename: 'delegated.txt', size: 1, sha256: '0'.repeat(64), retryKey: randomBytes(24).toString('base64url'),
      });
      expect(begun.state).toBe('receiving');
      const stored = await sql('SELECT user_id, credential_kind, credential_id FROM asset_upload_sessions WHERE upload_id = $1', [begun.uploadId]);
      expect(stored.rows).toEqual([{ user_id: userId, credential_kind: 'entraDelegated', credential_id: `entra:${clientId}:${userId}` }]);
    } finally {
      await fake.close();
      vi.unstubAllEnvs();
      __resetAuthConfigForTests();
    }
  });

  it.each([
    ['personal token', 'revoke'], ['personal token', 'expire'], ['personal token', 'narrow'],
    ['OAuth token', 'revoke'], ['OAuth token', 'expire'], ['OAuth token', 'narrow'],
  ] as const)('a completion publishes nothing when the %s is changed by %s before admission', async (kind, change) => {
    const credential = kind === 'OAuth token' ? await oauthToken() : await personalToken();
    const uploadId = await readyUpload(credential.caller);
    expect(await refusal(completeUpload(changedAfterResolution(credential.caller, credential[change]), uploadId))).toBe('permission_denied');
    expect(await stateOf(uploadId)).toBe('ready');
  });

  it.each(['begin', 'write', 'get', 'cancel'] as const)('%s refuses a personal token that expired before admission', async (operation) => {
    const credential = await personalToken();
    const uploadId = await readyUpload(credential.caller);
    const caller = changedAfterResolution(credential.caller, credential.expire);

    const run = {
      begin: () => beginUpload(caller, { space, pageId, filename: 'b.txt', size: 1, sha256: '0'.repeat(64), retryKey: randomBytes(24).toString('base64url') }),
      write: () => writeChunk(caller, uploadId, 0, Buffer.from('x').toString('base64')),
      get: () => getUpload(caller, uploadId),
      cancel: () => cancelUpload(caller, uploadId),
    }[operation];

    expect(await refusal(run())).toBe('permission_denied');
  });
});
