// @vitest-environment jsdom
/** The kit ConfirmDialog (HeroUI AlertDialog): the confirm/cancel contract callers rely on, including the kit's own Escape and backdrop behaviour. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

function renderDialog(props: Partial<ConfirmDialogProps> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();

  const utils = render(
    <ConfirmDialog title="Delete page?" onConfirm={onConfirm} onCancel={onCancel} {...props}>
      The page &quot;Q3 roadmap&quot; moves to the trash.
    </ConfirmDialog>,
  );

  return { ...utils, onConfirm, onCancel };
}

const dialog = () => screen.getByRole('alertdialog', { name: 'Delete page?' });

describe('ConfirmDialog', () => {
  it('is an alertdialog named by its title, not a plain dialog', () => {
    renderDialog();

    expect(dialog()).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(dialog()).getByText(/moves to the trash/)).toBeTruthy();
  });

  it('cancels once on Escape, also while busy', async () => {
    const idle = renderDialog();
    await userEvent.keyboard('{Escape}');
    expect(idle.onCancel).toHaveBeenCalledTimes(1);
    expect(idle.onConfirm).not.toHaveBeenCalled();
    cleanup();

    const busy = renderDialog({ busy: true });
    await userEvent.keyboard('{Escape}');
    expect(busy.onCancel).toHaveBeenCalledTimes(1);
  });

  it('cancels on a click on the backdrop but not on a click inside the dialog', async () => {
    const { onCancel } = renderDialog();

    await userEvent.click(within(dialog()).getByText(/moves to the trash/));
    expect(onCancel).not.toHaveBeenCalled();

    await userEvent.click(document.querySelector('[data-slot="alert-dialog-backdrop"]')!);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('cancels through the X close button, which is named Close', async () => {
    const { onCancel, onConfirm } = renderDialog();

    await userEvent.click(within(dialog()).getByRole('button', { name: 'Close' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms with the default label, and with a caller label instead', async () => {
    const first = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(first.onConfirm).toHaveBeenCalledTimes(1);
    expect(first.onCancel).not.toHaveBeenCalled();
    cleanup();

    const second = renderDialog({ confirmLabel: 'Move to trash' });
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Move to trash' }));
    expect(second.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('while busy shows Please wait and disables confirm, but Cancel still works', async () => {
    const { onConfirm, onCancel } = renderDialog({ busy: true, confirmLabel: 'Move to trash' });

    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Please wait…' });
    expect(screen.queryByRole('button', { name: 'Move to trash' })).toBeNull();
    expect(confirm.disabled).toBe(true);
    await userEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();

    const cancel = screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' });
    expect(cancel.disabled).toBe(false);
    await userEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows a danger tile and a danger confirm button when destructive, and neither otherwise', () => {
    const destructive = renderDialog({ destructive: true });
    expect(document.querySelector('[data-slot="alert-dialog-icon"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toContain('button--danger');
    destructive.unmount();

    renderDialog();
    expect(document.querySelector('[data-slot="alert-dialog-icon"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toContain('button--primary');
  });

  it('keeps focus inside the dialog on open and on Tab, and gives it back to the opener when it unmounts', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { unmount } = renderDialog();

    expect(dialog().contains(document.activeElement)).toBe(true);

    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(dialog().contains(document.activeElement)).toBe(true);
    }

    unmount();
    await waitFor(() => expect(document.activeElement).toBe(opener));
    opener.remove();
  });

  it('renders in a portal on document.body, outside a caller subtree', () => {
    render(
      <div data-testid="caller" style={{ backdropFilter: 'blur(4px)' }}>
        <ConfirmDialog title="Delete page?" onConfirm={vi.fn()} onCancel={vi.fn()}>
          Body
        </ConfirmDialog>
      </div>,
    );

    expect(screen.getByTestId('caller').contains(dialog())).toBe(false);
    expect(document.body.contains(dialog())).toBe(true);
  });

  it('leaves no scroll lock and no hidden app root once the caller unmounts it after a confirm', async () => {
    function Caller({ open }: { open: boolean }) {
      return (
        <div data-testid="app-root">
          <button type="button">Delete</button>
          {open && (
            <ConfirmDialog title="Delete page?" onConfirm={vi.fn()} onCancel={vi.fn()}>
              Body
            </ConfirmDialog>
          )}
        </div>
      );
    }

    const { rerender } = render(<Caller open />);
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull(); // the app is inert behind the dialog

    rerender(<Caller open={false} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.documentElement.style.overflow).not.toBe('hidden');
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(document.querySelectorAll('[aria-hidden="true"]:not([data-focus-scope-start]):not([data-focus-scope-end])').length).toBe(0);
  });
});
