// @vitest-environment jsdom
/**
 * Round 14 QA fix regression guard: the reported "history window broken" bug
 * root-caused to Modal rendering its `fixed inset-0` overlay INLINE at
 * whatever DOM position the caller happens to occupy — HistoryButton/
 * ShareButton render their panel from *inside* <header>, which has
 * `backdrop-blur` (a `backdrop-filter` other than `none`), and per the CSS
 * spec that makes <header> a containing block for its own `position: fixed`
 * descendants. The overlay was resolving `inset: 0` against the ~55px-tall
 * header box instead of the viewport. createPortal(..., document.body) is
 * the fix (Modal.tsx); this test pins the portal itself, not just the
 * height/scroll behavior added alongside it (jsdom doesn't lay out real
 * boxes, so a containing-block regression wouldn't show up as a visible
 * failure — only as the dialog no longer being a body-level node).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { Modal } from './Modal';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
});

describe('Modal', () => {
  it('portals its dialog out of the caller\'s subtree to a node of document.body', () => {
    const { container } = render(
      // Stands in for a real caller nested under <header>'s backdrop-blur
      // (HistoryButton/ShareButton) — the exact ancestor shape doesn't
      // matter here since a portal bypasses ANY ancestor unconditionally;
      // this is just "some wrapper the dialog must escape".
      <div data-testid="caller-subtree">
        <Modal title="Heading" onClose={vi.fn()}>
          <p>Content</p>
        </Modal>
      </div>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Heading' });
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    // The dialog is not a descendant of any element the caller rendered, so no caller ancestor can contain its fixed overlay.
    expect(screen.getByTestId('caller-subtree').contains(dialog)).toBe(false);
  });

  it('closes on Escape pressed in the dialog, and not on other keys', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Heading" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Heading' });
    dialog.focus();

    fireEvent.keyDown(dialog, { key: 'a' });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from the Close button', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Heading" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a press outside the dialog, on the backdrop', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Heading" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Heading' });

    const press = (target: Element) => { fireEvent.pointerDown(target, { button: 0, pointerType: 'mouse' }); fireEvent.pointerUp(target, { button: 0, pointerType: 'mouse' }); fireEvent.click(target); };

    press(dialog);
    expect(onClose).not.toHaveBeenCalled();

    // The backdrop is the dim area around the dialog: a press there is a press outside it.
    press(dialog.closest('[data-slot="modal-backdrop"]')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
