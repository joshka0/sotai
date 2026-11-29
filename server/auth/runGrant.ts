/**
 * The run grant (docs/design/agent-runtime.md): a short-lived JWT that Sotai
 * signs for one assistant run. The agent service verifies it against the public
 * key at /.well-known/jwks.json and sends it back to /mcp.
 *
 * The Ed25519 seed is HKDF-SHA256 over FOLIO_SECRET with its own info string.
 * Plain SHA-256 of the secret is the encryption key (secretCrypto.ts), so the
 * grant key needs a derivation of its own.
 *
 * The same key signs the event token of task due reminders (ADR 0031) under its
 * own `typ` and audience, with no subject, run or scope: /mcp refuses it, and
 * the agent service refuses a run grant as an event token.
 *
 * This module knows signatures and claims only. Whether the run is still active
 * is server/assistant/grantedRuns.ts.
 */
import { createHash, createPrivateKey, createPublicKey, hkdfSync, type KeyObject } from 'node:crypto';
import { decodeJwt, jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { authConfig } from './config.js';

const ALGORITHM = 'EdDSA';

const HKDF_INFO = 'sotai run grant ed25519 v1';

/** The fixed PKCS#8 header of an Ed25519 private key; the 32-byte seed follows it. */
const ED25519_PKCS8_HEADER = Buffer.from('302e020100300506032b657004220420', 'hex');

interface GrantKey {
  privateKey: KeyObject;
  publicKey: KeyObject;
  /** The public key in JWK form: `x` is the raw 32-byte key. */
  x: string;
  kid: string;
}

let cachedKey: GrantKey | undefined;

function grantKey(): GrantKey {
  if (cachedKey) return cachedKey;
  const seed = Buffer.from(hkdfSync('sha256', Buffer.from(authConfig().secret, 'utf8'), Buffer.alloc(0), HKDF_INFO, 32));
  const privateKey = createPrivateKey({ key: Buffer.concat([ED25519_PKCS8_HEADER, seed]), format: 'der', type: 'pkcs8' });
  const publicKey = createPublicKey(privateKey);
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  cachedKey = { privateKey, publicKey, x: raw.toString('base64url'), kid: createHash('sha256').update(raw).digest('base64url') };

  return cachedKey;
}

/** The current public key, as GET /.well-known/jwks.json serves it. */
export function runGrantJwks(): { keys: { kty: 'OKP'; crv: 'Ed25519'; alg: typeof ALGORITHM; use: 'sig'; kid: string; x: string }[] } {
  const { kid, x } = grantKey();

  return { keys: [{ kty: 'OKP', crv: 'Ed25519', alg: ALGORITHM, use: 'sig', kid, x }] };
}

export interface RunGrantClaims {
  /** The user id, or the public visitor's id. */
  sub: string;
  run: string;
  scp: 'read' | 'read write';
  /** The published space of a public-site run. */
  space: string | null;
  /** The run's total deadline, in seconds since the epoch. */
  exp: number;
}

export function signRunGrant(claims: RunGrantClaims, serviceAudience: string): Promise<string> {
  const { publicOrigin, mcpResource } = authConfig();
  const { privateKey, kid } = grantKey();

  return new SignJWT({ run: claims.run, scp: claims.scp, ...(claims.space ? { space: claims.space } : {}) })
    .setProtectedHeader({ alg: ALGORITHM, kid })
    .setIssuer(publicOrigin)
    .setAudience([serviceAudience, mcpResource])
    .setSubject(claims.sub)
    .setExpirationTime(claims.exp)
    .sign(privateKey);
}

/** The `typ` header of an event token. */
export const FOLIO_EVENTS_TYPE = 'sotai-events+jwt';

const EVENT_TOKEN_SECONDS = 60;

/** A token for one events request to the agent service: valid for 60 seconds from now. */
export function signSotaiEvents(serviceAudience: string): Promise<string> {
  const { publicOrigin } = authConfig();
  const { privateKey, kid } = grantKey();
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: ALGORITHM, kid, typ: FOLIO_EVENTS_TYPE })
    .setIssuer(publicOrigin)
    .setAudience(serviceAudience)
    .setIssuedAt(now)
    .setExpirationTime(now + EVENT_TOKEN_SECONDS)
    .sign(privateKey);
}

const verifiedClaimsSchema = z.object({
  sub: z.string().min(1),
  run: z.string().min(1),
  scp: z.enum(['read', 'read write']),
  space: z.string().min(1).optional(),
  exp: z.number(),
});

/** The claims of a grant signed by this instance for its own /mcp and not yet expired; null for anything else. */
export async function verifyRunGrant(token: string): Promise<RunGrantClaims | null> {
  const { publicOrigin, mcpResource } = authConfig();

  try {
    const { payload } = await jwtVerify(token, grantKey().publicKey, {
      algorithms: [ALGORITHM],
      issuer: publicOrigin,
      audience: mcpResource,
      requiredClaims: ['exp'],
    });

    const claims = verifiedClaimsSchema.parse(payload);

    return { ...claims, space: claims.space ?? null };
  } catch {
    return null;
  }
}

/** The token carries a `run` claim, so /mcp judges it as a run grant alone, whatever its signature: it never reaches another verifier. */
export function isRunGrantShaped(token: string): boolean {
  try {
    return typeof decodeJwt(token).run === 'string';
  } catch {
    return false;
  }
}
