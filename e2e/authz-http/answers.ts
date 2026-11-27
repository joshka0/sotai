// Shapes and helpers shared by the command and view drivers: the HTTP
// request record, answer classification, and stable list order.

import { createHash } from 'node:crypto';
import type * as auth from '../auth/client.ts';
import { canonical } from '../authz/encoding.ts';

type Wire = auth.Wire;

type Auth = auth.Auth;

interface UserRec {
  email: string;
  id?: string;
  cookie?: string;
  synced: boolean;
  // The user was not active since the cookie was issued: sign in again.
  stale: boolean;
  // The Entra object id that the sync sent as externalId (provisioned and converted users).
  oid?: string;
}

export type { UserRec };

export interface Request {
  method: string;
  path: string;
  // The route with ids replaced by placeholders, for grouping failures.
  pattern: string;
  body?: unknown;
  auth: Auth;
  credential: string;
}

export const emailOf = (u: number) => `user${u}@example.com`;

// A fresh Entra object id (a GUID) for the n-th SCIM user request of a run.
export function objectId(n: number): string {
  const hex = createHash('sha1').update(`authz-http-object-${n}`).digest('hex');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const ok = (r: Wire) => r.status >= 200 && r.status < 300;

export const enc = encodeURIComponent;

// The answer for a route that does not exist: Fastify's default 404, the
// server's not-found handler (`{"error": "not found"}` with no contract
// `reason`, server/index.ts), or the SPA fallback page. This only labels the
// cause; a contract 404 always carries `reason: "not_found"`.
export function routeMissing(r: Wire): boolean {
  if (r.status === 404 && r.body?.reason === undefined) {
    if (typeof r.body?.message === 'string' && /^Route .+ not found$/.test(r.body.message)) return true;

    if (r.body?.error === 'not found') return true;
  }

  return /^\s*<!doctype html/i.test(r.text);
}

export function sorted(xs: unknown): unknown {
  return Array.isArray(xs) ? [...xs].sort((a, b) => (canonical(a) < canonical(b) ? -1 : canonical(a) > canonical(b) ? 1 : 0)) : xs;
}

// Crockford base32, 26 characters: the shape of a device ULID.
export function ulidLike(n: number, salt: string): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let x = BigInt(n) * 7919n + BigInt([...salt].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
  let out = '';

  for (let i = 0; i < 26; i++) {
    out = alphabet[Number(x % 32n)] + out;
    x = x / 32n + BigInt(i * 13 + 5);
  }

  return '01' + out.slice(2);
}
