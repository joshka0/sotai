import type { AssistantFailureReason } from '../../shared/contracts.js';

/** A run ended by Stop, a runtime change, user removal or Off. Every runtime throws this one class. */
export class AssistantRunCancelledError extends Error {
  constructor() {
    super('assistant run cancelled');
    this.name = 'AssistantRunCancelledError';
  }
}

/** A categorized provider failure. The message is safe to store and log: a category and an opaque request ID, never provider text. */
export class AssistantProviderError extends Error {
  constructor(
    readonly reason: AssistantFailureReason,
    detail?: string,
  ) {
    super(detail ? `assistant provider failed: ${reason} (${detail})` : `assistant provider failed: ${reason}`);
    this.name = 'AssistantProviderError';
  }
}

/** The longest wait for released provider work, such as a cancelled Cursor run closing its request. */
export const RELEASE_CAP_MS = 5_000;

/**
 * Starts `start()` and settles with its result, or rejects with
 * AssistantRunCancelledError as soon as `signal` aborts. The abort check and
 * the start happen in one synchronous step, so no provider or tool call starts
 * after Stop, Off, user removal or a deadline. Work that ignores cancellation
 * is detached: its late result is dropped, never delivered to the run. When
 * `release` is given, the rejection waits until the late result has been
 * released (at most RELEASE_CAP_MS), so a provider request that the work
 * opened is closed before the run settles.
 */
export async function raceAbort<T>(start: () => Promise<T>, signal: AbortSignal, release?: (late: T) => Promise<unknown>): Promise<T> {
  if (signal.aborted) throw new AssistantRunCancelledError();
  const work = start();
  let onAbort: (() => void) | undefined;

  const aborted = new Promise<'aborted'>((resolve) => {
    onAbort = () => resolve('aborted');
    signal.addEventListener('abort', onAbort, { once: true });
  });

  try {
    const outcome = await Promise.race([work.then((value) => ({ value })), aborted]);

    if (outcome !== 'aborted') return outcome.value;
  } finally {
    signal.removeEventListener('abort', onAbort!);
  }

  if (release) await withCap(work.then(release), RELEASE_CAP_MS);
  else work.catch(() => undefined);
  throw new AssistantRunCancelledError();
}

/** Waits for `work` to settle, at most `ms`; its result and error are ignored. */
export async function withCap(work: Promise<unknown>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    work.catch(() => undefined),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}
