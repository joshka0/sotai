// @vitest-environment jsdom
/**
 * The app Button (HeroUI): the one button of the kit, also in the data tables. These tests pin what the table
 * screens rely on after they moved from their own Button: pressing, disabling, never submitting a form by
 * accident, and the icon-only button's name and tooltip.
 */
import { createRef } from 'react';
import type { FormEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from './Button';

afterEach(cleanup);

describe('Button', () => {
  it('presses on click, Enter and Space, and on a plain DOM click event', async () => {
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Apply</Button>);
    const button = screen.getByRole('button', { name: 'Apply' });

    await userEvent.click(button);
    button.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    fireEvent.click(button);

    expect(onPress).toHaveBeenCalledTimes(4);
  });

  it('is disabled by isDisabled: no press, and the button reports disabled', async () => {
    const onPress = vi.fn();
    render(<Button isDisabled onPress={onPress}>Apply</Button>);
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Apply' });

    await userEvent.click(button);
    fireEvent.click(button);
    button.focus();
    await userEvent.keyboard('{Enter} ');

    expect(button.disabled).toBe(true);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('does not submit the form around it unless it is asked to', async () => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const onPress = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Button onPress={onPress}>Add filter</Button>
        <Button type="submit">Save</Button>
      </form>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Add filter' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('names a text button with an icon by its label alone', () => {
    render(
      <Button variant="ghost">
        <Plus size={12} />
        Add sort
      </Button>,
    );

    expect(screen.getByRole('button', { name: 'Add sort' })).toBeTruthy();
  });

  it('hands its ref to the button element, so a panel can anchor to it', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Set value</Button>);

    expect(ref.current).toBe(screen.getByRole('button', { name: 'Set value' }));
  });
});

describe('Button, icon-only', () => {
  it('is named by its aria-label and carries no title attribute', () => {
    render(
      <Button variant="icon" quiet aria-label="Remove sort" onPress={() => {}}>
        <Trash2 size={12} />
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Remove sort' });
    expect(button.hasAttribute('title')).toBe(false);
  });

  it('shows its name as a tooltip on keyboard focus', async () => {
    render(
      <>
        <Button variant="icon" quiet aria-label="Remove sort" onPress={() => {}}>
          <Trash2 size={12} />
        </Button>
      </>,
    );
    expect(screen.queryByRole('tooltip')).toBeNull();

    await userEvent.tab();

    expect((await screen.findByRole('tooltip')).textContent).toBe('Remove sort');
  });

  it('presses, and when disabled keeps its name and ignores a press', async () => {
    const onPress = vi.fn();

    const { rerender } = render(
      <Button variant="icon" quiet aria-label="Move up" onPress={onPress}>
        <Plus size={12} />
      </Button>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Move up' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="icon" quiet isDisabled aria-label="Move up" onPress={onPress}>
        <Plus size={12} />
      </Button>,
    );
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Move up' });
    await userEvent.click(button);
    fireEvent.click(button);

    expect(button.disabled).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
