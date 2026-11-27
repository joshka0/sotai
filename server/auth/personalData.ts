import type { PoolClient } from 'pg';
import { activeTransactionClient, withTransaction, queryOne } from '../db/pool.js';
import { personalTransaction, type PersonalTransaction } from '../db/personalTransaction.js';
import { unauthorized } from '../errors.js';

export interface PersonalWriteOptions {
  /** Bounds every statement of the write, the fence lock included (PostgreSQL `statement_timeout`, error 57014). Ignored inside an outer transaction, which owns its own bounds. */
  statementTimeoutMs?: number;
}

/**
 * Runs `write` under the fence lock on the user row. Inside an open authorization or personal transaction it joins
 * that transaction's client (withTransaction does not nest); otherwise it opens its own, bounded by
 * `statementTimeoutMs` when given.
 */
export async function withPersonalDataWrite<A>(userId: string, write: (client: PoolClient) => Promise<A>, options: PersonalWriteOptions = {}): Promise<A> {
  const outer = activeTransactionClient();

  if (outer) return fencedWrite(outer, userId, write);

  return withTransaction(async client => {
    if (options.statementTimeoutMs !== undefined) await client.query(`SET LOCAL statement_timeout = ${Math.max(1, Math.trunc(options.statementTimeoutMs))}`);

    return fencedWrite(client, userId, write);
  });
}

async function fencedWrite<A>(client: PoolClient, userId: string, write: (client: PoolClient) => Promise<A>): Promise<A> {
  const scope: PersonalTransaction = { client, active: true };

  try {
    return await personalTransaction.run(scope, async () => {
      const user = await client.query('SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE', [userId]);

      if (user.rowCount !== 1) throw unauthorized('user is disabled or removed');

      return write(client);
    });
  } finally {
    scope.active = false;
  }
}

export async function withConversationWrite<A>(conversationId: string, write: (client: PoolClient) => Promise<A>, options: PersonalWriteOptions = {}): Promise<A> {
  const owner = await queryOne<{ user_id: string }>('SELECT user_id FROM ai_conversations WHERE id=$1', [conversationId]);

  if (!owner) throw unauthorized('conversation owner is unavailable');

  return withPersonalDataWrite(owner.user_id, write, options);
}
