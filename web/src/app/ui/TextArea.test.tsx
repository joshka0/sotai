// @vitest-environment jsdom
/** The kit TextArea (HeroUI) must stay a drop-in for a native textarea: callers rely on its props, its ref and its events. */
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TextArea } from './TextArea';

afterEach(cleanup);

describe('TextArea', () => {
  it('is a textbox named by its aria-label, shows its value and reports the change event with the typed text', async () => {
    const onChange = vi.fn((event: { target: { value: string } }) => event.target.value);
    render(<TextArea aria-label="Description" value="First line" onChange={onChange} />);

    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Description' });
    expect(box.tagName).toBe('TEXTAREA');
    expect(box.value).toBe('First line');

    await userEvent.type(box, '!');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.results[0].value).toBe('First line!');
  });

  it('is named by a <label htmlFor>', () => {
    render(
      <>
        <label htmlFor="message">Message</label>
        <TextArea id="message" defaultValue="" />
      </>,
    );

    expect(screen.getByRole('textbox', { name: 'Message' })).toBeTruthy();
  });

  it('passes rows, maxLength, placeholder, required and disabled through, and stops typing at maxLength', async () => {
    render(<TextArea aria-label="Message" rows={20} maxLength={5} placeholder="Say more" required defaultValue="" />);

    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' });
    expect(box.rows).toBe(20);
    expect(box.placeholder).toBe('Say more');
    expect(box.required).toBe(true);
    await userEvent.type(box, 'abcdefgh');
    expect(box.value).toBe('abcde');

    cleanup();
    render(<TextArea aria-label="Message" disabled defaultValue="" />);
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' }).disabled).toBe(true);
  });

  it('forwards its ref to the textarea element', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<TextArea aria-label="Message" ref={ref} defaultValue="" />);

    expect(ref.current).toBe(screen.getByRole('textbox', { name: 'Message' }));
  });

  it('gives its caller Enter and Shift+Enter keydown events and a multi-line value', async () => {
    const seen: Array<{ key: string; shift: boolean }> = [];
    render(<TextArea aria-label="Comment" defaultValue="" onKeyDown={(event) => seen.push({ key: event.key, shift: event.shiftKey })} />);

    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Comment' });
    await userEvent.type(box, 'one{Shift>}{Enter}{/Shift}two');

    expect(box.value).toBe('one\ntwo');
    expect(seen.filter((e) => e.key === 'Enter')).toEqual([{ key: 'Enter', shift: true }]);
  });

  it('takes focus on mount when asked to', () => {
    render(<TextArea aria-label="Comment" autoFocus defaultValue="" />);

    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Comment' }));
  });
});
