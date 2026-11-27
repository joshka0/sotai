import { useEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { ArrowUp, Square } from 'lucide-react';

export interface ComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  /** Called on Enter or the send button, whatever the text is. Refuse an empty or unsendable message here. */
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

/** The Enter that confirms an input-method composition (Chinese, Japanese, Korean); Safari reports it as keyCode 229. */
function confirmsComposition(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/**
 * The message box of a chat. Enter sends, Shift+Enter starts a new line, and the Enter that confirms an input-method
 * composition does neither. The field grows with its text up to a few lines. The send button turns into a stop
 * button while the answer streams.
 */
export function Composer({ value, onValueChange, onSubmit, status, onStop, placeholder, sendLabel, stopLabel, maxLength, toolbar, footer, focusWhen }: ComposerProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusWhen) field.current?.focus();
  }, [focusWhen]);

  const ready = status === 'ready';
  // Stopping only exists while the answer streams; before that the button waits, disabled.
  const stop = status === 'streaming' ? onStop : undefined;

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || confirmsComposition(event)) return;
    event.preventDefault();

    if (ready) onSubmit();
  }

  return (
    <div className="kit-composer">
      <div className="kit-composer__shell">
        <textarea
          ref={field}
          className="kit-composer__field"
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={1}
          value={value}
          disabled={!ready}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={keyDown}
        />
        <div className="kit-composer__toolbar">
          <div className="kit-composer__toolbar-start">{toolbar}</div>
          {stop ? (
            <button type="button" className="kit-composer__send" aria-label={stopLabel} title={stopLabel} onClick={stop}>
              <Square size={12} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="kit-composer__send" aria-label={sendLabel} title={sendLabel} disabled={!ready || value === ''} onClick={onSubmit}>
              <ArrowUp size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {footer !== undefined && <div className="kit-composer__footer">{footer}</div>}
    </div>
  );
}
