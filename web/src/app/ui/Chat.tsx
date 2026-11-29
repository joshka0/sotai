import { Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import type { ComponentProps, ReactNode } from 'react';
import { ArrowDown, Check, ChevronRight, Copy, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Button } from './Button';
import { TextShimmer } from './TextShimmer';

export interface ChatLogProps extends Omit<ComponentProps<'div'>, 'children'> {
  children: ReactNode;
  /** Name of the round button that appears when the reader has scrolled up, e.g. "Scroll to the latest message". */
  scrollLabel: string;
}

/** Within this many pixels of the end, the reader counts as at the bottom, and the log follows new text. */
const NEAR_BOTTOM_PX = 48;

/**
 * The scrolling message list of a chat. It follows new text to the bottom while the reader is at the bottom, stops
 * following once the reader scrolls up, and shows a button to jump back down. Put messages and status lines in it;
 * it is a `log` region, so assistive technology announces what is added. Give it a bounded height (`flex-1` in a column).
 */
export function ChatLog({ children, scrollLabel, className, ...rest }: ChatLogProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // A ref, not state: the resize observer reads it between renders.
  const following = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const jump = useCallback((smooth: boolean) => {
    const element = scroller.current;

    if (!element) return;

    if (smooth) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    else element.scrollTop = element.scrollHeight;
  }, []);

  // Open at the latest message, without an animation.
  useLayoutEffect(() => jump(false), [jump]);

  // Follow the text as it grows (a streaming answer, a tool row that opens) while the reader is at the bottom.
  useEffect(() => {
    const element = content.current;

    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (following.current) jump(false);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [jump]);

  function onScroll() {
    const element = scroller.current;

    if (!element) return;
    const near = element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR_BOTTOM_PX;
    following.current = near;
    setAtBottom(near);
  }

  return (
    <div className={`kit-chat ${className ?? ''}`} {...rest}>
      <div ref={scroller} role="log" className="kit-chat__scroller" onScroll={onScroll}>
        <div ref={content} className="kit-chat__content">{children}</div>
      </div>
      <button
        type="button"
        aria-label={scrollLabel}
        title={scrollLabel}
        className="kit-chat__scroll"
        data-visible={!atBottom}
        // At the bottom the button is faded out: keep it out of the Tab order and away from the pointer.
        inert={atBottom}
        onClick={() => {
          following.current = true;
          jump(true);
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
        <div className={streaming ? 'kit-chat__text kit-chat__stream' : 'kit-chat__text'} aria-live={streaming ? 'off' : undefined}>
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
  return (
    <div className={`kit-chat__actions ${className ?? ''}`} {...rest}>
      {children}
    </div>
  );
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
    <Button variant="icon" quiet size="sm" aria-label={label} aria-pressed={pressed} className="kit-chat__action" onPress={onPress}>
      <Icon size={14} aria-hidden="true" />
    </Button>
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
    <Button variant="icon" quiet size="sm" aria-label={label} className="kit-chat__action" onPress={() => void copy()}>
      {copied
        ? <Check size={14} aria-hidden="true" data-slot="chat-message-actions-copied-icon" className="kit-chat__copied" />
        : <Copy size={14} aria-hidden="true" data-slot="chat-message-actions-copy-icon" />}
    </Button>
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
      <BusyDots />
      {warning ? <span>{children}</span> : <TextShimmer>{children}</TextShimmer>}
    </div>
  );
}

// The tool row loads in its own chunk, only when a run has used a tool.
const ChatToolRow = lazy(() => import('./ChatToolRow'));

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

/**
 * A tool call the assistant made: a row with the tool's name and its state, shimmering while running. It opens to
 * show the input and the result when it has either.
 */
export function ToolCall(props: ToolCallProps) {
  return (
    // If the chunk cannot load (offline, a stale deploy), show the tool's name rather than take down the panel.
    <ErrorBoundary fallback={() => <span className="kit-chat__tool">{props.name}</span>}>
      <Suspense fallback={null}>
        <ChatToolRow {...props} />
      </Suspense>
    </ErrorBoundary>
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
    <div className="kit-chat__reasoning kit-reasoning">
      <button type="button" className="kit-reasoning__trigger" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((value) => !value)}>
        <ChevronRight size={14} aria-hidden="true" className="kit-reasoning__chevron" />
        {streaming ? <TextShimmer>{label}</TextShimmer> : label}
      </button>
      <div id={panel} className="kit-reasoning__content" hidden={!open}>
        <p className="kit-chat__reasoning-text">{text}</p>
      </div>
    </div>
  );
}

/** Placeholder lines for a conversation that is loading. `label` is announced as a status. */
export function ChatLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="kit-chat-loading">
      <span aria-hidden="true" className="kit-skeleton kit-skeleton--bubble" />
      <span aria-hidden="true" className="kit-skeleton kit-skeleton--line" />
      <span aria-hidden="true" className="kit-skeleton kit-skeleton--line kit-skeleton--short" />
    </div>
  );
}

/** Three small dots for a busy indicator inside a button or a header. Decorative: the caller names the state. */
export function BusyDots() {
  return (
    <span aria-hidden="true" className="kit-dots">
      <span className="kit-dots__dot" />
      <span className="kit-dots__dot" />
      <span className="kit-dots__dot" />
    </span>
  );
}
