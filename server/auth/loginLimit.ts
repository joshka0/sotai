/**
 * Failed sign-in attempts per client IP: after 10 failures within a minute,
 * every further attempt from that IP is refused (429) until the oldest failure
 * leaves the window, also with the right password. Applies to password
 * sign-in, password sign-up and invitation redemption (server/auth/http.ts,
 * server/routes.ts). Successful attempts are not counted, so a shared office
 * IP is not locked out by people who type their password correctly.
 *
 * Redis-backed when Redis is up; otherwise an in-memory window per process
 * (DEV-PLAN: "Redis unavailable -> degrade with a warning, do not fail").
 */
import { isRedisReady, loginFailuresExceededRedis, recordLoginFailureRedis, type RateLimitResult } from '../db/redis.js';

const WINDOW_MS = 60_000;

const MAX_FAILURES = 10;

const failuresByIp = new Map<string, number[]>();

function recentFailures(ip: string, now: number): number[] {
  const recent = (failuresByIp.get(ip) ?? []).filter((t) => t > now - WINDOW_MS);

  if (recent.length === 0) failuresByIp.delete(ip);
  else failuresByIp.set(ip, recent);

  return recent;
}

function exceededInMemory(ip: string): RateLimitResult {
  const now = Date.now();
  const recent = recentFailures(ip, now);

  if (recent.length < MAX_FAILURES) return { limited: false };

  return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000)) };
}

export async function signInBlocked(ip: string): Promise<RateLimitResult> {
  if (isRedisReady()) {
    try {
      return await loginFailuresExceededRedis(ip, MAX_FAILURES, WINDOW_MS);
    } catch {
      // A Redis error mid-request: use the in-memory window below.
    }
  }

  return exceededInMemory(ip);
}

export async function recordSignInFailure(ip: string): Promise<void> {
  if (isRedisReady()) {
    try {
      await recordLoginFailureRedis(ip, WINDOW_MS);

      return;
    } catch {
      // Fall through to the in-memory window.
    }
  }

  const now = Date.now();
  failuresByIp.set(ip, [...recentFailures(ip, now), now]);
}

/** Test-only: the in-memory window is a module-level singleton. */
export function __resetSignInLimitForTests(): void {
  failuresByIp.clear();
}
