// @vitest-environment jsdom
// ADR 0042 H17: the React Access page's host starts the Foldkit runtime, which reads the route and draws the section.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import '../../i18n/register';
import { text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { IntegrationChecksHost } from './IntegrationChecksHost';
import { INTEGRATION_HEALTH_URL, type Check } from './model';

beforeAll(useEnglish);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const FAILING: Check = {
  kind: 'graph-domains', label: 'Microsoft Graph domain read (tenant 2 of 3)', permission: 'Domain.Read.All', state: 'failing',
  checkedAt: '2026-11-10T09:00:00.000Z', reason: 'Graph refused GET /domains (403).', fix: 'Grant admin consent for Domain.Read.All.',
};

describe('ADR 0042 the Integration checks host', () => {
  it('reads the route and shows a failing check (H17)', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ checks: [FAILING], emailSharing: false }), { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    render(<IntegrationChecksHost />);
    expect(await screen.findByRole('heading', { name: text('integrationHealth.title') })).toBeTruthy();
    expect(screen.getByText(FAILING.label)).toBeTruthy();
    expect(fetch.mock.calls.map(call => String((call as unknown[])[0]))).toEqual([INTEGRATION_HEALTH_URL]);
  });
});
