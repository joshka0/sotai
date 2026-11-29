import { AsyncLocalStorage } from 'node:async_hooks';
import type { PoolClient } from 'pg';

export interface PersonalTransaction { client: PoolClient; active: boolean }

export const personalTransaction = new AsyncLocalStorage<PersonalTransaction>();

export function personalTransactionClient(): PoolClient | undefined {
  const current = personalTransaction.getStore();

  return current?.active ? current.client : undefined;
}
