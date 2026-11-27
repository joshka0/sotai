import assert from 'node:assert/strict';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import type { Capture } from './fake.ts';

export const rowSchema = z.object({
  id: z.string().uuid(), page_id: z.string(), user_id: z.string(), due_date: z.string(),
  status: z.enum(['pending', 'delivered', 'no_chat', 'dropped', 'expired']), attempts: z.number().int().nonnegative(),
  next_attempt_at: z.coerce.date(), created_at: z.coerce.date(), settled_at: z.coerce.date().nullable(), claim_id: z.string().uuid().nullable(),
});

export type Row = z.infer<typeof rowSchema>;

export function scanLockOracle(holders: number, waitingReaders: number) {
  assert.equal(holders, 1, 'one scanner holds an advisory lock');
  assert.equal(waitingReaders, 1, 'only its scan reaches the blocked page read');
}

export function exclusiveRequests(requests: Pick<Capture, 'active' | 'events'>[]) {
  const active = requests.filter(r => r.active).flatMap(r => r.events.map(e => e.id));
  assert.equal(new Set(active).size, active.length, 'one in-flight request per event id');
}

export function retryOracle(before: Row, after: Row, now: number) {
  assert.equal(after.id, before.id, 'stable event id'); assert.equal(after.status, 'pending');
  assert.equal(after.attempts, before.attempts + 1, 'one failed attempt recorded');
  assert.equal(after.settled_at, null, 'retry remains unsettled');
  const minutes = Math.min(2 ** after.attempts, 30);
  assert.equal(after.next_attempt_at.getTime(), now + minutes * 60000, 'bounded exponential backoff uses incremented attempts');
}

export async function tokenOracle(token: string, jwks: Parameters<typeof createLocalJWKSet>[0], issuer: string, audience: string, now: number) {
  const result = await jwtVerify(token, createLocalJWKSet(jwks), { algorithms: ['EdDSA'], typ: 'sotai-events+jwt', issuer, audience, currentDate: new Date(now), requiredClaims: ['exp'] });
  assert.equal(result.protectedHeader.alg, 'EdDSA'); assert.equal(result.protectedHeader.typ, 'sotai-events+jwt');
  assert.equal(result.payload.aud, audience, 'event audience is only the service');
  assert.equal(result.payload.exp, Math.floor(now / 1000) + 60, '60 second expiry from send time');

  for (const key of ['sub', 'run', 'scp']) assert.ok(!(key in result.payload), `event has no ${key}`);

  return result;
}
