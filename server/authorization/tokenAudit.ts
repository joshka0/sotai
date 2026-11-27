import type { PoolClient } from 'pg';

export async function tokenAuditName(client: PoolClient, credentialId: string): Promise<string> {
  if (credentialId.startsWith('oauth:')) {
    const row = await client.query<{ name: string | null; client_id: string }>(
      'SELECT c.name,c.client_id FROM oauth_consents o JOIN oauth_clients c USING(client_id) WHERE o.id::text=$1', [credentialId.slice(6)],
    );

    return row.rows[0]?.name ?? row.rows[0]?.client_id ?? credentialId;
  }

  if (credentialId.startsWith('entra:')) return credentialId.split(':')[1];
  const row = await client.query<{ name: string | null }>('SELECT name FROM api_keys WHERE id=$1', [credentialId]);

  return row.rows[0]?.name ?? credentialId;
}
