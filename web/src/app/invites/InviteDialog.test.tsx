// @vitest-environment jsdom
/**
 * "Invite by link": the lifetime is a kit NumberField (default 7 days, 1..INVITE_MAX_LIFETIME_DAYS) and the
 * expiry sent to the server is now + that many days. The space is preset, so no space list is fetched.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import { INVITE_MAX_LIFETIME_DAYS } from '@shared/invites';
import { ToastProvider } from '../ui/Toast';
import { InviteDialog } from './InviteDialog';

const NOW = new Date('2026-10-30T12:00:00.000Z');

const DAY_MS = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

// Only the clock is faked: timers, promises and user events run for real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stubApi() {
  const created: Array<Record<string, unknown>> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const respond = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;

      if (url === '/api/invites' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        created.push(body);

        return respond({ id: 'i1', url: 'https://sotai.example/invite/abc', email: body.email, grants: body.grants, isAdmin: false, expiresAt: body.expiresAt, acceptedAt: null }, 201);
      }

      if (url === '/api/invites') return respond({ invites: [] });

      return respond({ error: 'not found' }, 404);
    }),
  );
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });

  return created;
}

async function openForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <InviteDialog onClose={() => {}} presetSpace={{ space: 'docs', spaceName: 'Docs' }} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Invite by link' }));
  await userEvent.type(screen.getByLabelText(/^Email/), 'olha@example.com');
}

const days = () => screen.getByRole('textbox', { name: 'Expires in, days' }) as HTMLInputElement;

const create = () => screen.getAllByRole('button', { name: 'Invite by link' }).at(-1) as HTMLButtonElement;

describe('InviteDialog lifetime', () => {
  it('starts at 7 days and sends an expiry 7 days from now', async () => {
    const created = stubApi();
    await openForm();
    expect(days().value).toBe('7');

    await userEvent.click(create());

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0].expiresAt).toBe(new Date(NOW.getTime() + 7 * DAY_MS).toISOString());
    expect(created[0].email).toBe('olha@example.com');
  });

  it('sends the lifetime that was typed', async () => {
    const created = stubApi();
    await openForm();

    await userEvent.clear(days());
    await userEvent.type(days(), '30{Enter}');
    await userEvent.click(create());

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0].expiresAt).toBe(new Date(NOW.getTime() + 30 * DAY_MS).toISOString());
  });

  it('cannot create while the lifetime is empty', async () => {
    const created = stubApi();
    await openForm();
    expect(create().disabled).toBe(false);

    await userEvent.clear(days());
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(create().disabled).toBe(true));
    expect(created).toHaveLength(0);
  });

  it('caps a longer lifetime at the maximum', async () => {
    const created = stubApi();
    await openForm();

    await userEvent.clear(days());
    await userEvent.type(days(), '365{Enter}');
    await userEvent.click(create());

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0].expiresAt).toBe(new Date(NOW.getTime() + INVITE_MAX_LIFETIME_DAYS * DAY_MS).toISOString());
  });
});

describe('InviteDialog list', () => {
  it('shows when an invite expires day first under English, not month first', async () => {
    const expiresAt = new Date(2026, 10, 16, 12, 0).toISOString(); // 16 November 2026, local noon
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ invites: [{ id: 'i1', url: 'https://sotai.example/invite/abc', email: 'olha@example.com', grants: [{ node: 'docs', role: 'viewer' }], isAdmin: false, expiresAt, acceptedAt: null }] }),
      }) as Response),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <InviteDialog onClose={() => {}} presetSpace={{ space: 'docs', spaceName: 'Docs' }} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('· until 16 Nov 2026')).toBeTruthy();
  });
});
