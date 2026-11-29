/** True only for a real loss of the Postgres connection, not a per-file error. */

/** A failure that means the database (or the network to it) is gone — not a problem with one file's data. */
export function isConnectionFailure(err: unknown): boolean {
  const e = err as { code?: unknown } | null;
  const code = typeof e?.code === 'string' ? e.code : '';

  // SQLSTATE class 08 = connection exception; 57P01-03 = admin shutdown / crash / cannot connect now.
  if (/^08/.test(code) || /^57P0[123]$/.test(code)) return true;

  return code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ETIMEDOUT' || code === 'EPIPE';
}