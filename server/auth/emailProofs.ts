import { query, queryOne } from '../db/pool.js';
import * as S from '../authorization/store.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { authConfig } from './config.js';
import { currentSignupState } from './signupState.js';
import { withPersonalDataWrite } from './personalData.js';
import { HttpError } from '../errors.js';
import { emailTrustDecision, mayPublishEmailProof, pinnedBackfillDecision, type EmailBinding, type EmailProof } from '../authorization/emailTrustDecision.pure.js';

interface BindingRow {
  id: string; user_id: string; provider_id: string; account_id: string; tenant_id: string | null;
  email_binding_revision: string; email_refresh_generation: string; email: string; is_system: boolean; has_microsoft: boolean;
}

interface ProofRow {
  account_id: string; user_id: string; source: 'entra_graph' | 'pinned_invite'; canonical_email: string;
  binding_revision: string; checked_at: Date; object_id: string | null; tenant_id: string | null;
  matched_attribute: 'mail' | 'userPrincipalName' | null; matched_value: string | null; verified_domain: string | null;
  invite_id: string | null; inviter_id: string | null;
}

const bindingSelect = `SELECT a.*, u.email, u.is_system,
  EXISTS (SELECT 1 FROM accounts m WHERE m.user_id=u.id AND m.provider_id='entra') AS has_microsoft
  FROM accounts a JOIN users u ON u.id=a.user_id`;

export const toEmailBinding = (r: BindingRow): EmailBinding => ({ accountId: r.id, userId: r.user_id, provider: r.provider_id,
  objectId: r.account_id, tenant: r.tenant_id, email: r.email, revision: r.email_binding_revision });

function toProof(r: ProofRow | undefined): EmailProof | undefined {
  if (!r) return undefined;
  const common = { accountId: r.account_id, userId: r.user_id, email: r.canonical_email, revision: r.binding_revision, checkedAt: r.checked_at.getTime() };

  if (r.source === 'pinned_invite' && r.invite_id && r.inviter_id) return { ...common, source: r.source, inviteId: r.invite_id, inviterId: r.inviter_id };

  if (r.source === 'entra_graph' && r.object_id && r.tenant_id && r.matched_attribute && r.matched_value && r.verified_domain) {
    return { ...common, source: r.source, objectId: r.object_id, tenant: r.tenant_id, attribute: r.matched_attribute, value: r.matched_value, domain: r.verified_domain };
  }

  return undefined;
}

async function admitted(userId: string): Promise<boolean> {
  const facts = snapshot((await S.current()).state), nat = await S.id('user', userId);

  return flag(facts, { $: 'KnownUser' }, nat) && !flag(facts, { $: 'UserDeleted' }, nat);
}

export async function emailResolvedUser(email: string): Promise<{ id: string } | undefined> {
  const rows = await query<BindingRow>(`${bindingSelect} WHERE u.email=$1 AND NOT u.is_system ORDER BY a.id`, [email]);
  const now = (await queryOne<{ now: Date }>('SELECT clock_timestamp() AS now'))!.now.getTime();
  const proofs = await query<ProofRow>(`SELECT p.* FROM account_email_proofs p JOIN users u ON u.id=p.user_id WHERE u.email=$1`, [email]);

  for (const row of rows) {
    const proof = toProof(proofs.find(p => p.account_id === row.id));

    if (emailTrustDecision({ binding: toEmailBinding(row), proof, allowedTenants: authConfig().entra?.tenantIds ?? [], now, hasMicrosoft: row.has_microsoft })) return { id: row.user_id };
  }

  return undefined;
}

export interface EmailRefresh {
  binding: EmailBinding;
  generation: string;
  checkedAt: Date;
}

/** ADR 0014: enter the queue, fence the owner, then lock the account. A refused owner is skipped in a refresh batch. */
async function withAccountWrite<A>(accountId: string, write: (row: BindingRow) => Promise<A>): Promise<A | undefined> {
  return S.transaction(async () => {
    const owner = await queryOne<{ user_id: string }>('SELECT user_id FROM accounts WHERE id=$1', [accountId]);

    if (!owner) return undefined;

    try {
      return await withPersonalDataWrite(owner.user_id, async () => {
        const row = await queryOne<BindingRow>(`${bindingSelect} WHERE a.id=$1 FOR UPDATE OF a`, [accountId]);

        if (!row || row.user_id !== owner.user_id) return undefined;

        return write(row);
      });
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) return undefined;
      throw error;
    }
  });
}

export async function beginEmailRefresh(accountId: string): Promise<EmailRefresh | undefined> {
  return withAccountWrite(accountId, async row => {
    if (row.provider_id !== 'entra' || row.is_system || !row.tenant_id || !authConfig().entra?.tenantIds.includes(row.tenant_id) || !(await admitted(row.user_id))) return undefined;

    const marker = await queryOne<{ generation: string; checked_at: Date }>(`UPDATE accounts SET email_refresh_generation=email_refresh_generation+1
      WHERE id=$1 RETURNING email_refresh_generation AS generation, clock_timestamp() AS checked_at`, [accountId]);

    return { binding: toEmailBinding(row), generation: marker!.generation, checkedAt: marker!.checked_at };
  });
}

export async function microsoftBindings(): Promise<EmailBinding[]> {
  return (await query<BindingRow>(`${bindingSelect} WHERE a.provider_id='entra' AND a.tenant_id IS NOT NULL AND NOT u.is_system ORDER BY a.id`)).map(toEmailBinding);
}

export async function bindMicrosoftTenant(objectId: string, tenant: string, userId?: string): Promise<string | undefined> {
  return S.transaction(async () => {
    const account = await queryOne<{ id: string }>(`SELECT id FROM accounts WHERE provider_id='entra' AND account_id=$1 AND ($2::uuid IS NULL OR user_id=$2)`, [objectId, userId ?? null]);

    if (!account) return undefined;

    return withAccountWrite(account.id, async row => {
      if (row.provider_id !== 'entra' || row.account_id !== objectId || (userId !== undefined && row.user_id !== userId)) return undefined;

      if (row.tenant_id && row.tenant_id !== tenant) {
        await query('UPDATE accounts SET email_refresh_generation=email_refresh_generation+1 WHERE id=$1', [row.id]);
        await query('DELETE FROM account_email_proofs WHERE account_id=$1', [row.id]);

        return undefined;
      }

      if (!row.tenant_id) await query('UPDATE accounts SET tenant_id=$2 WHERE id=$1', [row.id, tenant]);

      return row.id;
    });
  });
}

export async function publishEmailRefresh(attempt: EmailRefresh, match: { attribute: 'mail' | 'userPrincipalName'; value: string; domain: string } | undefined): Promise<void> {
  await withAccountWrite(attempt.binding.accountId, async row => {
    if (!mayPublishEmailProof(attempt.binding.revision, row.email_binding_revision, attempt.generation, row.email_refresh_generation)) return;
    const current = toEmailBinding(row);

    if (current.userId !== attempt.binding.userId || current.objectId !== attempt.binding.objectId || current.tenant !== attempt.binding.tenant
      || current.email.toLowerCase() !== attempt.binding.email.toLowerCase() || current.provider !== 'entra') return;
    await query('DELETE FROM account_email_proofs WHERE account_id=$1', [row.id]);

    if (!match || row.is_system || !(await admitted(row.user_id)) || !current.tenant || !authConfig().entra?.tenantIds.includes(current.tenant)) return;
    await query(`INSERT INTO account_email_proofs (account_id,user_id,source,canonical_email,binding_revision,checked_at,object_id,tenant_id,matched_attribute,matched_value,verified_domain)
      VALUES ($1,$2,'entra_graph',$3,$4,$5,$6,$7,$8,$9,$10)`,
    [row.id, row.user_id, current.email, current.revision, attempt.checkedAt, current.objectId, current.tenant, match.attribute, match.value, match.domain]);
  });
}

export async function capturePinnedAdmission(accountId: string): Promise<void> {
  const grant = currentSignupState()?.grant;

  if (grant?.via !== 'invite') return;
  const row = await queryOne<BindingRow>(`${bindingSelect} WHERE a.id=$1`, [accountId]);

  if (!row || row.provider_id !== 'credential' || row.has_microsoft || row.is_system || !(await admitted(row.user_id))) return;
  const invite = await queryOne<{ created_by: string; email: string; accepted_at: Date | null }>('SELECT created_by,email,accepted_at FROM invites WHERE id=$1', [grant.inviteId]);

  if (!pinnedBackfillDecision(true, true, false, grant.inviter, invite ? { inviter: invite.created_by, email: invite.email, accepted: invite.accepted_at !== null } : undefined, row.email)) return;
  await insertPinned(row, grant.inviteId, grant.inviter);
}

async function insertPinned(row: BindingRow, inviteId: string, inviterId: string, sequence?: string): Promise<void> {
  await withAccountWrite(row.id, async current => {
    if (current.provider_id !== 'credential' || current.has_microsoft || current.is_system || !(await admitted(current.user_id))
      || current.email_binding_revision !== row.email_binding_revision || current.email.toLowerCase() !== row.email.toLowerCase()) return;

    await query(`INSERT INTO account_email_proofs (account_id,user_id,source,canonical_email,binding_revision,checked_at,invite_id,inviter_id,event_sequence)
      VALUES ($1,$2,'pinned_invite',$3,$4,clock_timestamp(),$5,$6,$7) ON CONFLICT (account_id) DO NOTHING`,
    [current.id, current.user_id, current.email, current.email_binding_revision, inviteId, inviterId, sequence ?? null]);
  });
}

export async function backfillPinnedAdmissions(): Promise<void> {
  await S.transaction(async () => {
    const rows = await query<BindingRow>(`${bindingSelect} WHERE a.provider_id='credential' AND NOT u.is_system
      AND NOT EXISTS (SELECT 1 FROM account_email_proofs p WHERE p.account_id=a.id) ORDER BY a.id`);

    for (const row of rows) {
      const known = await admitted(row.user_id);

      if (!known || row.has_microsoft) continue;

      const event = await queryOne<{ inviter: string; sequence: string }>(`SELECT inviter.id AS inviter,l.sequence FROM authorization_log l
        JOIN authorization_ids u ON u.kind='user' AND u.id=$1 AND u.nat::text=l.record->'command'->>'user'
        JOIN authorization_ids inviter ON inviter.kind='user' AND inviter.nat::text=l.record->'command'->'invitation'->'value'->>'inviter'
        WHERE l.record->>'$'='Event' AND l.record->'actor'->>'$'='SignIn' AND l.record->'command'->>'$'='FirstSignIn'
          AND l.record->'command'->'invitation'->>'$'='Some' ORDER BY l.sequence LIMIT 1`, [row.user_id]);

      if (!event) continue;

      const invite = await queryOne<{ id: string; created_by: string; email: string; accepted_at: Date }>(`SELECT id,created_by,email,accepted_at FROM invites
        WHERE created_by::text=$1 AND lower(email)=lower($2) AND email<>'' AND accepted_at IS NOT NULL ORDER BY accepted_at,id LIMIT 1`, [event.inviter, row.email]);

      if (pinnedBackfillDecision(true, known, row.is_system, event.inviter, invite ? { inviter: invite.created_by, email: invite.email, accepted: true } : undefined, row.email) && invite) {
        await insertPinned(row, invite.id, invite.created_by, event.sequence);
      }
    }
  });
}
