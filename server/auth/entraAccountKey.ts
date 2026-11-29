/**
 * One-time rekey of Entra accounts from the pairwise `sub` to the Entra object
 * id (`oid`), the key that betterAuth.ts `accountSubject` uses since 70413a1
 * and that SCIM sends as externalId (INTENT rule 98). An account that signed
 * in before that commit is keyed by `sub`; its stored ID token holds `oid`.
 *
 * Removal condition: delete this module and its call in server/index.ts once
 * the production instance has booted a release with it and logged
 * "[entra-rekey] rekeyed 0, unresolved 0".
 */
import { decryptOAuthToken } from 'better-auth/oauth2';
import { decodeJwt } from 'jose';
import { query } from '../db/pool.js';
import { getAuth } from './betterAuth.js';
import { ENTRA_PROVIDER_ID } from './config.js';

const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function rekeyEntraAccounts(): Promise<void> {
  const rows = await query<{ id: string; account_id: string; id_token: string | null }>(
    'SELECT id, account_id, id_token FROM accounts WHERE provider_id = $1', [ENTRA_PROVIDER_ID]);

  const pending = rows.filter(r => !OBJECT_ID.test(r.account_id));

  if (pending.length === 0) return;
  // decryptOAuthToken takes the unspecialised AuthContext; Sotai's context is the same object with narrower option types.
  const ctx = (await getAuth().$context) as unknown as Parameters<typeof decryptOAuthToken>[1];
  let rekeyed = 0;
  const unresolved: string[] = [];

  for (const row of pending) {
    let oid: unknown;

    try { oid = row.id_token ? decodeJwt(await decryptOAuthToken(row.id_token, ctx)).oid : undefined; } catch { oid = undefined; }

    if (typeof oid !== 'string' || !OBJECT_ID.test(oid)) { unresolved.push(row.id); continue; }

    const updated = await query<{ id: string }>(
      `UPDATE accounts SET account_id = $2, updated_at = now() WHERE id = $1
         AND NOT EXISTS (SELECT 1 FROM accounts WHERE provider_id = $3 AND account_id = $2) RETURNING id`,
      [row.id, oid.toLowerCase(), ENTRA_PROVIDER_ID]);

    if (updated.length) rekeyed++; else unresolved.push(row.id);
  }

  // Account row ids only: no email, name or token reaches the log.
  console.log(`[entra-rekey] rekeyed ${rekeyed}, unresolved ${unresolved.length}${unresolved.length ? ` (account ids: ${unresolved.join(', ')})` : ''}`);
}
