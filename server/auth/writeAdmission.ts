import type { PoolClient } from 'pg';
import { currentWriteCredential } from './writeCredential.js';
import { unauthorized } from '../errors.js';

/** One admission per transaction, after queue entry and before domain allocation. */
export async function admitCredentialWrite(client: PoolClient): Promise<void> {
  const request = currentWriteCredential();

  if (!request?.identity) return;
  const { credentialHolds } = await import('./identity.js');

  if (!(await credentialHolds(request.headers, request.identity, 'write', client))) {
    throw unauthorized('authentication required');
  }
}
