/** Retry cadence for a failed room save (protocol rule 14: base 2 s, cap 60 s). */
let baseMs = 2_000;

const MAX_MS = 60_000;

/** Tests only. */
export function setPersistRetryBaseMsForTests(ms: number): void {
  baseMs = ms;
}

export function persistRetryDelay(failures: number): number {
  return Math.min(baseMs * 2 ** (failures - 1), MAX_MS);
}
