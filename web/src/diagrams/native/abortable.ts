export function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (complete: () => void) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', abort);
      complete();
    };

    const abort = () => finish(() => reject(new DOMException('Board work was cancelled', 'AbortError')));

    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    void work.then(value => finish(() => resolve(value)), error => finish(() => reject(error)));
  });
}
