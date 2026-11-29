import type { QueryClient } from '@tanstack/react-query';

interface WorkScope {
  controller: AbortController;
  tasks: Set<Promise<unknown>>;
}

const scopes = new WeakMap<QueryClient, WorkScope>();

function scopeFor(client: QueryClient): WorkScope {
  let scope = scopes.get(client);

  if (!scope) {
    scope = { controller: new AbortController(), tasks: new Set() };
    scopes.set(client, scope);
  }

  return scope;
}

export function withSessionWork<A>(client: QueryClient, run: (signal: AbortSignal) => Promise<A>): Promise<A> {
  const scope = scopeFor(client);

  const task = Promise.resolve().then(() => {
    scope.controller.signal.throwIfAborted();

    return run(scope.controller.signal);
  });

  scope.tasks.add(task);
  void task.then(() => scope.tasks.delete(task), () => scope.tasks.delete(task));

  return task;
}

export function retireSessionWork(client: QueryClient): Promise<void> {
  const scope = scopeFor(client);
  scope.controller.abort();

  return Promise.allSettled([...scope.tasks]).then(() => undefined);
}
