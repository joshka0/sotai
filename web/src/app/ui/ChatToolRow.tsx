import { useId, useState } from 'react';
import { ChevronRight, CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import type { ToolCallProps } from './Chat';
import { TextShimmer } from './TextShimmer';

/** The row's `data-state`, in the names of the AI SDK's tool parts. */
const STATE = { running: 'input-available', complete: 'output-available', error: 'output-error' } as const;

/** JSON input indented two spaces; any other text as it is. */
function formatted(input: string): string {
  try {
    return JSON.stringify(JSON.parse(input), null, 2);
  } catch {
    return input;
  }
}

function StatusIcon({ state }: Pick<ToolCallProps, 'state'>) {
  if (state === 'running') return <LoaderCircle size={14} aria-hidden="true" className="kit-chat-tool__icon kit-chat-tool__icon--running" />;

  if (state === 'error') return <CircleAlert size={14} aria-hidden="true" className="kit-chat-tool__icon kit-chat-tool__icon--error" />;

  return <CircleCheck size={14} aria-hidden="true" className="kit-chat-tool__icon kit-chat-tool__icon--complete" />;
}

/**
 * The body of `ToolCall` (ui/Chat.tsx), in its own chunk: loaded only once a run has used a tool. A disclosure whose
 * trigger names the tool; it opens to the input and the result when it has either, and is disabled otherwise.
 */
export default function ChatToolRow({ name, state, input, output, truncated, labels }: ToolCallProps) {
  const expandable = Boolean(input || output);
  const [open, setOpen] = useState(false);
  const panel = useId();
  const shown = open && expandable;

  return (
    <div data-slot="chat-tool" data-state={STATE[state]} className="kit-chat__tool kit-chat-tool">
      <button
        type="button"
        className="kit-chat-tool__trigger"
        aria-expanded={shown}
        aria-controls={expandable ? panel : undefined}
        disabled={!expandable}
        onClick={() => setOpen((value) => !value)}
      >
        <StatusIcon state={state} />
        <span className="font-medium">{state === 'running' ? <TextShimmer>{name}</TextShimmer> : name}</span>
        {expandable && <ChevronRight size={14} aria-hidden="true" className="kit-chat-tool__chevron" />}
      </button>
      {expandable && (
        <div id={panel} className="kit-chat-tool__content" hidden={!shown}>
          {input && (
            <section data-slot="chat-tool-args" className="kit-chat-tool__section">
              <h4 className="kit-chat-tool__label">{labels.input}</h4>
              <pre className="kit-chat__tool-text">{formatted(input)}</pre>
            </section>
          )}
          {output && state !== 'error' && (
            <section data-slot="chat-tool-result" className="kit-chat-tool__section">
              <h4 className="kit-chat-tool__label">{labels.result}</h4>
              <pre className="kit-chat__tool-text">{output}</pre>
            </section>
          )}
          {state === 'error' && (
            <section data-slot="chat-tool-error" className="kit-chat-tool__section kit-chat-tool__section--error">
              <h4 className="kit-chat-tool__label">{labels.error}</h4>
              <pre className="kit-chat__tool-text">{output ?? ''}</pre>
            </section>
          )}
          {truncated && <p className="kit-chat__tool-note">{labels.truncated}</p>}
        </div>
      )}
    </div>
  );
}
