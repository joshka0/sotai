// @vitest-environment jsdom
/** The kit CloseButton (HeroUI): the X of a panel, menu or banner. It is always named by its caller, never by HeroUI's English default. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CloseButton } from './CloseButton';

afterEach(cleanup);

describe('CloseButton', () => {
  it('is a button named by the caller\'s label, with no fallback name', () => {
    render(<CloseButton aria-label="Close comments" title="Close comments" onPress={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Close comments' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('presses once on a click, on Enter and on Space', async () => {
    const onPress = vi.fn();
    render(<CloseButton aria-label="Close chat" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Close chat' });

    await userEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);

    button.focus();
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(2);
    await userEvent.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(3);
  });

  it('still fires from a bare fireEvent.click, as legacy tests send it', () => {
    const onPress = vi.fn();
    render(<CloseButton aria-label="Close chat" onPress={onPress} />);

    fireEvent.click(screen.getByRole('button', { name: 'Close chat' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does nothing when disabled and is not announced as enabled', async () => {
    const onPress = vi.fn();
    render(<CloseButton aria-label="Skip the survey" isDisabled onPress={onPress} />);
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Skip the survey' });

    await userEvent.click(button);
    button.focus();
    await userEvent.keyboard('{Enter} ');

    expect(button.disabled).toBe(true);
    expect(onPress).not.toHaveBeenCalled();
  });
});
