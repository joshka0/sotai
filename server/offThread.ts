/**
 * One worker thread that runs one task at a time for its owner (the Markdown
 * import parser, the page index derivation). Waiting tasks queue here, in the
 * main thread, and a task goes to the worker only once the worker has loaded
 * its modules. An aborted signal removes a waiting task from the queue (also
 * while the worker is still starting, which then goes on), and stops the active
 * one by terminating the worker; the next task starts a new worker. The worker
 * keeps the process alive only while it starts or runs a task.
 *
 * The worker module (serveTasks) posts `{ ready: true }` once loaded, then
 * answers each `{ id, input }` message with `{ id, output }` or `{ id, error }`
 * (the message of what it threw).
 */
import { Worker } from 'node:worker_threads';

/** The task failed in the worker: it threw, or the worker died while running it. */
export class OffThreadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OffThreadError';
  }
}

interface Task<I, O> {
  id: number;
  input: I;
  signal: AbortSignal;
  onAbort: () => void;
  resolve: (output: O) => void;
  reject: (error: unknown) => void;
}

export class OffThreadWorker<I, O> {
  private worker: Worker | null = null;
  private ready = false;
  private active: Task<I, O> | null = null;
  private queue: Task<I, O>[] = [];
  private nextId = 0;

  /** `module` is the worker's TypeScript file; the server runs under tsx (Dockerfile CMD), and the worker does too. */
  constructor(private readonly module: URL) {}

  /** The worker's output for `input`. An aborted `signal` rejects with its reason and stops the task. */
  run(input: I, signal: AbortSignal): Promise<O> {
    signal.throwIfAborted();

    return new Promise<O>((resolve, reject) => {
      const task: Task<I, O> = { id: ++this.nextId, input, signal, onAbort: () => this.abort(task), resolve, reject };
      signal.addEventListener('abort', task.onAbort, { once: true });
      this.queue.push(task);
      this.pump();
    });
  }

  private abort(task: Task<I, O>): void {
    if (this.active === task) {
      this.active = null;
      const worker = this.worker;
      this.worker = null;
      this.ready = false;
      void worker?.terminate();
    } else {
      this.queue = this.queue.filter((waiting) => waiting !== task);
    }

    task.reject(task.signal.reason);
    this.pump();
  }

  private finish(task: Task<I, O>, outcome: { output: O } | { error: unknown }): void {
    task.signal.removeEventListener('abort', task.onAbort);

    if ('output' in outcome) task.resolve(outcome.output);
    else task.reject(outcome.error);
  }

  private pump(): void {
    if (this.active) return;

    if (this.queue.length === 0) {
      if (this.ready) this.worker?.unref();

      return;
    }

    const worker = this.worker ?? (this.worker = this.start());
    worker.ref();

    if (!this.ready) return; // the ready message pumps again
    const task = this.queue.shift()!;
    this.active = task;
    worker.postMessage({ id: task.id, input: task.input });
  }

  private start(): Worker {
    const worker = new Worker(this.module, { execArgv: ['--import', 'tsx'] });
    worker.on('message', ({ ready, id, output, error }: { ready?: true; id: number; output?: O; error?: string }) => {
      if (this.worker !== worker) return;

      if (ready) {
        this.ready = true;
        this.pump();

        return;
      }

      const task = this.active;

      if (this.worker !== worker || !task || task.id !== id) return;
      this.active = null;
      this.finish(task, error !== undefined ? { error: new OffThreadError(error) } : { output: output as O });
      this.pump();
    });

    const lost = (reason: string) => {
      if (this.worker !== worker) return; // terminated by an abort
      const started = this.ready;
      this.worker = null;
      this.ready = false;
      const task = this.active;
      this.active = null;

      if (task) this.finish(task, { error: new OffThreadError(reason) });
      else if (!started) {
        // The worker could not load: the waiting tasks fail rather than start it again and again.
        const waiting = this.queue;
        this.queue = [];

        for (const queued of waiting) this.finish(queued, { error: new OffThreadError(reason) });
      }

      this.pump();
    };

    worker.on('error', (error) => lost(`the worker failed: ${error.message}`));
    worker.on('exit', () => lost('the worker stopped'));

    return worker;
  }
}

/** The worker side: answers each task with `handle`'s output, or the message of what it threw. */
export function serveTasks<I, O>(port: { on(event: 'message', listener: (message: { id: number; input: I }) => void): unknown; postMessage(message: unknown): void }, handle: (input: I) => O | Promise<O>): void {
  port.on('message', ({ id, input }) => {
    void (async () => {
      try {
        port.postMessage({ id, output: await handle(input) });
      } catch (error) {
        port.postMessage({ id, error: error instanceof Error ? error.message : 'the task failed' });
      }
    })();
  });
  port.postMessage({ ready: true });
}
