import type { PoolClient } from 'pg';
import { getAuth, type McpTokenGrant } from './betterAuth.js';

/** Lock parent-to-child under the authorization queue, then verify the original token again. */
export async function lockRegistrationGrant(client: PoolClient, token: string, original: McpTokenGrant): Promise<McpTokenGrant | null> {
  const app = await client.query('SELECT 1 FROM oauth_clients WHERE client_id=$1 FOR SHARE', [original.clientId]);

  if (app.rowCount !== 1) return null;

  const consent = await client.query('SELECT 1 FROM oauth_consents WHERE id=$1 AND user_id=$2 AND client_id=$3 FOR SHARE',
    [original.connectionId, original.userId, original.clientId]);

  if (consent.rowCount !== 1) return null;

  const access = await client.query('SELECT 1 FROM oauth_access_tokens WHERE id=$1 AND user_id=$2 AND client_id=$3 FOR SHARE',
    [original.accessTokenId, original.userId, original.clientId]);

  if (access.rowCount !== 1) return null;
  const current = await getAuth().api.sotaiVerifyMcpAccessToken({ body: { token } });

  if (!current || current.userId !== original.userId || current.clientId !== original.clientId
    || current.connectionId !== original.connectionId || current.accessTokenId !== original.accessTokenId) {
    return null;
  }

  return current;
}
