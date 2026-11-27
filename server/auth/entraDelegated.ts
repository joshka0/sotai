/**
 * Entra delegated access tokens on the `mcp` surface
 * (docs/design/entra-delegated-tokens.md). An allowed app sends an Entra
 * access token that Entra issued for Sotai's API on behalf of a person. This
 * module checks the token and returns the person's user id and the rights the
 * token grants; identity.ts turns that into an agent principal.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey, type JWTVerifyResult, type ResolvedKey } from 'jose';
import type { ApiTokenScope } from '../../shared/contracts.js';
import { queryOne } from '../db/pool.js';
import { ENTRA_PROVIDER_ID, type EntraConfig } from './config.js';

const CLOCK_SKEW_SECONDS = 5 * 60;

const DISCOVERY_TIMEOUT_MS = 5_000;

const READ_SCOPE = 'Sotai.Read';

const WRITE_SCOPE = 'Sotai.Write';

const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface DelegatedGrant {
  userId: string;
  /** The calling app (`azp`), lower case. */
  clientId: string;
  scopes: ApiTokenScope[];
}

const verifiedTokens = new WeakMap<DelegatedGrant, { token: string; key: ResolvedKey['key'] }>();

// Only a successful discovery read is kept; a failed one is retried on the next call.
let keys: { discoveryUrl: string; get: Promise<JWTVerifyGetKey> } | null = null;

function signingKeys(entra: EntraConfig): Promise<JWTVerifyGetKey> {
  if (keys?.discoveryUrl === entra.discoveryUrl) return keys.get;

  const get = (async () => {
    const response = await fetch(entra.discoveryUrl, { signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS) });

    if (!response.ok) throw new Error(`Entra discovery answered ${response.status}`);
    const document = (await response.json()) as { jwks_uri?: unknown };

    if (typeof document.jwks_uri !== 'string') throw new Error('Entra discovery has no jwks_uri');

    return createRemoteJWKSet(new URL(document.jwks_uri));
  })();

  keys = { discoveryUrl: entra.discoveryUrl, get };
  get.catch(() => {
    if (keys?.get === get) keys = null;
  });

  return get;
}

/** The person and rights behind `token`, or null for any token this surface must refuse. */
export function verifyDelegatedToken(token: string, entra: EntraConfig | null): Promise<DelegatedGrant | null> {
  return verifyGrant(token, entra, signingKeys);
}

/** Recheck the original token locally; a queued admission cannot fetch discovery or signing keys. */
export async function recheckDelegatedToken(token: string, grant: DelegatedGrant, entra: EntraConfig | null): Promise<DelegatedGrant | null> {
  const verified = verifiedTokens.get(grant);

  if (!verified || verified.token !== token) return null;

  return verifyGrant(token, entra, async () => () => verified.key);
}

async function verifyGrant(token: string, entra: EntraConfig | null, resolveKey: (entra: EntraConfig) => Promise<JWTVerifyGetKey>): Promise<DelegatedGrant | null> {
  if (!entra || entra.delegatedClientIds.length === 0) return null;

  let verified: JWTVerifyResult & ResolvedKey;

  try {
    verified = await jwtVerify(token, await resolveKey(entra), {
      issuer: entra.issuer,
      audience: entra.apiAudience ? [entra.apiAudience, entra.clientId] : entra.clientId,
      algorithms: ['RS256'],
      clockTolerance: CLOCK_SKEW_SECONDS,
      requiredClaims: ['exp'],
    });
  } catch {
    return null;
  }

  const claims = verified.payload;
  const tenant = typeof claims['tid'] === 'string' ? claims['tid'].toLowerCase() : '';

  if (!entra.tenantIds.includes(tenant)) return null;

  const clientId = typeof claims['azp'] === 'string' ? claims['azp'].toLowerCase() : '';

  if (!entra.delegatedClientIds.includes(clientId)) return null;

  // A delegated token carries `scp`; an app-only token carries `roles` and is refused.
  const granted = typeof claims['scp'] === 'string' ? claims['scp'].split(' ') : [];
  const scopes: ApiTokenScope[] = granted.includes(WRITE_SCOPE) ? ['read', 'write'] : granted.includes(READ_SCOPE) ? ['read'] : [];

  if (scopes.length === 0) return null;

  const oid = typeof claims['oid'] === 'string' ? claims['oid'].toLowerCase() : '';

  if (!OBJECT_ID.test(oid)) return null;
  const account = await queryOne<{ user_id: string }>('SELECT user_id FROM accounts WHERE provider_id = $1 AND account_id = $2', [ENTRA_PROVIDER_ID, oid]);

  if (!account) return null;

  const grant = { userId: account.user_id, clientId, scopes };
  verifiedTokens.set(grant, { token, key: verified.key });

  return grant;
}
