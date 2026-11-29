/**
 * The NDJSON event stream of the agent service (agent-hub docs/design/sotai-runs.md).
 * Packet boundaries mean nothing: a line and a UTF-8 character can arrive one
 * byte at a time. An unknown or malformed event, or a tool step out of order, is
 * a protocol failure; the adapter then ends the run and reads nothing more.
 */
import { z } from 'zod';
import { AssistantProviderError } from './runtimeErrors.js';

/** Far above a capped tool result: a longer line is a broken service, not a big event. */
const MAX_EVENT_BYTES = 8 * 1024 * 1024;

const protocol = (detail: string) => new AssistantProviderError('protocol', detail);

const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), delta: z.string() }),
  z.object({
    type: z.literal('step'),
    id: z.string().min(1),
    kind: z.enum(['tool', 'reasoning']),
    name: z.string().min(1).optional(),
    status: z.enum(['running', 'done', 'error']),
    input: z.unknown().optional(),
    result: z.unknown().optional(),
    text: z.string().optional(),
  }),
  z.object({ type: z.literal('complete'), inputTokens: z.number().int().nonnegative(), outputTokens: z.number().int().nonnegative() }),
  z.object({ type: z.literal('error'), code: z.enum(['timeout', 'model', 'tool', 'budget', 'internal']) }),
]);

export type AgentEvent = z.infer<typeof eventSchema>;

export type AgentStepEvent = Extract<AgentEvent, { type: 'step' }>;

/** The lines of a byte stream, in order. A last line without its newline is a protocol failure. */
export async function* ndjsonLines(stream: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  let pending: Buffer = Buffer.alloc(0);

  for await (const chunk of stream) {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;

    for (let end = pending.indexOf(0x0a); end >= 0; end = pending.indexOf(0x0a)) {
      yield pending.subarray(0, end);
      pending = pending.subarray(end + 1);
    }

    if (pending.length > MAX_EVENT_BYTES) throw protocol('event too large');
  }

  if (pending.length) throw protocol('truncated event');
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

export function parseAgentEvent(line: Buffer): AgentEvent {
  let value: unknown;

  try {
    value = JSON.parse(utf8.decode(line));
  } catch {
    throw protocol('malformed event');
  }

  const parsed = eventSchema.safeParse(value);

  if (!parsed.success) throw protocol('unknown or invalid event');

  return parsed.data;
}

interface OpenTool {
  kind: 'tool';
  name: string;
  input: unknown;
  finished: boolean;
}

/**
 * The order rule of steps: a tool step starts with `running` and ends once with
 * `done` or `error`. A reasoning passage can arrive complete, and a later event
 * with its id replaces it. One id never changes kind.
 */
export class StepOrder {
  private readonly steps = new Map<string, OpenTool | { kind: 'reasoning' }>();

  /** The tool's name and input as first announced; later events of a step may omit them. Throws on a step out of order. */
  acceptTool(event: AgentStepEvent): { name: string; input: unknown } {
    const known = this.steps.get(event.id);

    if (known?.kind === 'reasoning') throw protocol('step changed kind');

    if (!known) {
      if (event.status !== 'running' || !event.name) throw protocol('tool step did not start running');
      const opened: OpenTool = { kind: 'tool', name: event.name, input: event.input, finished: false };
      this.steps.set(event.id, opened);

      return opened;
    }

    if (known.finished || event.status === 'running') throw protocol('tool step out of order');
    known.finished = true;

    return known;
  }

  acceptReasoning(event: AgentStepEvent): void {
    if (this.steps.get(event.id)?.kind === 'tool') throw protocol('step changed kind');
    this.steps.set(event.id, { kind: 'reasoning' });
  }

  /** A run cannot complete while a tool step has no result. */
  assertAllFinished(): void {
    for (const step of this.steps.values()) if (step.kind === 'tool' && !step.finished) throw protocol('complete with an unfinished tool step');
  }
}
