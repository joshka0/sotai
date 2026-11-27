import { z } from 'zod';
import { authConfig } from './config.js';
import { beginEmailRefresh, bindMicrosoftTenant, microsoftBindings, publishEmailRefresh, type EmailRefresh } from './emailProofs.js';
import { graphEmailMatch, type EmailBinding, type GraphEmailDomain, type GraphEmailUser } from '../authorization/emailTrustDecision.pure.js';
import * as S from '../authorization/store.js';
import { connectGraph, type GraphClient } from '../entraSync/graphClient.js';
import { assertGeneration } from '../entraSync/runStore.js';
import { queryOne } from '../db/pool.js';
import { graphReadOf, recordGraphDomainRead } from '../integrationHealth/store.js';

const domainSchema = z.object({ id: z.string().min(1), isVerified: z.boolean() });

const userSchema = z.object({ id: z.string().min(1), mail: z.string().nullish(), userPrincipalName: z.string().nullish() });

const userPath = (oid: string) => `/users/${encodeURIComponent(oid)}?$select=id,mail,userPrincipalName`;

export async function refreshMicrosoftSignIn(accountId: string): Promise<void> {
  if (S.transactionClient()) throw new Error('Graph sign-in refresh must run after authTransaction commits.');
  const attempt = await beginEmailRefresh(accountId);

  if (!attempt) return;
  const entra = authConfig().entra!;
  const signal = AbortSignal.timeout(3000);
  let match: ReturnType<typeof graphEmailMatch>;

  try {
    const graph = await connectGraph(entra, attempt.binding.tenant!, { signal, retry: false });
    const user = await graph.find(userPath(attempt.binding.objectId), userSchema);
    const domains = await graph.list('/domains?$select=id,isVerified', domainSchema);
    signal.throwIfAborted();
    match = graphEmailMatch(attempt.binding, user, domains);
  } catch { match = undefined; }

  await publishEmailRefresh(attempt, match);
}

export interface SyncEmailProofs {
  attempts: EmailRefresh[];
  checkedAt: Date;
  observations: Map<string, { user: GraphEmailUser | undefined; domains: GraphEmailDomain[] }>;
}

const key = (tenant: string, oid: string) => `${tenant}:${oid}`;

export async function beginSyncEmailProofs(): Promise<SyncEmailProofs> {
  const attempts: EmailRefresh[] = [];

  for (const binding of await microsoftBindings()) {
    const attempt = await beginEmailRefresh(binding.accountId);

    if (attempt) attempts.push(attempt);
  }

  const checkedAt = (await queryOne<{ now: Date }>('SELECT clock_timestamp() AS now'))!.now;

  return { attempts, checkedAt, observations: new Map() };
}

/** Collect all evidence before account writes; unchanged accounts still have attempts. */
export async function collectSyncEmailProofs(batch: SyncEmailProofs, syncTenant: string, graph: GraphClient | undefined, newOids: string[]): Promise<void> {
  const entra = authConfig().entra!;
  const tenants = new Set([syncTenant, ...batch.attempts.map(a => a.binding.tenant!)]);

  for (const tenant of tenants) {
    const attempts = batch.attempts.filter(a => a.binding.tenant === tenant);

    const oids = new Set([...attempts.map(a => a.binding.objectId), ...(tenant === syncTenant ? newOids : [])]
      .filter(oid => !batch.observations.has(key(tenant, oid))));

    if (!oids.size) continue;

    try {
      let client: GraphClient, domains: GraphEmailDomain[];

      try {
        client = tenant === syncTenant && graph ? graph : await connectGraph(entra, tenant, { retry: false });
        domains = await client.list('/domains?$select=id,isVerified', domainSchema);
        recordGraphDomainRead(tenant, { $: 'ok' });
      } catch (error) { recordGraphDomainRead(tenant, graphReadOf(error)); throw error; }

      for (const oid of oids) {
        try {
          const user = await client.find(userPath(oid), userSchema);
          batch.observations.set(key(tenant, oid), { user, domains });
        } catch { batch.observations.set(key(tenant, oid), { user: undefined, domains: [] }); }
      }
    } catch {
      for (const oid of oids) batch.observations.set(key(tenant, oid), { user: undefined, domains: [] });
    }
  }
}

export async function finishSyncEmailProofs(batch: SyncEmailProofs, generation: number): Promise<void> {
  await S.transaction(async () => {
    await assertGeneration(generation);

    for (const attempt of batch.attempts) {
      const observed = batch.observations.get(key(attempt.binding.tenant!, attempt.binding.objectId));
      await publishEmailRefresh(attempt, observed ? graphEmailMatch(attempt.binding, observed.user, observed.domains) : undefined);
    }
  });
}

export async function establishSyncTenants(batch: SyncEmailProofs, tenant: string, oids: string[], generation: number): Promise<void> {
  await S.transaction(async () => {
    await assertGeneration(generation);

    for (const oid of oids) {
      const missing = await queryOne<{ id: string }>("SELECT id FROM accounts WHERE provider_id='entra' AND account_id=$1 AND tenant_id IS NULL", [oid]);

      if (missing) await publishSyncIdentity(batch, tenant, oid);
    }
  });
}

/** A binding this item created or changed has no older eligible identity to preserve. Runs in that item's transaction. */
export async function publishSyncIdentity(batch: SyncEmailProofs, tenant: string, oid: string): Promise<void> {
  const accountId = await bindMicrosoftTenant(oid, tenant);

  if (!accountId) return;
  const attempt = await beginEmailRefresh(accountId);

  if (!attempt) return;
  attempt.checkedAt = batch.checkedAt;
  const observed = batch.observations.get(key(tenant, oid));
  await publishEmailRefresh(attempt, observed ? graphEmailMatch(attempt.binding, observed.user, observed.domains) : undefined);
}

export async function failSyncEmailProofs(batch: SyncEmailProofs, generation: number): Promise<void> {
  batch.observations.clear();
  await finishSyncEmailProofs(batch, generation);
}

export async function refreshEmailProofsAtStartup(): Promise<void> {
  const entra = authConfig().entra;

  if (!entra) return;
  const bindings: EmailBinding[] = await microsoftBindings();

  for (const tenant of entra.tenantIds) {
    const attempts: EmailRefresh[] = [];

    for (const binding of bindings.filter(b => b.tenant === tenant)) {
      const attempt = await beginEmailRefresh(binding.accountId);

      if (attempt) attempts.push(attempt);
    }

    let graph: GraphClient | undefined;
    let domains: GraphEmailDomain[] = [];
    const signal = AbortSignal.timeout(3000);

    // Verify consent even without accounts, so configuration failure is visible at startup.
    try {
      graph = await connectGraph(entra, tenant, { retry: false, signal });
      domains = await graph.list('/domains?$select=id,isVerified', domainSchema);
      recordGraphDomainRead(tenant, { $: 'ok' });
    } catch (error) {
      // ADR 0036 names the tenant here for the operator; the integration check (ADR 0042) adds the reason and the fix,
      // names the tenant by position only, and the admin page shows them.
      console.warn(`[email-proof] tenant ${tenant}: Graph email verification unavailable; check application consent and permissions.`);
      recordGraphDomainRead(tenant, graphReadOf(error));
    }

    for (const attempt of attempts) {
      const binding = attempt.binding;
      let match: ReturnType<typeof graphEmailMatch>;

      try {
        if (graph) {
          const user = await graph.find(userPath(binding.objectId), userSchema);
          signal.throwIfAborted();
          match = graphEmailMatch(binding, user, domains);
        }
      } catch { match = undefined; }

      await publishEmailRefresh(attempt, match);
    }
  }
}
