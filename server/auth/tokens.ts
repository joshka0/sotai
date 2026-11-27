import { withPersonalDataWrite } from './personalData.js';
/**
 * Personal access tokens (`sotai_pat_…`) on Better Auth's API key plugin.
 * Sotai's /api/me/tokens routes are the only HTTP surface (the plugin's own
 * /api/auth/api-key/* routes are disabled in betterAuth.ts). A token carries
 * its scopes (`read`, `write`) in the key's metadata; the key itself is stored
 * hashed and is shown once, at creation.
 */
import { defaultKeyHasher } from '@better-auth/api-key';
import { z } from 'zod';
import { apiTokenScopeSchema, type ApiTokenInfo, type ApiTokenScope, type CreatedApiToken, type User } from '../../shared/contracts.js';
import { forbidden } from '../errors.js';
import { getAuth } from './betterAuth.js';
import { findUserById, isSystemUserId } from './store.js';
import { queryOne } from '../db/pool.js';
import * as authorization from '../authorization/store.js';

const metadataSchema = z.object({ scopes: z.array(apiTokenScopeSchema).min(1) });

interface StoredApiKey {
  id: string;
  name: string | null;
  referenceId: string;
  metadata: string | null;
  createdAt: Date;
  lastRequest: Date | null;
  enabled: boolean | null;
}

function parseScopes(metadata: unknown): ApiTokenScope[] | null {
  let value = metadata;

  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }

  const parsed = metadataSchema.safeParse(value);

  return parsed.success ? [...new Set(parsed.data.scopes)] : null;
}

function toInfo(row: StoredApiKey): ApiTokenInfo {
  return {
    id: row.id,
    name: row.name ?? '',
    scopes: parseScopes(row.metadata) ?? [],
    createdAt: new Date(row.createdAt).toISOString(),
    lastUsedAt: row.lastRequest ? new Date(row.lastRequest).toISOString() : null,
  };
}

/** Creates a token for `userId`. The plaintext token is in the result only. */
export async function createPersonalToken(userId: string, name: string, scopes: ApiTokenScope[]): Promise<CreatedApiToken> {
  return authorization.transaction(() => withPersonalDataWrite(userId, async () => {
    const nat = await authorization.fresh('agent');
    await authorization.apply({ $: 'Person', id: await authorization.id('user', userId) }, { $: 'CreateAgent', maximum: scopes.includes('write') ? 3 : 1, scopes: { $: 'None' } });
    const created = await createCredential(userId, name, scopes);
    await authorization.bind('agent', created.id, nat);

    return created;
  }));
}

export async function createCredential(userId: string, name: string, scopes: ApiTokenScope[] = ['read', 'write']): Promise<CreatedApiToken> {
  if (await isSystemUserId(userId)) throw forbidden('a system account cannot hold API tokens');

  const created = await getAuth().api.createApiKey({
    body: { userId, name: name.trim(), metadata: { scopes: [...new Set(scopes)] } },
  });

  return {
    id: created.id,
    name: created.name ?? name.trim(),
    scopes: [...new Set(scopes)],
    createdAt: new Date(created.createdAt).toISOString(),
    lastUsedAt: null,
    token: created.key,
  };
}

export async function listPersonalTokens(userId: string): Promise<ApiTokenInfo[]> {
  const { adapter } = await getAuth().$context;

  const rows = await adapter.findMany<StoredApiKey>({
    model: 'apikey',
    where: [{ field: 'referenceId', value: userId }],
    sortBy: { field: 'createdAt', direction: 'asc' },
  });

  return rows.map(toInfo);
}

/** Deletes the token. False when the user has no token with this id. */
export async function revokePersonalToken(userId: string, tokenId: string): Promise<boolean> {
  const nat = await authorization.id('agent', tokenId);

  if (nat === authorization.UNKNOWN) return false;
  const { adapter } = await getAuth().$context;
  await authorization.transaction(() => withPersonalDataWrite(userId, async () => {
    await authorization.apply({ $: 'Person', id: await authorization.id('user', userId) }, { $: 'RevokeAgent', id: nat });
    await adapter.delete({ model: 'apikey', where: [{ field: 'id', value: tokenId }, { field: 'referenceId', value: userId }] });
  }));

  return true;
}

/**
 * The scopes of `token` when it is still the live token `tokenId` of `userId`:
 * present, enabled and not expired. Read-only, unlike verifyPersonalToken,
 * which records the use; inside a transaction it reads that transaction's view.
 */
export async function personalTokenScopes(token: string, tokenId: string, userId: string): Promise<ApiTokenScope[] | null> {
  const row = await queryOne<{ id: string; reference_id: string; enabled: boolean | null; live: boolean; metadata: string | null }>(
    'SELECT id, reference_id, enabled, (expires_at IS NULL OR expires_at > clock_timestamp()) AS live, metadata FROM api_keys WHERE key = $1',
    [await defaultKeyHasher(token)]);

  if (!row || row.id !== tokenId || row.reference_id !== userId || row.enabled === false || !row.live) return null;

  return parseScopes(row.metadata);
}

export interface VerifiedPersonalToken {
  user: User;
  scopes: ApiTokenScope[];
  tokenId: string;
}

/** The owner and scopes of a valid token; null for an unknown, deleted, disabled or malformed one. */
export async function verifyPersonalToken(token: string, beforeUse?: (userId: string) => void): Promise<VerifiedPersonalToken | null> {
  if (beforeUse) {
    // Token owners are immutable. Check intent before the plugin records usage.
    const row = await queryOne<{ reference_id: string }>(
      'SELECT reference_id FROM api_keys WHERE key = $1 AND enabled IS DISTINCT FROM false AND (expires_at IS NULL OR expires_at > clock_timestamp())',
      [await defaultKeyHasher(token)]);

    if (!row) return null;
    beforeUse(row.reference_id);
  }

  const result = await getAuth().api.verifyApiKey({ body: { key: token } });

  if (!result.valid || !result.key) return null;
  const scopes = parseScopes(result.key.metadata);

  if (!scopes) return null;
  const user = await findUserById(result.key.referenceId);

  if (!user) return null;

  return { user, scopes, tokenId: result.key.id };
}
