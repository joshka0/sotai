/**
 * Runtime changes and the runs of the runtime that stopped (runs.ts): the
 * policy listener aborts them, admission waits for their provider work to
 * stop, and Off or a runtime change waits for their terminal saves.
 */
import { onPolicyChange } from './runtimePolicy.js';
import { runsById } from './runState.js';

/** A runtime change aborts every unsettled run of another runtime in the same synchronous step (runtimePolicy.ts), including one whose terminal save is pending: a queued tool callback of that run checks the same signal. */
onPolicyChange((policy) => {
  for (const run of runsById.values()) if (!run.settled && run.runtime !== policy.runtime) run.abort.abort();
});

/** A run of a runtime other than `runtime` whose provider adapter has not returned yet. */
export function hasActiveRunOutside(runtime: string): boolean {
  for (const run of runsById.values()) if (!run.quiesced && run.runtime !== runtime) return true;

  return false;
}

/** How long a runtime change waits for the runs of the stopped runtime: long enough for a run's own five-second cleanup caps, short enough to answer well inside a proxy timeout. */
export const RUNTIME_SHUTDOWN_MS = 6_000;

async function within(pending: Promise<unknown>[], ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), ms); });

  try {
    return await Promise.race([Promise.all(pending).then(() => true), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Admission of `runtime` waits here: for every run of another runtime to stop
 * its provider work (adapter returned, signal aborted). It does not wait for
 * their terminal saves. False when `ms` passes first.
 */
export async function quiesceRunsOutside(runtime: string, ms: number): Promise<boolean> {
  return within([...runsById.values()].filter((run) => !run.quiesced && run.runtime !== runtime).map((run) => run.quiescedPromise), ms);
}

/**
 * Off and a runtime change wait here: for every unsettled run of a runtime
 * other than `runtime`, including one whose terminal save is pending. False
 * when `ms` passes first, or when a terminal save ran out of its bound.
 */
export async function settleRunsOutside(runtime: string, ms: number): Promise<boolean> {
  const pending = [...runsById.values()].filter((run) => !run.settled && run.runtime !== runtime);

  return (await within(pending.map((run) => run.donePromise), ms)) && pending.every((run) => !run.storageFailed);
}
