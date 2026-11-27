// @vitest-environment jsdom
/**
 * MenuSection (HeroUI-styled groups inside the popover Menu): a screen reader gets a named group per titled
 * section, and an item inside a section still selects and closes the menu.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Menu, MenuItem, MenuSection } from './Menu';

afterEach(cleanup);

async function openMenu(onSelect = vi.fn()) {
  render(
    <Menu triggerLabel="User menu" trigger="Меню">
      {(close) => (
        <>
          <MenuItem onSelect={() => {}}>Settings</MenuItem>
          <MenuSection title="Tools">
            <MenuItem
              onSelect={() => {
                close();
                onSelect('tokens');
              }}
            >
              API tokens
            </MenuItem>
            <MenuItem onSelect={() => onSelect('trash')}>Trash</MenuItem>
          </MenuSection>
          <MenuSection>
            <MenuItem onSelect={() => onSelect('signout')}>Sign out</MenuItem>
          </MenuSection>
        </>
      )}
    </Menu>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'User menu' }));

  return onSelect;
}

describe('MenuSection', () => {
  it('is a group inside the menu, named by its title; a section without a title is an unnamed group', async () => {
    await openMenu();

    const menu = screen.getByRole('menu');
    const groups = within(menu).getAllByRole('group');
    expect(groups).toHaveLength(2);
    expect(screen.getByRole('group', { name: 'Tools' })).toBe(groups[0]);
    expect(groups[1].getAttribute('aria-labelledby')).toBeNull();
    expect(groups[1].getAttribute('aria-label')).toBeNull();
    expect(within(groups[0]).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['API tokens', 'Trash']);
    expect(within(groups[1]).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Sign out']);
  });

  it('leaves an item outside every section as a plain menu item', async () => {
    await openMenu();

    const settings = screen.getByRole('menuitem', { name: 'Settings' });
    expect(settings.closest('[role="group"]')).toBeNull();
  });

  it('runs onSelect from an item inside a section, and close() from there closes the menu', async () => {
    const onSelect = await openMenu();

    await userEvent.click(screen.getByRole('menuitem', { name: 'Trash' }));
    expect(onSelect).toHaveBeenLastCalledWith('trash');
    expect(screen.getByRole('menu')).toBeTruthy(); // this item did not call close()

    await userEvent.click(screen.getByRole('menuitem', { name: 'API tokens' }));
    expect(onSelect).toHaveBeenLastCalledWith('tokens');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
