/**
 * The Markdown import input this process holds in memory: one at a time. A
 * start reserves it before it reads any input part, and keeps it until the
 * request fails or its worker ends, so concurrent starts cannot each buffer or
 * inflate an input. A concurrent start with the same retry identity waits for
 * the holder's admission instead of being refused, so it can return that job.
 */
export interface InputReservation {
  /** The holder's admission is decided; same-key starts may look the job up. */
  admitted(): void;
  /** Frees the input capacity. Calling it again does nothing. */
  release(): void;
}

export type Reserve =
  | { kind: 'reserved'; reservation: InputReservation }
  | { kind: 'sameStart'; admitted: Promise<void> }
  | { kind: 'busy' };

let holder: { retry: string; admitted: Promise<void> } | null = null;

/** `retry` identifies the start: its user, credential and retry key. */
export function reserveInput(retry: string): Reserve {
  if (holder) return holder.retry === retry ? { kind: 'sameStart', admitted: holder.admitted } : { kind: 'busy' };
  let settle!: () => void;
  const current = { retry, admitted: new Promise<void>((resolve) => { settle = resolve; }) };
  holder = current;

  return {
    kind: 'reserved',
    reservation: {
      admitted: settle,
      release: () => {
        settle();

        if (holder === current) holder = null;
      },
    },
  };
}
