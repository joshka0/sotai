// @vitest-environment jsdom
/**
 * The number and date editors of the properties panel are kit controls (NumberField, DateField) that commit when
 * they lose focus or on Enter. Pins what is sent to the server, and that an unchanged field sends nothing.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { PagePropertiesResponse } from '@shared/contracts';
import { ToastProvider } from '../ui/Toast';
import { PropertiesPanel } from './PropertiesPanel';
import '../i18n/register';

const BASE: PagePropertiesResponse = {
  properties: { id: '01ABC', title: 'Roadmap', year: 2026, due: '2026-10-14' },
  types: { id: 'text', title: 'text', year: 'number', due: 'date' },
  foreign: [],
  readOnly: ['id'],
  canEdit: true,
  etag: 'etag-1',
};

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A page whose GET returns `state`; a PUT is answered with the sent map and a new etag. */
function stubNetwork(state: PagePropertiesResponse) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });

      if (url === '/api/pages/p1/properties' && method === 'GET') return json(state);

      if (url === '/api/pages/p1/properties' && method === 'PUT') return json({ ...state, properties: { id: '01ABC', ...body.properties }, etag: 'etag-2' });

      if (url === '/api/spaces/demo/property-types') return json({ types: {}, source: 'sotai', known: [] });

      return json({ error: 'not found' }, 404);
    }),
  );

  return calls;
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <PropertiesPanel pageId="p1" space="demo" canEdit canManageTypes={false} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openPanel() {
  await userEvent.click(await screen.findByRole('button', { name: /^Properties \(\d+\)$/ }));
}

describe('PropertiesPanel number and date editors', () => {
  const puts = (calls: Call[]) => calls.filter((c) => c.method === 'PUT');
  const sentProps = (calls: Call[]) => (puts(calls)[0].body as { properties: Record<string, unknown> }).properties;
  const year = () => screen.getByRole('textbox', { name: 'year' }) as HTMLInputElement;
  const dueSegment = (part: string) => screen.getByRole('spinbutton', { name: `${part}, due` });

  it('sends nothing when the number field is left without a change', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.click(year());
    await userEvent.tab();
    await userEvent.tab();

    expect(puts(calls)).toHaveLength(0);
    expect(year().value).toBe('2026');
  });

  it('commits a typed number as a number when Enter is pressed', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.clear(year());
    await userEvent.type(year(), '2027{Enter}');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(sentProps(calls).year).toBe(2027);
  });

  it('commits a typed number when Tab leaves the field', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.clear(year());
    await userEvent.type(year(), '2030');
    await userEvent.tab();

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(sentProps(calls).year).toBe(2030);
  });

  it('puts the old number back on Escape and sends nothing', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.clear(year());
    await userEvent.type(year(), '1999{Escape}');

    expect(year().value).toBe('2026');
    expect(puts(calls)).toHaveLength(0);
  });

  it('commits null for an emptied number field', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.clear(year());
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(sentProps(calls).year).toBeNull();
  });

  it('keeps a decimal whole: 3.14159 is sent as typed', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.clear(year());
    await userEvent.type(year(), '3.14159{Enter}');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(sentProps(calls).year).toBe(3.14159);
  });

  it('sends nothing when the date field is left without a change', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.click(dueSegment('day'));
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();

    expect(puts(calls)).toHaveLength(0);
  });

  it('commits a changed day as YYYY-MM-DD when Enter is pressed, and puts the old date back on Escape', async () => {
    const calls = stubNetwork(BASE);
    renderPanel();
    await openPanel();

    await userEvent.click(dueSegment('day'));
    await userEvent.keyboard('20{Escape}');
    expect(dueSegment('day').getAttribute('aria-valuenow')).toBe('14');
    expect(puts(calls)).toHaveLength(0);

    await userEvent.click(dueSegment('day'));
    await userEvent.keyboard('20{Enter}');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(sentProps(calls).due).toBe('2026-10-20');
  });
});
