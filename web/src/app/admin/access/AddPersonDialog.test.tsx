// @vitest-environment jsdom
/**
 * Round 27 §6.4 / §11.4 acceptance criterion: "The 'Add a person' dialog
 * creates a user and three accesses with one save". An account is created
 * only by invitation now: the dialog posts to /api/invites with the
 * memberships.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AccessMatrixResponse } from '@shared/contracts';
import { ToastProvider } from '../../ui/Toast';
import { AddPersonDialog } from './AddPersonDialog';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const MATRIX: AccessMatrixResponse = {
  users: [{ id: 'u-1', name: 'Maria', email: 'maria@t.local', isAdmin: false, disabled: false }],
  spaces: [
    { slug: 'eng', name: 'Engineering', visibility: 'private' },
    { slug: 'sales', name: 'Sales', visibility: 'private' },
  ],
  roles: { 'u-1': { eng: 'editor', sales: 'viewer' } },
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response;
}

function stubApi() {
  const calls: { url: string; body: unknown }[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (init?.body) calls.push({ url, body: JSON.parse(init.body as string) });

    if (url === '/api/spaces') return jsonResponse({spaces:MATRIX.spaces});

    if (url === '/api/invites' && init?.method === 'POST') {
      return jsonResponse({
        id: 'inv-1',
        url: 'https://sotai.example/invite/abc',
        grants: [],
        isAdmin: false,
        email: 'invitee@t.local',
        expiresAt: new Date().toISOString(),
        acceptedAt: null,
        createdBy: 'admin-1',
        createdAt: new Date().toISOString(),
        revokedAt: null,
      });
    }

    return jsonResponse({ error: 'not found' }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });

  return { fetchMock, calls };
}

function renderDialog(onClose = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AddPersonDialog onClose={onClose} />
      </ToastProvider>
    </QueryClientProvider>,
  );

  return { onClose };
}

describe('AddPersonDialog', () => {
  it('invite path: posts to /api/invites instead, with the same memberships shape, and shows the reveal box', async () => {
    const { calls } = stubApi();
    renderDialog();

    await screen.findByText('Add a space');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invitee@t.local' } });

    fireEvent.click(screen.getByText('Add a space'));
    fireEvent.change(screen.getByLabelText('Space'), { target: { value: 'sales' } });

    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => expect(screen.getByText('The link was created and already copied to the clipboard.')).toBeTruthy());

    const inviteCall = calls.find((c) => c.url === '/api/invites');
    expect(inviteCall).toBeTruthy();
    expect((inviteCall!.body as { grants: unknown[] }).grants).toEqual([{ node: 'sales', role: 'viewer' }]);
    expect(calls.some((c) => c.url === '/api/users')).toBe(false);
  });
});
