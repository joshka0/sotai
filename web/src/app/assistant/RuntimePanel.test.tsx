// @vitest-environment jsdom
/** The instance assistant runtime: a kit RadioGroup of three runtimes. The model picker follows Bedrock, and Save sends the chosen runtime. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import { ToastProvider } from '../ui/Toast';
import { RuntimePanel } from './RuntimePanel';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubApi(saved: Record<string, unknown>) {
  const puts: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

      if (url === '/api/admin/assistant/runtime' && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        puts.push(body);

        return respond({ ...body, revision: 2 });
      }

      if (url === '/api/admin/assistant/runtime') return respond({ ...saved, revision: 1 });

      return respond({});
    }),
  );

  return puts;
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RuntimePanel />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('RuntimePanel', () => {
  it('offers the three runtimes with the saved one chosen and no model picker while it is not Bedrock', async () => {
    stubApi({ runtime: 'off' });
    renderPanel();

    await screen.findByRole('radiogroup', { name: 'Assistant runtime' });
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['Off', 'Cursor', 'Amazon Bedrock']);
    await waitFor(() => expect((screen.getByRole('radio', { name: 'Off' }) as HTMLInputElement).checked).toBe(true));
    expect(screen.queryByRole('combobox', { name: 'Model' })).toBeNull();
  });

  it('shows the model picker once Bedrock is chosen, and Save sends the runtime with its model', async () => {
    const puts = stubApi({ runtime: 'off' });
    renderPanel();

    await userEvent.click(await screen.findByRole('radio', { name: 'Amazon Bedrock' }));
    expect(screen.getByRole('combobox', { name: 'Model' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(puts).toEqual([{ runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' }]));
  });

  it('sends only the runtime for Cursor', async () => {
    const puts = stubApi({ runtime: 'off' });
    renderPanel();

    await userEvent.click(await screen.findByRole('radio', { name: 'Cursor' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(puts).toEqual([{ runtime: 'cursor' }]));
  });
});
