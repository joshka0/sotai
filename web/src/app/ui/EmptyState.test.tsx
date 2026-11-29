// @vitest-environment jsdom
/** The kit EmptyState (HeroUI): one sentence, never HeroUI's English fallback, with the e2e help-gate test id kept on the root. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';

afterEach(cleanup);

describe('EmptyState', () => {
  it('renders exactly the given sentence in one root and none of HeroUI\'s fallback text', () => {
    const { container } = render(<EmptyState title="Deleted pages appear here until you restore or remove them." />);

    const roots = container.querySelectorAll('[data-slot="empty-state"]');
    expect(roots).toHaveLength(1);
    expect(roots[0]!.textContent).toBe('Deleted pages appear here until you restore or remove them.');
    expect(screen.queryByText(/no results found/i)).toBeNull();
  });

  it('puts data-testid on the root only when the caller passes one', () => {
    const { container, rerender } = render(<EmptyState title="Nothing found" data-testid="empty-state" />);
    expect(screen.getByTestId('empty-state')).toBe(container.querySelector('[data-slot="empty-state"]'));

    rerender(<EmptyState title="Nothing found" />);
    expect(screen.queryByTestId('empty-state')).toBeNull();
  });
});
