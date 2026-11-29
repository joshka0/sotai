// @vitest-environment jsdom
/** The kit Pagination (HeroUI): previous/next under a server-paged list; the range text names the navigation. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { Pagination } from './Pagination';
import '../i18n/register';
import { loadLanguage } from '../../i18n/load';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

function renderPager(offset: number, total: number, pageSize = 100) {
  const onOffset = vi.fn();
  render(<Pagination offset={offset} total={total} pageSize={pageSize} onOffset={onOffset} />);

  return onOffset;
}

const prev = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Previous' });

const next = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Next' });

describe('Pagination', () => {
  it('renders nothing when there are no items', () => {
    const { container } = render(<Pagination offset={0} total={0} pageSize={100} onOffset={vi.fn()} />);

    expect(container.firstChild).toBeNull();
  });

  it.each([
    [0, 250, '1–100 of 250'],
    [100, 250, '101–200 of 250'],
    [200, 250, '201–250 of 250'], // the last page is short
    [0, 1, '1–1 of 1'],
    [0, 100, '1–100 of 100'],
  ])('at offset %i of %i it reads %s, and names the navigation with it', (offset, total, range) => {
    renderPager(offset, total);

    expect(screen.getByText(range)).toBeTruthy();
    expect(screen.getByRole('navigation', { name: range })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: /pagination/i })).toBeNull();
  });

  it('disables Previous on the first page and Next on the last, including when the total is exactly one page', () => {
    renderPager(0, 250);
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(false);
    cleanup();

    renderPager(200, 250);
    expect(prev().disabled).toBe(false);
    expect(next().disabled).toBe(true);
    cleanup();

    renderPager(0, 100);
    expect(prev().disabled).toBe(true);
    expect(next().disabled).toBe(true);
  });

  it('moves a page forward and back, and never below offset 0', async () => {
    const forward = renderPager(100, 250);
    await userEvent.click(next());
    expect(forward).toHaveBeenCalledExactlyOnceWith(200);
    cleanup();

    const back = renderPager(100, 250);
    await userEvent.click(prev());
    expect(back).toHaveBeenCalledExactlyOnceWith(0);
    cleanup();

    // A page size that does not divide the offset: the offset clamps at 0, never goes negative.
    const clamped = renderPager(30, 250);
    await userEvent.click(prev());
    expect(clamped).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('presses with Enter and Space when focused, and a disabled button does nothing', async () => {
    const onOffset = renderPager(100, 250);

    next().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onOffset.mock.calls).toEqual([[200], [200]]);
    cleanup();

    const idle = renderPager(0, 250);
    await userEvent.click(prev());
    expect(idle).not.toHaveBeenCalled();
  });

  it('reads in another language (German)', async () => {
    await loadLanguage('de');
    await i18next.changeLanguage('de');
    const de = i18next.getFixedT('de', 'app');

    try {
      renderPager(100, 250);
      expect(screen.getByRole('navigation', { name: String(de('ui.pagination.range', { from: 101, to: 200, total: 250 })) })).toBeTruthy();
      expect(screen.getByRole('button', { name: String(de('ui.pagination.prev')) })).toBeTruthy();
      expect(screen.getByRole('button', { name: String(de('ui.pagination.next')) })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull();
    } finally {
      await i18next.changeLanguage('en');
    }
  });
});
