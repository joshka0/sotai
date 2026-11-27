import { AsyncLocalStorage } from 'node:async_hooks';
import type { PoolClient } from 'pg';

interface TransactionContext { client: PoolClient; active: boolean; afterCommit: (() => void)[] }

const context = new AsyncLocalStorage<TransactionContext>();

export function sqlTransactionClient(): PoolClient | undefined {
  const current = context.getStore();

  return current?.active ? current.client : undefined;
}

export async function inSqlTransaction<A>(client: PoolClient, work: () => Promise<A>, commit: () => Promise<unknown>): Promise<A> {
  const current: TransactionContext = { client, active: true, afterCommit: [] };

  try {
    const answer = await context.run(current, work);
    current.active = false;
    await commit();

    for (const action of current.afterCommit) action();

    return answer;
  } finally { current.active = false; }
}

export function afterSqlCommit(action: () => void): void {
  const current = context.getStore();

  if (!current?.active) throw new Error('active SQL transaction required');
  current.afterCommit.push(action);
}

export function outsideSqlTransaction<A>(work: () => A): A { return context.exit(work); }
