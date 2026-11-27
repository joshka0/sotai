import { afterCommit, transactionClient } from '../authorization/store.js';
import { afterSqlCommit } from './transactionContext.js';

export function afterWriteCommit(action: () => void): void {
  if (transactionClient()) afterCommit(action);
  else afterSqlCommit(action);
}
