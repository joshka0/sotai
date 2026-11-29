/** Runs every integration check once and records each outcome (ADR 0042 preflight). */
import { z } from 'zod';
import type { IntegrationHealth } from '../../shared/integrationHealth.js';
import { authConfig } from '../auth/config.js';
import { connectGraph } from '../entraSync/graphClient.js';
import { graphReadOf, integrationHealth, recordGraphDomainRead } from './store.js';

const domainSchema = z.object({ id: z.string().min(1), isVerified: z.boolean() });

/** The same Graph read as the email-proof refresh (auth/graphEmailProofs.ts), for each configured tenant. */
export async function runIntegrationChecks(): Promise<IntegrationHealth> {
  const entra = authConfig().entra;

  for (const tenant of entra?.tenantIds ?? []) {
    try {
      const graph = await connectGraph(entra!, tenant, { retry: false, signal: AbortSignal.timeout(10_000) });
      await graph.list('/domains?$select=id,isVerified', domainSchema);
      recordGraphDomainRead(tenant, { $: 'ok' });
    } catch (error) { recordGraphDomainRead(tenant, graphReadOf(error)); }
  }

  return integrationHealth();
}
