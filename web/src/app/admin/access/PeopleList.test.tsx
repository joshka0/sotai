// @vitest-environment jsdom
/** The people list: each row's avatar is decorative, so a row is named by the person, and a person keeps one avatar color. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import i18next from 'i18next';
import type { User } from '@shared/contracts';
import { PeopleList } from './PeopleList';
import '../../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

const user = (id: string, name: string): User => ({ id, name, email: `${id}@acme.test`, isAdmin: false, createdAt: '2026-10-01T00:00:00.000Z' });

const PEOPLE = [user('u-ada', 'Ada Lovelace'), user('u-ivan', 'Іван Петренко'), user('u-grace', 'Grace B Hopper'), user('u-single', 'Madonna')];

function renderList(users: User[]) {
  return render(<PeopleList users={users} currentUserId="u-ada" openId={null} onToggle={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />);
}

const avatarOf = (row: HTMLElement) => row.querySelector('.kit-avatar') as HTMLElement;

describe('PeopleList', () => {
  it('names each row by the person, not by the avatar initials, and hides the avatar', () => {
    renderList(PEOPLE);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    // Accessible name: the aria-hidden avatar's "AL" is not part of it.
    expect(within(rows[0]!).getByRole('button', { name: /^Ada Lovelace/ })).toBeTruthy();
    expect(within(rows[0]!).queryByRole('img')).toBeNull();
    expect(avatarOf(rows[0]!).getAttribute('aria-hidden')).toBe('true');
    expect(avatarOf(rows[0]!).textContent).toBe('AL');
    expect(avatarOf(rows[1]!).textContent).toBe('ІП');
    expect(avatarOf(rows[2]!).textContent).toBe('GH');
    expect(avatarOf(rows[3]!).textContent).toBe('MA');
  });

  it('gives a person the same color on every render, and not one color to everybody', () => {
    const colorsOf = () => screen.getAllByRole('listitem').map((row) => [...avatarOf(row).classList].find((c) => c.startsWith('kit-avatar--') && !/--(sm|md)$/.test(c)));
    const many = Array.from({ length: 12 }, (_, i) => user(`user-${i}`, `Person ${i}`));
    const { unmount } = renderList(many);
    const first = colorsOf();
    unmount();
    renderList([...many].reverse());
    const reversed = colorsOf().reverse();

    expect(reversed).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(1);

    for (const color of first) expect(['kit-avatar--accent', 'kit-avatar--success', 'kit-avatar--warning', 'kit-avatar--muted']).toContain(color);
  });
});
