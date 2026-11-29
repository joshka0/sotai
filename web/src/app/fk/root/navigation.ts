import { Schema } from 'effect';
import { NavigationRequest } from './location';

declare global {
  interface WindowEventMap {
    'sotai:navigation-request': CustomEvent<unknown>;
  }
}

const EVENT = 'sotai:navigation-request';

export const NavigationEvent = Schema.Struct({ id: Schema.Number, request: NavigationRequest });

const pending = new Map<number, { resolve: () => void; reject: (error: Error) => void; release: () => void }>();

let nextId = 0;

export function requestNavigation(request: NavigationRequest, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Application navigation stopped'));

      return;
    }

    const id = ++nextId;
    const abort = () => finishNavigation(id, new Error('Application navigation stopped'));
    signal?.addEventListener('abort', abort, { once: true });
    pending.set(id, { resolve, reject, release: () => signal?.removeEventListener('abort', abort) });
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, request } }));
  });
}

export function isNavigationPending(id: number): boolean {
  return pending.has(id);
}

export function finishNavigation(id: number, error?: unknown): void {
  const request = pending.get(id);
  request?.release();

  if (error === undefined) request?.resolve();
  else request?.reject(error instanceof Error ? error : new Error('Application navigation failed'));
  pending.delete(id);
}

export function cancelNavigation(): void {
  for (const id of [...pending.keys()]) finishNavigation(id, new Error('Application navigation stopped'));
}

export const navigationEvent = EVENT;
