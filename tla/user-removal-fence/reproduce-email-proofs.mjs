// Run only against a disposable database. See review-email-proofs.md.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setUpTestSchema } from '../../server/db/testSchema.ts';
import { query, queryOne } from '../../server/db/pool.ts';
import * as S from '../../server/authorization/store.ts';
import { createUser, updateUser } from '../../server/auth/store.ts';
import { removeUser } from '../../server/authorization/removeUser.ts';
import { beginSyncEmailProofs, finishSyncEmailProofs } from '../../server/auth/graphEmailProofs.ts';
import { startGeneration } from '../../server/entraSync/runStore.ts';
import { applyItem } from '../../server/entraSync/apply.ts';
import { snapshot } from '../../server/authz/replay.ts';
import { flag } from '../../server/authz/facts.ts';
import { bindMicrosoftTenant, beginEmailRefresh, publishEmailRefresh } from '../../server/auth/emailProofs.ts';

process.env.FOLIO_SECRET = 'disposable-removal-reproduction-only';
process.env.ENTRA_TENANT_ID = 'test-tenant';
process.env.ENTRA_CLIENT_ID = 'test-client';
process.env.ENTRA_CLIENT_SECRET = 'disposable-test-value';

const teardown = await setUpTestSchema();
const report = { head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  writerSha256: createHash('sha256').update(readFileSync(new URL('../../server/auth/emailProofs.ts', import.meta.url))).digest('hex'), cases: [] };
const actor = { $: 'Person', id: 1 };

// The fixtures have no sessions. Commit the real kernel and database disable
// steps without starting Better Auth's unrelated deferred session cleanup.
async function disable(userId) {
  await S.transaction(async () => {
    await S.apply(actor, { $: 'DisableUser', user: await S.id('user', userId) });
    await updateUser(userId, { disabled: true });
  });
}

async function seed(label, synced = false) {
  return S.transaction(async () => {
    const user = await createUser({ email: `${label}@example.com`, name: 'Test member', isAdmin: false });
    const nat = await S.allocate('user', user.id);
    await S.apply({ $: 'SignIn' }, { $: 'FirstSignIn', user: nat, synced, invitation: { $: 'None' } });
    const account = await queryOne(`INSERT INTO accounts (account_id,provider_id,user_id,tenant_id,created_at,updated_at)
      VALUES ($1,'entra',$2,'test-tenant',now(),now()) RETURNING id`, [`object-${label}`, user.id]);
    return { user, accountId: account.id };
  });
}

function observe(batch) {
  for (const attempt of batch.attempts) {
    batch.observations.set(`${attempt.binding.tenant}:${attempt.binding.objectId}`, {
      user: { id: attempt.binding.objectId, mail: attempt.binding.email },
      domains: [{ id: 'example.com', isVerified: true }],
    });
  }
}

try {
  const bootstrapId = await S.external('user', 1);
  await query(`INSERT INTO users(id,email,name,is_admin,is_system)
    VALUES ($1,'bootstrap@example.com','Fixture admin',true,true)`, [bootstrapId]);
  // Smallest control: an enabled owner gets one proof through the sync shell.
  const control = await seed('enabled');
  const generation = await startGeneration();
  const enabledBatch = await beginSyncEmailProofs();
  observe(enabledBatch);
  await finishSyncEmailProofs(enabledBatch, generation);
  assert.equal((await queryOne('SELECT count(*)::int AS n FROM account_email_proofs WHERE user_id=$1', [control.user.id])).n, 1);
  report.cases.push({ case: 'enabled-control', passed: true });

  // A local disable commits before the scheduled refresh begins.
  const disabled = await seed('disabled');
  await disable(disabled.user.id);
  const before = await queryOne('SELECT email_refresh_generation::int AS generation FROM accounts WHERE id=$1', [disabled.accountId]);
  const batch = await beginSyncEmailProofs();
  observe(batch);
  await finishSyncEmailProofs(batch, generation);
  const after = await queryOne(`SELECT a.email_refresh_generation::int AS generation,u.disabled,
    (SELECT count(*)::int FROM account_email_proofs p WHERE p.account_id=a.id) AS proofs
    FROM accounts a JOIN users u ON u.id=a.user_id WHERE a.id=$1`, [disabled.accountId]);
  const facts = snapshot((await S.current()).state);
  const nat = await S.id('user', disabled.user.id);
  report.cases.push({ case: 'locally-disabled-before-refresh', before: before.generation, after: after.generation,
    disabled: after.disabled, knownUser: flag(facts, { $: 'KnownUser' }, nat),
    userDeleted: flag(facts, { $: 'UserDeleted' }, nat), proofs: after.proofs });

  const late = await seed('disabled-after-start');
  const attempt = await beginEmailRefresh(late.accountId);
  assert.ok(attempt);
  await disable(late.user.id);
  await publishEmailRefresh(attempt, { attribute: 'mail', value: late.user.email, domain: 'example.com' });
  const lateProofs = (await queryOne('SELECT count(*)::int AS n FROM account_email_proofs WHERE user_id=$1', [late.user.id])).n;
  report.cases.push({ case: 'disable-before-publish', proofs: lateProofs });

  const tenant = await seed('disabled-tenant');
  await query('UPDATE accounts SET tenant_id=NULL WHERE id=$1', [tenant.accountId]);
  await disable(tenant.user.id);
  const tenantResult = await S.transaction(() => bindMicrosoftTenant('object-disabled-tenant', 'test-tenant', tenant.user.id));
  const tenantRow = await queryOne('SELECT tenant_id FROM accounts WHERE id=$1', [tenant.accountId]);
  report.cases.push({ case: 'disabled-tenant-binding', returnedAccount: tenantResult !== undefined, tenant: tenantRow.tenant_id });

  // Removal commits between refresh admission and proof publication.
  const removed = await seed('removed');
  const pending = await beginSyncEmailProofs();
  observe(pending);
  assert.ok(pending.attempts.some(a => a.binding.accountId === removed.accountId));
  await removeUser(actor, removed.user.id);
  await finishSyncEmailProofs(pending, generation);
  const remaining = await queryOne(`SELECT
    (SELECT count(*)::int FROM accounts WHERE user_id=$1) AS accounts,
    (SELECT count(*)::int FROM account_email_proofs WHERE user_id=$1) AS proofs`, [removed.user.id]);
  assert.deepEqual(remaining, { accounts: 0, proofs: 0 });
  report.cases.push({ case: 'removal-before-publish', ...remaining, passed: true });

  // Migration 074 invalidates existing evidence even after local disable.
  const renamed = await seed('disabled-email-update', true);
  const initial = await beginEmailRefresh(renamed.accountId);
  assert.ok(initial);
  await publishEmailRefresh(initial, { attribute: 'mail', value: renamed.user.email, domain: 'example.com' });
  assert.equal((await queryOne('SELECT count(*)::int AS n FROM account_email_proofs WHERE user_id=$1', [renamed.user.id])).n, 1);
  await disable(renamed.user.id);
  assert.equal((await queryOne('SELECT count(*)::int AS n FROM account_email_proofs WHERE user_id=$1', [renamed.user.id])).n, 1,
    'Local disable must leave a published proof for the email-change trigger to erase');

  const personalTables = [
    'sessions', 'oauth_access_tokens', 'oauth_refresh_tokens', 'oauth_consents', 'oauth_clients',
    'ai_message_feedback', 'ai_conversation_surveys', 'ai_unanswered_questions', 'ai_runs', 'ai_conversations',
    'git_credentials', 'confluence_credentials', 'user_assistant_settings', 'notifications',
    'stars', 'saved_searches', 'page_access_grants', 'space_members', 'asset_upload_sessions', 'import_jobs',
  ];
  const personalPredicates = [
    ...personalTables.map(table => [table, 'user_id=$1']),
    ['api_keys', 'reference_id=$1'], ['access_requests', 'requester_user_id=$1'],
    ['share_links', 'created_by=$1'], ['invites', 'created_by=$1'],
    ['ai_messages', 'conversation_id IN (SELECT id FROM ai_conversations WHERE user_id=$1)'],
    ['asset_upload_chunks', 'upload_id IN (SELECT upload_id FROM asset_upload_sessions WHERE user_id=$1)'],
    ['asset_upload_reservations', "scope='user:' || $1"],
    ['verifications', 'lower(identifier) IN (lower($2),lower($3)) OR value=$1 OR CASE WHEN pg_input_is_valid(value,\'jsonb\') THEN value::jsonb->>\'userId\'=$1 OR lower(value::jsonb->>\'email\') IN (lower($2),lower($3)) ELSE false END'],
  ];
  const newEmail = 'updated-sync-owner@example.com';
  async function personalRows() {
    const rows = {};
    for (const [table, predicate] of personalPredicates) {
      rows[table] = (await queryOne(`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)), '[]'::jsonb) AS rows
        FROM ${table} t WHERE ${predicate}`, table === 'verifications' ? [renamed.user.id, renamed.user.email, newEmail] : [renamed.user.id])).rows;
    }
    rows.users = (await queryOne("SELECT to_jsonb(u) - 'email' - 'updated_at' AS row FROM users u WHERE id=$1", [renamed.user.id])).row;
    rows.accounts = (await queryOne(`SELECT jsonb_agg(to_jsonb(a) - 'email_binding_revision' - 'email_refresh_generation' ORDER BY id) AS rows
      FROM accounts a WHERE user_id=$1`, [renamed.user.id])).rows;
    return rows;
  }
  const personalBefore = await personalRows();
  const countersBefore = await queryOne(`SELECT email_binding_revision::int AS revision, email_refresh_generation::int AS generation
    FROM accounts WHERE id=$1`, [renamed.accountId]);
  const updated = await applyItem({ kind: 'update', target: renamed.user.id, userId: renamed.user.id,
    oid: 'object-disabled-email-update', email: newEmail }, generation, {
    attempts: [], checkedAt: new Date(), observations: new Map([['test-tenant:object-disabled-email-update', {
      user: { id: 'object-disabled-email-update', mail: newEmail }, domains: [{ id: 'example.com', isVerified: true }],
    }]]),
  });
  const renamedRow = await queryOne('SELECT email,disabled FROM users WHERE id=$1', [renamed.user.id]);
  const triggerProofs = (await queryOne('SELECT count(*)::int AS n FROM account_email_proofs WHERE user_id=$1', [renamed.user.id])).n;
  const countersAfter = await queryOne(`SELECT email_binding_revision::int AS revision, email_refresh_generation::int AS generation
    FROM accounts WHERE id=$1`, [renamed.accountId]);
  assert.equal(updated.changed, true);
  assert.deepEqual(renamedRow, { email: newEmail, disabled: true }, 'The sync profile update remains permitted after local disable');
  assert.equal(triggerProofs, 0, 'Migration 074 exemption: a disabled owner email change must erase the published proof');
  assert.deepEqual(countersAfter, { revision: countersBefore.revision + 1, generation: countersBefore.generation + 1 });
  assert.deepEqual(await personalRows(), personalBefore, 'The sync email update must write no other personal rows');
  report.cases.push({ case: 'disabled-sync-email-trigger-exemption', proofs: triggerProofs,
    countersBefore, countersAfter, unchangedPersonalTables: Object.keys(personalBefore), passed: true });
  console.log(JSON.stringify(report, null, 2));
  assert.equal(after.generation, before.generation, 'ADR 0014: disabled owner must not receive a refresh-generation write');
  assert.equal(after.proofs, 0, 'ADR 0014: disabled owner must not receive a personal proof');
  assert.equal(lateProofs, 0, 'ADR 0014: disable before publish must refuse proof');
  assert.equal(tenantResult, undefined, 'ADR 0014: disabled owner must not receive a tenant binding');
  assert.equal(tenantRow.tenant_id, null);
} finally {
  await teardown();
}
