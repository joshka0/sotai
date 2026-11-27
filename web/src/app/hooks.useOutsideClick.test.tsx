// @vitest-environment jsdom
/**
 * useOutsideClick closes popovers (notifications, connectivity, properties, recent changes). A HeroUI / React Aria
 * Button stops its pointerdown from bubbling, so a press on one outside a popover must still close it: the
 * listener has to run in the capture phase.
 */
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './ui/Button';
import { useOutsideClick } from './hooks';

afterEach(cleanup);

/** A popover with its trigger and panel as the two refs, like NotificationsBell. */
function Popover({ onOutside }: { onOutside: () => void }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useOutsideClick([triggerRef, panelRef], onOutside);

  return (
    <>
      <button type="button" ref={triggerRef}>Notifications</button>
      <div ref={panelRef}>
        <Button>Mark all read</Button>
        <p>Nothing new</p>
      </div>
    </>
  );
}

function Page({ onOutside, showPopover = true }: { onOutside: () => void; showPopover?: boolean }) {
  return (
    <div>
      {showPopover && <Popover onOutside={onOutside} />}
      <Button>Share</Button>
      <p>Page text</p>
    </div>
  );
}

describe('useOutsideClick', () => {
  it('fires on a press on a kit Button outside every ref, although that button stops the event from bubbling', async () => {
    const onOutside = vi.fn();
    render(<Page onOutside={onOutside} />);

    await userEvent.click(screen.getByRole('button', { name: 'Share' }));

    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('fires on a press on plain text outside every ref', async () => {
    const onOutside = vi.fn();
    render(<Page onOutside={onOutside} />);

    await userEvent.click(screen.getByText('Page text'));

    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('does not fire on a press inside either ref, also on a kit Button inside the panel', async () => {
    const onOutside = vi.fn();
    render(<Page onOutside={onOutside} />);

    await userEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    await userEvent.click(screen.getByText('Nothing new'));

    expect(onOutside).not.toHaveBeenCalled();
  });

  it('stops listening once the popover is unmounted', async () => {
    const onOutside = vi.fn();
    const { rerender } = render(<Page onOutside={onOutside} />);

    rerender(<Page onOutside={onOutside} showPopover={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    await userEvent.click(screen.getByText('Page text'));

    expect(onOutside).not.toHaveBeenCalled();
  });
});
