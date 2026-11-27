import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { ArrowDown, Check, ChevronRight, CircleAlert, Copy, LoaderCircle, ThumbsDown, ThumbsUp } from 'lucide-react';

export interface ChatLogProps extends Omit<ComponentProps<'div'>, 'children'> {
  children: ReactNode;
  /** Name of the round button that appears when the reader has scrolled up, e.g. "Scroll to the latest message". */
  scrollLabel: string;
}

/** How close to the end (in pixels) still counts as reading the latest message. */
const AT_END_SLACK = 24;

/**
 * The scrolling message list of a chat. It follows new text to the bottom while the reader is at the bottom, stops
 * following once the reader scrolls up, and shows a button to jump back down. Put messages and status lines in it;
 * it is a `log` region, so assistive technology announces what is added. Give it a bounded height (`flex-1` in a column).
 */
export function ChatLog({ children, scrollLabel, className, ...rest }: ChatLogProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // A ref for the resize callback, state for the button: the callback must not wait for a render.
  const following = useRef(true);
  const [atEnd, setAtEnd] = useState(true);

  const toEnd = useCallback(() => {
    const element = scroller.current;

    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  useLayoutEffect(toEnd, [toEnd]);

  useEffect(() => {
    const element = content.current;

    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (following.current) toEnd();
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [toEnd]);

  function onScroll() {
    const element = scroller.current;

    if (!element) return;
    const end = element.scrollHeight - element.scrollTop - element.clientHeight <= AT_END_SLACK;
    following.current = end;
    setAtEnd(end);
  }

  return (
    <div className={`kit-chat ${className ?? ''}`} {...rest}>
      <div ref={scroller} role="log" className="kit-chat__scroller" onScroll={onScroll}>
        <div ref={content} className="kit-chat__content">{children}</div>
      </div>
      <button
        type="button"
        className="kit-chat__scroll"
        aria-label={scrollLabel}
        title={scrollLabel}
        hidden={atEnd}
        onClick={() => {
          following.current = true;
          setAtEnd(true);
          toEnd();
        }}
      >
        <ArrowDown size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** A small line under a message, e.g. when it was sent. */
function Meta({ children }: { children: ReactNode }) {
  return <div className="kit-chat__meta">{children}</div>;
}

export interface UserMessageProps {
  children: ReactNode;
  /** A small line under the bubble, e.g. the time. */
  meta?: ReactNode;
}

/** What the reader wrote: a filled bubble on the right. Plain text only; line breaks are kept. */
export function UserMessage({ children, meta }: UserMessageProps) {
  return (
    <div className="kit-chat__message kit-chat__message--user">
      <div className="kit-chat__user">
        <div className="kit-chat__text">{children}</div>
      </div>
      {meta !== undefined && <Meta>{meta}</Meta>}
    </div>
  );
}

export interface AssistantMessageProps {
  children: ReactNode;
  /** An `<AnswerActions>` row under the answer. */
  actions?: ReactNode;
  /** A small line under the answer, e.g. the time. */
  meta?: ReactNode;
  /** The answer is still arriving as plain text: keep its line breaks and do not announce each piece. */
  streaming?: boolean;
}

/** What the assistant answered: flat text on the page, with its actions underneath. */
export function AssistantMessage({ children, actions, meta, streaming }: AssistantMessageProps) {
  return (
    <div className="kit-chat__message kit-chat__assistant">
      <div className="kit-chat__body">
        <div className={streaming ? 'kit-chat__stream' : undefined} aria-live={streaming ? 'off' : undefined}>
          {children}
        </div>
        {actions}
        {meta !== undefined && <Meta>{meta}</Meta>}
      </div>
    </div>
  );
}

/** The row of tools under an answer (copy, rate). Put `<CopyAction>` and `<AnswerAction>` in it. */
export function AnswerActions({ children, className, ...rest }: ComponentProps<'div'>) {
  return <div className={`kit-chat__actions ${className ?? ''}`} {...rest}>{children}</div>;
}

export interface AnswerActionProps {
  /** The button's name: its accessible name and its tooltip. */
  label: string;
  kind: 'thumbs-up' | 'thumbs-down';
  /** Whether the choice is on (a rating that was given). Sets `aria-pressed`. */
  pressed: boolean;
  onPress: () => void;
}

/** A toggle under an answer, e.g. the thumbs. */
export function AnswerAction({ label, kind, pressed, onPress }: AnswerActionProps) {
  const Icon = kind === 'thumbs-up' ? ThumbsUp : ThumbsDown;

  return (
    <button type="button" className="kit-chat__action" aria-label={label} title={label} aria-pressed={pressed} onClick={onPress}>
      <Icon size={14} aria-hidden="true" />
    </button>
  );
}

const COPIED_MS = 2000;

export interface CopyActionProps {
  /** The button's name, e.g. "Copy answer". */
  label: string;
  /** What lands on the clipboard. */
  text: string;
  /** Called when the browser refuses the copy; the check mark is then not shown. */
  onError: () => void;
}

/** Copies `text` to the clipboard and shows a check mark for two seconds. */
export function CopyAction({ label, text, onError }: CopyActionProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      onError();

      return;
    }

    setCopied(true);

    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <button type="button" className="kit-chat__action" aria-label={label} title={label} onClick={() => void copy()}>
      {copied
        ? <Check size={14} aria-hidden="true" data-slot="chat-message-actions-copied-icon" />
        : <Copy size={14} aria-hidden="true" data-slot="chat-message-actions-copy-icon" />}
    </button>
  );
}

/** Text with a light sweeping across it. The sweep is a second, hidden copy of the text, so the name is read once. */
function Shimmer({ children }: { children: ReactNode }) {
  return (
    <span className="kit-shimmer">
      <span>{children}</span>
      <span className="kit-shimmer__sweep" aria-hidden="true">{children}</span>
    </span>
  );
}

/** Three dots that pulse in turn. Decorative. */
function Dots() {
  return (
    <span className="kit-dots" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export interface ChatStatusProps {
  /** What the assistant is doing, e.g. "The agent is analyzing the request…". */
  children: string;
  /** The connection dropped and is coming back: the line turns to the warning color and stops shimmering. */
  warning?: boolean;
}

/** The "working" line of a running answer: three dots and shimmering text. It is a `status` region. */
export function ChatStatus({ children, warning }: ChatStatusProps) {
  return (
    <div role="status" className={`kit-chat__status ${warning ? 'kit-chat__status--warning' : ''}`}>
      <Dots />
      {warning ? <span>{children}</span> : <Shimmer>{children}</Shimmer>}
    </div>
  );
}

export interface ToolCallProps {
  name: string;
  state: 'running' | 'complete' | 'error';
  /** What the tool was called with; JSON shows formatted. */
  input?: string;
  /** What it returned, or its error text when `state` is `error`. */
  output?: string;
  /** The input or the result was cut to fit. */
  truncated?: boolean;
  /** Section names and the cut note, e.g. `{ input: 'Input', result: 'Result', error: 'Error', truncated: 'Cut to fit…' }`. */
  labels: { input: string; result: string; error: string; truncated: string };
}

/** The `data-state` of a tool row: where the call stands. */
const TOOL_STATE = { running: 'input-available', complete: 'output-available', error: 'output-error' } as const;

/** JSON input pretty-printed; any other text as it is. */
function formattedInput(input: string): string {
  try {
    return JSON.stringify(JSON.parse(input), null, 2);
  } catch {
    return input;
  }
}

function ToolStatusIcon({ state }: { state: ToolCallProps['state'] }) {
  if (state === 'running') return <LoaderCircle size={14} aria-hidden="true" className="kit-chat__tool-icon kit-spin" />;

  if (state === 'error') return <CircleAlert size={14} aria-hidden="true" className="kit-chat__tool-icon kit-chat__tool-icon--error" />;

  return <Check size={14} aria-hidden="true" className="kit-chat__tool-icon" />;
}

function ToolSection({ slot, label, children }: { slot: string; label: string; children: ReactNode }) {
  return (
    <div data-slot={slot} className="kit-chat__tool-section">
      <div className="kit-chat__tool-label">{label}</div>
      {children}
    </div>
  );
}

/**
 * A tool call the assistant made: a row with the tool's name, shimmering while running. It opens to show the input
 * and the result when it has either; a row with neither has nothing to open and is no Tab stop.
 */
export function ToolCall({ name, state, input, output, truncated, labels }: ToolCallProps) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const expandable = Boolean(input || output);

  return (
    <div data-slot="chat-tool" data-state={TOOL_STATE[state]} className="kit-chat__tool">
      <button
        type="button"
        className="kit-chat__tool-trigger"
        aria-expanded={expandable && open}
        aria-controls={expandable ? panel : undefined}
        disabled={!expandable}
        onClick={() => setOpen((value) => !value)}
      >
        <ToolStatusIcon state={state} />
        <span className="font-medium">{state === 'running' ? <Shimmer>{name}</Shimmer> : name}</span>
        {expandable && <ChevronRight size={14} aria-hidden="true" className="kit-chat__tool-chevron" />}
      </button>
      {expandable && (
        <div id={panel} className="kit-chat__tool-panel" hidden={!open}>
          {input && (
            <ToolSection slot="chat-tool-args" label={labels.input}>
              <pre className="kit-chat__tool-text">{formattedInput(input)}</pre>
            </ToolSection>
          )}
          {output && state !== 'error' && (
            <ToolSection slot="chat-tool-result" label={labels.result}>
              <pre className="kit-chat__tool-text">{output}</pre>
            </ToolSection>
          )}
          {state === 'error' && (
            <ToolSection slot="chat-tool-error" label={labels.error}>
              <pre className="kit-chat__tool-text kit-chat__tool-text--error">{output ?? ''}</pre>
            </ToolSection>
          )}
          {truncated && <p className="kit-chat__tool-note">{labels.truncated}</p>}
        </div>
      )}
    </div>
  );
}

export interface ReasoningProps {
  /** The disclosure's name, e.g. "Reasoning". */
  label: string;
  text: string;
  /** The run is still going: the name shimmers. */
  streaming: boolean;
}

/** The assistant's reasoning as a disclosure, closed until the reader opens it. */
export function Reasoning({ label, text, streaming }: ReasoningProps) {
  const [open, setOpen] = useState(false);
  const panel = useId();

  return (
    <div className="kit-chat__reasoning">
      <button type="button" className="kit-chat__reasoning-trigger" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((value) => !value)}>
        <ChevronRight size={14} aria-hidden="true" className="kit-chat__tool-chevron" />
        {streaming ? <Shimmer>{label}</Shimmer> : label}
      </button>
      <div id={panel} hidden={!open}>
        <p className="kit-chat__reasoning-text">{text}</p>
      </div>
    </div>
  );
}

/** Placeholder lines for a conversation that is loading. `label` is announced as a status. */
export function ChatLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="kit-chat__loading">
      <span className="kit-chat__skeleton kit-chat__skeleton--short" />
      <span className="kit-chat__skeleton" />
      <span className="kit-chat__skeleton kit-chat__skeleton--medium" />
    </div>
  );
}

/** Three small dots for a busy indicator inside a button or a header. Decorative: the caller names the state. */
export function BusyDots() {
  return <Dots />;
}
