import { useEffect, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { ArrowUp, Square } from 'lucide-react';

export interface ComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  /** Called on Enter or the send button while `ready` and the field has text other than spaces. Refuse any other unsendable message here. */
  onSubmit: () => void;
  /** Where the answer stands: `ready` (type), `submitted` (waiting for the answer to start), `streaming` (answer arriving). The field is locked in the last two. */
  status: 'ready' | 'submitted' | 'streaming';
  /** Called by the stop button, which replaces the send button while `streaming`. Leave it out and the button stays disabled while the answer arrives. */
  onStop?: () => void;
  /** The field's placeholder and accessible name. */
  placeholder: string;
  sendLabel: string;
  stopLabel: string;
  maxLength?: number;
  /** Controls at the start of the bar under the field, e.g. a mode switch. */
  toolbar?: ReactNode;
  /** A line under the bar, e.g. a privacy note. */
  footer?: ReactNode;
  /** Moves the cursor into the field each time this turns true, e.g. once an answer is complete. */
  focusWhen?: boolean;
}

/** The field grows with its text up to this height, then scrolls. */
const MAX_FIELD_PX = 200;

/** The Enter that confirms an input-method composition (Chinese, Japanese, Korean); Safari reports it as keyCode 229. */
function isComposing(event: KeyboardEvent) {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/**
 * The message box of a chat. Enter sends, Shift+Enter starts a new line, and the Enter that confirms an input-method
 * composition does neither. The send button turns into a stop button while the answer streams.
 */
export function Composer({ value, onValueChange, onSubmit, status, onStop, placeholder, sendLabel, stopLabel, maxLength, toolbar, footer, focusWhen }: ComposerProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusWhen) field.current?.focus();
  }, [focusWhen]);

  // Grow with the text, for browsers without `field-sizing: content`.
  useLayoutEffect(() => {
    const element = field.current;

    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_FIELD_PX)}px`;
  }, [value]);

  const ready = status === 'ready';
  // Stopping only exists while the answer streams; before that the button waits, disabled.
  const stop = status === 'streaming' ? onStop : undefined;

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || isComposing(event)) return;
    event.preventDefault();

    if (ready && value.trim() !== '') onSubmit();
  }

  return (
    <div className="kit-composer" data-status={status}>
      <div
        className="kit-composer__shell"
        // A click on the shell's empty space puts the cursor in the field; controls in the toolbar keep their own focus.
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          field.current?.focus();
        }}
      >
        <textarea
          ref={field}
          className="kit-composer__field"
          rows={1}
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          disabled={!ready}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="kit-composer__bar">
          <div className="kit-composer__tools">{toolbar}</div>
          {stop ? (
            <button type="button" className="kit-composer__send" aria-label={stopLabel} title={stopLabel} onClick={stop}>
              <Square size={12} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="kit-composer__send"
              aria-label={sendLabel}
              title={sendLabel}
              disabled={!ready || value.trim() === ''}
              onClick={onSubmit}
            >
              <ArrowUp size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {footer !== undefined && <div className="kit-composer__footer">{footer}</div>}
    </div>
  );
}
