// @vitest-environment jsdom
/** First-run choice: a kit RadioGroup of three cards. Pins what a person gets from the keyboard and from Continue. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import { Onboarding } from './Onboarding';
import '../i18n/register';

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Olha', email: 'olha@example.com', isAdmin: true, createdAt: '' }, memberships: {}, logout: () => {}, loggingOut: false }),
}));

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

function renderOnboarding() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;

describe('Onboarding', () => {
  it('offers one radiogroup of three choices with Import from Confluence chosen', () => {
    renderOnboarding();

    expect(screen.getByRole('radiogroup', { name: 'Set up your workspace' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).closest('label')?.textContent)).toEqual(['Import from Confluence', 'Start blank', 'Use a template']);
    expect(radio('Import from Confluence').checked).toBe(true);
  });

  it.each([
    ['Import from Confluence', 'Confluence page URL'],
    ['Start blank', 'Space name'],
    ['Use a template', 'Space name'],
  ])('opens the panel of %s on Continue', async (choice, field) => {
    renderOnboarding();

    await userEvent.click(radio(choice));
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('heading', { name: choice })).toBeTruthy();
    expect(screen.getByLabelText(field)).toBeTruthy();
  });

  it('changes the choice with the arrow keys, and the choice is still there after going back', async () => {
    renderOnboarding();

    await userEvent.tab();
    expect(document.activeElement).toBe(radio('Import from Confluence'));
    await userEvent.keyboard('{ArrowDown}');
    expect(radio('Start blank').checked).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('heading', { name: 'Start blank' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(radio('Start blank').checked).toBe(true);
  });
});
