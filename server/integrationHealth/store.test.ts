import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Invented tenants and a fake Graph: no real directory is reached.
const TENANTS = ['tenant-one.example', 'tenant-two.example'];

const GRAPH = 'http://graph.acme.example/v1.0';

const ISSUER = 'http://login.acme.example/tenant-one.example/v2.0';

const SECRET = 'invented-client-secret';

const saved = { ...process.env };

process.env.ENTRA_TENANT_ID = TENANTS.join(',');

process.env.ENTRA_CLIENT_ID = 'client-id';

process.env.ENTRA_CLIENT_SECRET = SECRET;

process.env.ENTRA_GRAPH_URL = GRAPH;

process.env.ENTRA_ISSUER = ISSUER;

const { __resetAuthConfigForTests } = await import('../auth/config.js');

const { integrationHealth } = await import('./store.js');

const { runIntegrationChecks } = await import('./run.js');

/** A fake Graph: each tenant's token answer and domain answer. */
function graph(answers: Record<string, { token?: number; domains?: number | 'refused' | 'not-a-list' }>) {
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
    const url = String(input);

    if (url.includes('/oauth2/v2.0/token')) {
      const tenant = TENANTS.find(t => url.includes(`/${t}/`))!;
      const status = answers[tenant]?.token ?? 200;
      current = tenant;

      return new Response(JSON.stringify(status === 200 ? { access_token: `token-${tenant}` } : { error: 'invalid_client' }), { status });
    }

    const domains = answers[current]?.domains ?? 200;

    if (domains === 'refused') throw new TypeError('fetch failed');

    if (domains === 'not-a-list') return new Response(JSON.stringify({ unexpected: true }), { status: 200 });

    return new Response(JSON.stringify(domains === 200 ? { value: [{ id: `${current}.acme.example`, isVerified: true }] } : { error: { message: `secret body of ${current}` } }), { status: domains });
  }));
}

let current = '';

beforeAll(() => { __resetAuthConfigForTests(); });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

afterAll(() => { process.env = saved; __resetAuthConfigForTests(); });

describe('ADR 0042 the recorded integration checks', () => {
  it('reports every tenant as unknown before a check runs (H06)', () => {
    expect(integrationHealth()).toEqual({
      emailSharing: true,
      checks: [1, 2].map(n => ({ kind: 'graph-domains', label: `Microsoft Graph domain read, tenant ${n} of 2`, permission: 'Domain.Read.All',
        state: 'unknown', checkedAt: null, reason: 'The check has not run since the server started.', fix: null })),
    });
  });

  it('keeps one entry per tenant, logs one alertable line without secrets, and the last outcome wins (H01, H05, H07, H10, H11)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    graph({ 'tenant-two.example': { domains: 403 } });
    let health = await runIntegrationChecks();
    expect(health.checks.map(check => check.state)).toEqual(['ok', 'failing']);
    expect(health.emailSharing).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    const line = String(error.mock.calls[0]![0]);
    expect(line).toMatch(/^\[integration-health\] failing: Microsoft Graph domain read, tenant 2 of 2\. .*Domain\.Read\.All.* Fix: Grant admin consent/);

    for (const secret of [...TENANTS, SECRET, 'token-', 'secret body', 'acme.example']) expect(line).not.toContain(secret);
    expect(JSON.stringify(health)).not.toMatch(/tenant-(one|two)\.example|invented-client-secret/);

    graph({});
    health = await runIntegrationChecks();
    expect(health.checks[1]).toMatchObject({ state: 'ok', reason: null, fix: null });
    expect(health.checks[1]!.checkedAt).not.toBeNull();
    expect(health.emailSharing).toBe(true);
  });

  it('classifies a rejected token as failing and an outage or a body that is not a list as unknown (H02, H03, H04)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    graph({ 'tenant-one.example': { token: 401 }, 'tenant-two.example': { domains: 'refused' } });
    let health = await runIntegrationChecks();
    expect(health.checks.map(check => check.state)).toEqual(['failing', 'unknown']);
    expect(health.checks[0]!.fix).toContain('ENTRA_CLIENT_SECRET');
    graph({ 'tenant-one.example': { domains: 'not-a-list' }, 'tenant-two.example': { domains: 503 } });
    health = await runIntegrationChecks();
    expect(health.checks.map(check => check.state)).toEqual(['unknown', 'unknown']);
    expect(health.emailSharing).toBe(true);
  });
});
