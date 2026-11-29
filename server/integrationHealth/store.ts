/**
 * The last outcome of each integration check, in this server process's memory (ADR 0042 preflight). The
 * startup email-proof refresh and every directory sync record the Graph domain read here. A restart starts
 * every check as `unknown` until its next run. A failing record writes an error-level log line that an alert
 * can match: `[integration-health] failing`.
 */
import type { IntegrationCheck, IntegrationHealth } from '../../shared/integrationHealth.js';
import { authConfig } from '../auth/config.js';
import { GraphError } from '../entraSync/graphClient.js';
import { DOMAIN_READ_PERMISSION, emailSharingBlocked, graphDomainLabel, graphDomainVerdict, type CheckVerdict, type GraphRead } from './checks.pure.js';

const domainReads = new Map<string, { verdict: CheckVerdict; at: Date }>();

/** What a thrown Graph call says about the read; an error that is not a GraphError counts as unreadable. */
export function graphReadOf(error: unknown): GraphRead {
  if (!(error instanceof GraphError)) return { $: 'unreadable' };
  const failure = error.failure;

  if ('status' in failure) return { $: 'refused', step: failure.step, status: failure.status };

  return failure.step === 'network' ? { $: 'unreachable' } : { $: 'unreadable' };
}

export function recordGraphDomainRead(tenant: string, read: GraphRead, at = new Date()): CheckVerdict {
  const verdict = graphDomainVerdict(read);
  domainReads.set(tenant, { verdict, at });
  const tenants = authConfig().entra?.tenantIds ?? [];
  const label = graphDomainLabel(Math.max(0, tenants.indexOf(tenant)), tenants.length);

  if (verdict.state === 'failing') console.error(`[integration-health] failing: ${label}. ${verdict.reason} Fix: ${verdict.fix}`);
  else if (verdict.state === 'unknown') console.warn(`[integration-health] unknown: ${label}. ${verdict.reason}`);

  return verdict;
}

export function integrationHealth(): IntegrationHealth {
  const tenants = authConfig().entra?.tenantIds ?? [];

  const checks: IntegrationCheck[] = tenants.map((tenant, position) => {
    const last = domainReads.get(tenant);

    return {
      kind: 'graph-domains',
      label: graphDomainLabel(position, tenants.length),
      permission: DOMAIN_READ_PERMISSION,
      state: last?.verdict.state ?? 'unknown',
      checkedAt: last?.at.toISOString() ?? null,
      reason: last ? last.verdict.reason : 'The check has not run since the server started.',
      fix: last?.verdict.fix ?? null,
    };
  });

  return { checks, emailSharing: !emailSharingBlocked(checks.map(check => check.state)) };
}
