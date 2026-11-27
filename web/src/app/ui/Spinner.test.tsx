// @vitest-environment jsdom
/** The kit Spinner (HeroUI): decorative unless it stands alone and is given a label. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Spinner } from './Spinner';

afterEach(cleanup);

describe('Spinner', () => {
  it('is hidden from assistive technology without a label: no status role, no name', () => {
    const { container } = render(
      <button type="button" disabled>
        <Spinner size="sm" />
        Saving…
      </button>,
    );

    const spinner = container.querySelector('[data-slot="spinner"]')!;
    expect(spinner.getAttribute('aria-hidden')).toBe('true');
    expect(spinner.hasAttribute('role')).toBe(false);
    expect(spinner.hasAttribute('aria-label')).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
    // The button keeps the name its text gives it; the spinner adds nothing to it.
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy();
  });

  it('announces itself as a status named by its label when it stands alone', () => {
    render(<Spinner label="Loading the answer" />);

    const status = screen.getByRole('status', { name: 'Loading the answer' });
    expect(status.getAttribute('aria-hidden')).not.toBe('true');
  });

  it('passes a text color class through so it follows the surrounding color', () => {
    const { container } = render(<Spinner className="text-warning" />);

    expect(container.querySelector('[data-slot="spinner"]')!.className).toContain('text-warning');
  });
});
