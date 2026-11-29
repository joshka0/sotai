import { screen, within } from '@testing-library/react';

/**
 * The toast with exactly this text, or null. Toasts live in React Aria's notification region (the app's
 * ToastProvider), so a match here means the message reached the toast and not some inline text.
 */
export function inToasts(text: string): HTMLElement | null {
  const region = screen.queryByRole('region', { name: /notification/ });

  return region ? within(region).queryByText(text) : null;
}
