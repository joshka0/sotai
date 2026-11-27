/**
 * Times for the entries of a space audit (ADR 0047, Access history). A kernel audit entry holds an actor and a
 * command, no time; the time of its event is in the authorization log. This walks the log as
 * `authz/audits.ts` `spaceEvents` does and counts the entries each event contributes. The kernel is unchanged
 * and stays the only source of the entries themselves.
 */
import type * as T from '../authz/types.js';
import * as R from '../authz/replay.js';
import * as Audits from '../authz/audits.js';

/** For each entry of `spaceEvents(state, space)`, newest first, the time of the event that wrote it. */
export function spaceEventTimes(state: T.State, space: number): number[] {
  const times: number[] = [];

  for (const { event, before: xs } of R.history(state)) {
    let count = Audits.moveEntries(xs, event.actor, event.command, space, Audits.invitationEntries(xs, event.command, space, [])).length;

    if (event.command.$ === 'AdminBatch') {
      for (const change of event.command.changes) if (Audits.spaceEntry(xs, event.actor, R.changeCommand(change), space)) count++;
    }

    if (Audits.spaceEntry(xs, event.actor, event.command, space)) count++;

    for (let i = 0; i < count; i++) times.unshift(event.now);
  }

  return times;
}

/**
 * The wired entries with a `time` each. When the counts differ the entries go out as they are: a wrong time is
 * worse than none.
 */
export function withTimes(entries: unknown, times: number[]): unknown {
  if (!Array.isArray(entries) || entries.length !== times.length) return entries;

  return entries.map((entry, index) => (entry && typeof entry === 'object' ? { ...entry, time: new Date(times[index]!).toISOString() } : entry));
}

/** The time of an entry in milliseconds, or NaN when it has none. */
function timeOf(entry: unknown): number {
  const time = entry && typeof entry === 'object' ? (entry as { time?: unknown }).time : undefined;

  return time instanceof Date ? time.getTime() : typeof time === 'string' ? new Date(time).getTime() : NaN;
}

/**
 * Recorded administrator reads merged into the kernel entries, newest first (CONTRACT.md, `audit`). The kernel
 * entries keep the kernel's order among themselves whatever their recorded times say: a clock that steps back
 * can store a later event with an earlier time, and the kernel's order is the contract. The reads keep their own
 * order (newest first). The merge takes the read when its time is at or after the time of the next kernel entry,
 * else the kernel entry, so a read sits before the first kernel entry recorded no later than it. When an entry has
 * no time, the reads go first and the kernel entries follow unchanged.
 */
export function mergeByTime<R, K>(reads: R[], kernel: K[]): (R | K)[] {
  if ([...reads, ...kernel].some(entry => !Number.isFinite(timeOf(entry)))) return [...reads, ...kernel];
  const merged: (R | K)[] = [];
  let r = 0, k = 0;

  while (r < reads.length && k < kernel.length) merged.push(timeOf(reads[r]) >= timeOf(kernel[k]) ? reads[r++]! : kernel[k++]!);

  return merged.concat(reads.slice(r), kernel.slice(k));
}
