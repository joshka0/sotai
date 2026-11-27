/**
 * The derivation step of an index run (ADR 0025 R1, step 1; runtime contract,
 * "Deadline and cancellation"). Every row derives whole (front matter, Markdown
 * parse, search text, metadata, table and form parse) in the index derivation
 * worker, so no index run holds the event loop, and the run's deadline stops
 * the worker (offThread.ts). Derivation is deterministic, so any error but the
 * deadline is a parse failure of that revision (R4).
 */
import { OffThreadWorker } from '../offThread.js';
import { IndexParseError, type ContentInput, type Derived } from './deriveKind.js';

export { IndexParseError, type ContentInput, type Derived } from './deriveKind.js';

/** The run's time: `check` throws once its deadline passed; `signal` aborts at the deadline. */
export interface RunClock {
  check(): void;
  signal: AbortSignal;
}

/** The index's own worker: an expired run stops its derivation there and never delays an import parse. */
const deriver = new OffThreadWorker<ContentInput, Derived>(new URL('./deriveWorker.ts', import.meta.url));

/** Derives the index of `input` within the run's time. An error other than the deadline is an IndexParseError. */
export async function derive(input: ContentInput, clock: RunClock): Promise<Derived> {
  clock.check();

  try {
    const derived = await deriver.run(input, clock.signal);
    clock.check();

    return derived;
  } catch (err) {
    clock.check();

    if (clock.signal.aborted) throw clock.signal.reason;

    if (err instanceof IndexParseError) throw err;
    throw new IndexParseError(err instanceof Error ? err.message : String(err));
  }
}
