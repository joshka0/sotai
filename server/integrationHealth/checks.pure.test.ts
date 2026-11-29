import { describe, expect, it } from 'vitest';
import { deployExitCode, EMAIL_SHARING_NOTICE, emailSharingBlocked, graphDomainLabel, graphDomainVerdict, shareNotice } from './checks.pure.js';

describe('ADR 0042 the verdict of one Graph domain read', () => {
  it('names Domain.Read.All for a 403 from GET /domains, and the client credentials for a rejected token (H01, H02)', () => {
    const forbidden = graphDomainVerdict({ $: 'refused', step: 'request', status: 403 });
    expect(forbidden.state).toBe('failing');
    expect(forbidden.reason).toContain('Domain.Read.All');
    expect(forbidden.fix).toBe('Grant admin consent for Domain.Read.All on the app registration.');

    for (const status of [400, 401]) {
      const token = graphDomainVerdict({ $: 'refused', step: 'token', status });
      expect(token.state).toBe('failing');
      expect(token.reason).toContain('client id, client secret or tenant id is wrong');
      expect(token.fix).toMatch(/ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and ENTRA_TENANT_ID/);
    }
  });

  it('is unknown for a transient answer, an unreachable Graph and an unreadable body; ok clears reason and fix (H03, H04)', () => {
    for (const status of [429, 500, 503]) for (const step of ['token', 'request'] as const)
      expect(graphDomainVerdict({ $: 'refused', step, status }).state).toBe('unknown');
    expect(graphDomainVerdict({ $: 'unreachable' }).state).toBe('unknown');
    expect(graphDomainVerdict({ $: 'unreadable' }).state).toBe('unknown');
    expect(graphDomainVerdict({ $: 'ok' })).toEqual({ state: 'ok', reason: null, fix: null });
  });
});

describe('ADR 0042 what follows from the states', () => {
  it('blocks email sharing only while a check fails, and the deploy check exits 0, 1 or 2 (H03, H18, H19, H21)', () => {
    expect([emailSharingBlocked(['ok', 'unknown']), emailSharingBlocked(['ok', 'failing'])]).toEqual([false, true]);
    expect([deployExitCode([]), deployExitCode(['ok']), deployExitCode(['unknown', 'ok']), deployExitCode(['unknown', 'failing'])]).toEqual([0, 0, 2, 1]);
  });

  it('names a tenant by its position only (H07, H11)', () => {
    expect(graphDomainLabel(0, 1)).toBe('Microsoft Graph domain read');
    expect(graphDomainLabel(1, 3)).toBe('Microsoft Graph domain read, tenant 2 of 3');
  });

  it('gives the share notice to an instance admin only, while blocked and with an unresolved email (H22, H23, H24)', () => {
    expect(shareNotice({ isAdmin: true, blocked: true, unresolvedEmails: 1 })).toBe(EMAIL_SHARING_NOTICE);
    expect(shareNotice({ isAdmin: false, blocked: true, unresolvedEmails: 1 })).toBeUndefined();
    expect(shareNotice({ isAdmin: true, blocked: false, unresolvedEmails: 1 })).toBeUndefined();
    expect(shareNotice({ isAdmin: true, blocked: true, unresolvedEmails: 0 })).toBeUndefined();
  });
});
