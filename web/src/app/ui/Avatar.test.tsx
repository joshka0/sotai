// @vitest-environment jsdom
/** The kit Avatar (HeroUI): initials of a name, decorative (the name sits beside it as text). */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Avatar } from './Avatar';

afterEach(cleanup);

const shown = (name: string) => {
  const { container, unmount } = render(<Avatar name={name} />);
  const text = container.querySelector('[data-slot="avatar-fallback"]')!.textContent;
  unmount();

  return text;
};

describe('Avatar', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['Ada', 'AD'],
    ['ada lovelace', 'AL'],
    ['Ada B Lovelace', 'AL'], // first and last word, not the first two
    ['  Ada   Lovelace  ', 'AL'],
    ['Іван Петренко', 'ІП'],
    ['', '?'],
    ['   ', '?'],
  ])('shows the initials of %j as %j', (name, initials) => {
    expect(shown(name)).toBe(initials);
  });

  it('is hidden from assistive technology: no image role and no name', () => {
    const { container } = render(<Avatar name="Ada Lovelace" />);

    expect(screen.queryByRole('img')).toBeNull();
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the icon instead of the initials', () => {
    const { container } = render(<Avatar name="Editors" icon={<svg data-testid="group-icon" />} />);

    expect(screen.getByTestId('group-icon')).toBeTruthy();
    expect(container.textContent).toBe('');
  });
});
