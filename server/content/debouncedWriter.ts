/** Debounces a write; independent of the room code so tests can import it alone. */

export interface DebouncedWriter {
  schedule(): void;
  flush(): Promise<void>;
  /** Cancels any pending timer WITHOUT running `fn` — unlike flush(), the scheduled write never happens. Used by reconcileLiveRoomsAfterReset below: a reset-to-remote just rewrote the file, and flushing a stale in-memory write over it would silently reintroduce whatever the reset just threw away. */
  cancel(): void;
  /** Runs a scheduled write now, or waits for one already running, until neither is left — and unlike flush(), never writes when nothing is pending. Used by settleRoomsForSync below. */
  settle(): Promise<void>;
}

/** Debounces `fn`; `flush()` cancels any pending timer and runs `fn` immediately; `cancel()` cancels it and does NOT run `fn`. Exported for tests. */
export function createDebouncedWriter(fn: () => void | Promise<void>, ms: number): DebouncedWriter {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | undefined;

  const run = (): Promise<void> => {
    const p = Promise.resolve(fn()).finally(() => {
      if (inFlight === p) inFlight = undefined;
    });

    inFlight = p;

    return p;
  };

  const flush = async (): Promise<void> => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }

    await run();
  };

  return {
    schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        run().catch((err) => {
          // eslint-disable-next-line no-console
          console.error('[collab] debounced write failed:', err);
        });
      }, ms);
    },
    flush,
    async settle() {
      // Bounded: someone typing during the write re-arms the timer each time.
      for (let i = 0; i < 5 && (timer || inFlight); i++) {
        if (timer) await flush();
        else await inFlight;
      }
    },
    cancel() {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    },
  };
}

