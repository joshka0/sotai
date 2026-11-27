import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { getPool } from './db/pool.js';
import { createPersonalToken, revokePersonalToken } from './auth/tokens.js';
import { createTestSession } from './auth/testSessions.js';
import { resolveIdentity } from './auth/identity.js';
import { authConfig } from './auth/config.js';
import { MCP_ACCESS_TOKEN_PREFIX } from './auth/betterAuth.js';
import type { User } from '../shared/contracts.js';

export function latch() {
  let release = () => {};

  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { promise, release };
}

// A separate connection represents credential changes committed by another request.
export const external = (sql: string, params: unknown[] = []) => getPool().query(sql, params);

export async function sessionCredential(user: User) {
  const session = await createTestSession(user.id);

  return {
    headers: { cookie: session.cookie, 'x-sotai-expected-principal': `user:${user.id}` },
    token: session.token,
    revoke: () => external('DELETE FROM sessions WHERE token=$1', [session.token]),
  };
}

export async function personalCredential(user: User, cookie: string) {
  const token = await createPersonalToken(user.id, 'Queued credential fixture', ['read', 'write']);
  const headers = { cookie, authorization: `Bearer ${token.token}`, 'x-sotai-expected-principal': `user:${user.id}` };

  if (!(await resolveIdentity(headers, 'rest'))) throw new Error('PAT control did not resolve');

  return {
    headers,
    changes: {
      revoke: () => external('DELETE FROM api_keys WHERE id=$1', [token.id]),
      disable: () => external('UPDATE api_keys SET enabled=false WHERE id=$1', [token.id]),
      expire: () => external("UPDATE api_keys SET expires_at=now()-interval '1 second' WHERE id=$1", [token.id]),
      narrow: () => external(`UPDATE api_keys SET metadata='{"scopes":["read"]}' WHERE id=$1`, [token.id]),
      kernel: () => revokePersonalToken(user.id, token.id),
    },
  };
}

export async function oauthCredential(user: User, cookie: string, options: { register?: boolean } = {}) {
  const client = `queued-${randomUUID()}`,
    raw = randomBytes(32).toString('base64url'),
    hashed = createHash('sha256').update(raw).digest('base64url');

  await external('INSERT INTO oauth_clients(client_id,name,scopes,redirect_uris,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now())', [
    client,
    'Queued credential client',
    JSON.stringify(['read', 'write']),
    JSON.stringify(['https://client.example/callback']),
  ]);
  await external('INSERT INTO oauth_consents(client_id,user_id,scopes,created_at,updated_at) VALUES ($1,$2,$3,now(),now())', [
    client,
    user.id,
    JSON.stringify(['read', 'write']),
  ]);
  await external(
    "INSERT INTO oauth_access_tokens(token,client_id,user_id,resources,expires_at,created_at,scopes) VALUES ($1,$2,$3,$4,now()+interval '1 hour',now(),$5)",
    [hashed, client, user.id, JSON.stringify([authConfig().mcpResource]), JSON.stringify(['read', 'write'])],
  );

  const headers = {
    cookie,
    authorization: `Bearer ${MCP_ACCESS_TOKEN_PREFIX}${raw}`,
    accept: 'application/json, text/event-stream',
    'x-sotai-expected-principal': `user:${user.id}`,
  };

  if (options.register !== false && !(await resolveIdentity(headers, 'mcp'))) throw new Error('OAuth control did not resolve');

  return {
    headers,
    client,
    changes: {
      revoke: () => external('DELETE FROM oauth_access_tokens WHERE token=$1', [hashed]),
      expire: () => external("UPDATE oauth_access_tokens SET expires_at=now()-interval '1 second' WHERE token=$1", [hashed]),
      grant: () => external('DELETE FROM oauth_consents WHERE client_id=$1 AND user_id=$2', [client, user.id]),
      client: () => external('DELETE FROM oauth_clients WHERE client_id=$1', [client]),
      narrow: () => external(`UPDATE oauth_access_tokens SET scopes='["read"]' WHERE token=$1`, [hashed]),
      audience: () => external('UPDATE oauth_access_tokens SET resources=$1 WHERE token=$2', [JSON.stringify(['https://different.example/mcp']), hashed]),
    },
  };
}
