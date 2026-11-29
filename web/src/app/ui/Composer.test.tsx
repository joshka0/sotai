// @vitest-environment jsdom
/**
 * The chat message box (HeroUI Pro PromptInput inside the kit Composer): Enter sends, Shift+Enter starts a new line,
 * the Enter that confirms an input-method composition does neither, and the send button turns into Stop while the
 * answer streams. Driven with the key events a browser sends.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Composer, type ComposerProps } from './Composer';

afterEach(cleanup);

function Box({ initial = '', ...props }: { initial?: string } & Partial<ComposerProps>) {
  const [value, setValue] = useState(initial);

  return (
    <Composer
      value={value}
      onValueChange={setValue}
      onSubmit={() => {}}
      status="ready"
      placeholder="Ask anything"
      sendLabel="Send"
      stopLabel="Stop"
      {...props}
    />
  );
}

const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Ask anything' });

describe('Composer keys', () => {
  it('sends once on Enter and starts a new line on Shift+Enter without sending', async () => {
    const onSubmit = vi.fn();
    render(<Box onSubmit={onSubmit} />);
    await userEvent.type(field(), 'How do I invite someone?{Shift>}{Enter}{/Shift}Thanks');
    expect(field().value).toBe('How do I invite someone?\nThanks');
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(field(), '{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does not send on the Enter that confirms an input-method composition (isComposing, or keyCode 229 in Safari)', async () => {
    const onSubmit = vi.fn();
    render(<Box initial="こんにちは" onSubmit={onSubmit} />);
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();

    // Control: the same field sends on a plain Enter, so the two calls above were stopped by the composition guard.
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('sends nothing on Enter while the field is empty or holds only spaces, like the disabled send button', () => {
    const onSubmit = vi.fn();
    const { unmount } = render(<Box onSubmit={onSubmit} />);
    fireEvent.keyDown(field(), { key: 'Enter' });
    unmount();
    render(<Box initial={'  \n '} onSubmit={onSubmit} />);
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends on the send button, named like the caller says, and keeps it disabled while the field is empty', async () => {
    const onSubmit = vi.fn();
    render(<Box onSubmit={onSubmit} sendLabel="Send message" />);
    const send = screen.getByRole<HTMLButtonElement>('button', { name: 'Send message' });
    expect(send.disabled).toBe(true);
    await userEvent.type(field(), 'Hello');
    expect(send.disabled).toBe(false);
    await userEvent.click(send);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('Composer while an answer is on its way', () => {
  it('locks the field and the send button from the moment of sending until the answer starts', async () => {
    const onSubmit = vi.fn();
    render(<Box initial="Pending question" status="submitted" onSubmit={onSubmit} onStop={vi.fn()} />);
    expect(field().disabled).toBe(true);
    const send = screen.getByRole<HTMLButtonElement>('button', { name: 'Send' });
    expect(send.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('turns the send button into Stop while the answer streams: it stops, and Enter sends nothing', async () => {
    const onSubmit = vi.fn();
    const onStop = vi.fn();
    render(<Box initial="Next question" status="streaming" onSubmit={onSubmit} onStop={onStop} />);
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps the button disabled while the answer streams when the caller gave no way to stop', () => {
    render(<Box initial="Next question" status="streaming" />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send' }).disabled).toBe(true);
  });
});

describe('Composer field', () => {
  it('is named by its placeholder and holds the length the caller allows', () => {
    render(<Box maxLength={4000} />);
    expect(field().placeholder).toBe('Ask anything');
    expect(field().maxLength).toBe(4000);
  });

  it('moves the cursor into the field each time focusWhen turns true, not before', () => {
    const { rerender } = render(<Box focusWhen={false} />);
    expect(document.activeElement).not.toBe(field());
    rerender(<Box focusWhen />);
    expect(document.activeElement).toBe(field());
  });

  it('keeps controls of the toolbar usable without pulling focus into the field', async () => {
    const onPick = vi.fn();
    render(<Box toolbar={<button type="button" onClick={onPick}>Agent</button>} footer="Administrators can review conversations." />);
    await userEvent.click(screen.getByRole('button', { name: 'Agent' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(field());
    expect(screen.getByText('Administrators can review conversations.')).toBeTruthy();
  });
});
