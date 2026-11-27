// @vitest-environment jsdom
/**
 * The board's export menu closes on a press outside it. A kit Button (React Aria) stops its mousedown from
 * bubbling, so the board's other controls built on one (fit to screen, the mode toggle) must still close it.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { Button } from '../app/ui/Button';
import { BoardExportMenu } from './BoardExportMenu';
import './i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

async function openMenu() {
  render(
    <div>
      <Button>Fit to screen</Button>
      <p>Board</p>
      <BoardExportMenu onExportPng={vi.fn(async () => {})} onExportSvg={vi.fn(async () => {})} onCopyToClipboard={vi.fn(async () => {})} />
    </div>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Export' }));
  expect(screen.getByRole('menu')).toBeTruthy();
}

describe('BoardExportMenu outside press', () => {
  it('closes on a press on a kit Button outside it', async () => {
    await openMenu();

    await userEvent.click(screen.getByRole('button', { name: 'Fit to screen' }));

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on a press on plain content outside it', async () => {
    await openMenu();

    await userEvent.click(screen.getByText('Board'));

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('stays open on a press on its own menu item that keeps it open', async () => {
    await openMenu();

    await userEvent.click(screen.getByRole('menuitem', { name: /Copy/ }));

    expect(screen.getByRole('menu')).toBeTruthy();
  });
});
