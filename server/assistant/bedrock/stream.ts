/**
 * Assembles one ConverseStream response from its events, strictly. Anything
 * ambiguous is a `protocol` failure: a missing or non-assistant message start, a
 * delta without a block index, a tool block without an ID or a name, a delta
 * of the wrong kind, a block that never stops, an unknown event, an event
 * after the message stop, or a stream that ends before it. Visible text is
 * passed on as it arrives, and each reasoning passage once its block stops
 * (ADR 0027); tool input JSON never is.
 */
import type { ConverseStreamOutput } from '@aws-sdk/client-bedrock-runtime';
import { AssistantProviderError } from '../runtimeErrors.js';
import { BEDROCK_LIMITS, type ReportedUsage } from './budget.js';
import { classifyBedrockError } from './failures.js';

export type ResponseBlock =
  | { kind: 'text'; text: string }
  | { kind: 'tool'; toolUseId: string; name: string; input: string }
  | { kind: 'reasoning'; text: string; signature?: string; redacted?: Uint8Array };

export interface AssembledResponse {
  stopReason: string;
  /** In block-index order. */
  blocks: ResponseBlock[];
  usage: ReportedUsage;
}

export interface StreamSink {
  onText: (text: string) => void;
  onReasoning: () => void;
  /** A reasoning block stopped; `index` is its block index. Redacted or empty reasoning is not passed on. */
  onReasoningBlock: (index: number, text: string) => void;
}

const protocol = (detail: string) => new AssistantProviderError('protocol', detail);

const EXCEPTIONS = ['internalServerException', 'modelStreamErrorException', 'serviceUnavailableException', 'throttlingException', 'validationException'] as const;

const EXCEPTION_NAMES: Record<(typeof EXCEPTIONS)[number], string> = {
  internalServerException: 'InternalServerException',
  modelStreamErrorException: 'ModelStreamErrorException',
  serviceUnavailableException: 'ServiceUnavailableException',
  throttlingException: 'ThrottlingException',
  validationException: 'ValidationException',
};

function blockIndex(index: unknown): number {
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) throw protocol('block index');

  return index;
}

export class ResponseAssembler {
  private started = false;
  private stopReason: string | undefined;
  private readonly blocks = new Map<number, ResponseBlock & { stopped: boolean }>();
  private metadataEvents = 0;
  private usage: ReportedUsage = 'invalid';

  constructor(private readonly sink: StreamSink) {}

  accept(event: ConverseStreamOutput): void {
    for (const key of EXCEPTIONS) if (key in event && event[key as keyof ConverseStreamOutput]) throw classifyBedrockError({ name: EXCEPTION_NAMES[key] }, 'stream');

    if (event.metadata) return this.metadata(event.metadata.usage?.outputTokens);

    if (this.stopReason !== undefined) throw protocol('event after message stop');

    if (event.messageStart) {
      // A repeated start carries nothing but the role; only a different role is ambiguous.
      if (event.messageStart.role !== 'assistant') throw protocol('message start');
      this.started = true;

      return;
    }

    if (!this.started) throw protocol('event before message start');

    if (event.contentBlockStart) return this.start(blockIndex(event.contentBlockStart.contentBlockIndex), event.contentBlockStart.start);

    if (event.contentBlockDelta) return this.delta(blockIndex(event.contentBlockDelta.contentBlockIndex), event.contentBlockDelta.delta);

    if (event.contentBlockStop) {
      const index = blockIndex(event.contentBlockStop.contentBlockIndex);
      const block = this.blocks.get(index);

      if (!block || block.stopped) throw protocol('block stop');
      block.stopped = true;

      if (block.kind === 'reasoning' && !block.redacted && block.text.trim()) this.sink.onReasoningBlock(index, block.text);

      return;
    }

    if (event.messageStop) {
      if (typeof event.messageStop.stopReason !== 'string') throw protocol('stop reason');

      if ([...this.blocks.values()].some((block) => !block.stopped)) throw protocol('unstopped block');
      this.stopReason = event.messageStop.stopReason;

      return;
    }

    throw protocol('unknown event');
  }

  private metadata(outputTokens: number | undefined): void {
    this.metadataEvents += 1;
    const valid = this.metadataEvents === 1 && typeof outputTokens === 'number' && Number.isInteger(outputTokens) && outputTokens >= 0;
    this.usage = valid ? { outputTokens } : 'invalid';
  }

  private start(index: number, start: ConverseStreamOutput.ContentBlockStartMember['contentBlockStart']['start']): void {
    const toolUse = start?.toolUse;

    if (this.blocks.has(index) || !toolUse?.toolUseId || !toolUse.name || Object.keys(start ?? {}).length !== 1) throw protocol('block start');
    this.blocks.set(index, { kind: 'tool', toolUseId: toolUse.toolUseId, name: toolUse.name, input: '', stopped: false });
  }

  private delta(index: number, delta: ConverseStreamOutput.ContentBlockDeltaMember['contentBlockDelta']['delta']): void {
    let block = this.blocks.get(index);

    if (block?.stopped) throw protocol('delta after block stop');

    if (typeof delta?.text === 'string') {
      if (!block) this.blocks.set(index, (block = { kind: 'text', text: '', stopped: false }));

      if (block.kind !== 'text') throw protocol('text delta on another block');
      block.text += delta.text;

      if (delta.text) this.sink.onText(delta.text);
    } else if (delta?.toolUse) {
      if (block?.kind !== 'tool' || typeof delta.toolUse.input !== 'string') throw protocol('tool delta');
      block.input += delta.toolUse.input;

      if (Buffer.byteLength(block.input) > BEDROCK_LIMITS.toolInputBytes) throw new AssistantProviderError('limit', 'tool input size');
    } else if (delta?.reasoningContent) {
      if (!block) this.blocks.set(index, (block = { kind: 'reasoning', text: '', stopped: false }));

      if (block.kind !== 'reasoning') throw protocol('reasoning delta on another block');
      const reasoning = delta.reasoningContent;

      if (typeof reasoning.text === 'string') block.text += reasoning.text;
      else if (typeof reasoning.signature === 'string') block.signature = reasoning.signature;
      else if (reasoning.redactedContent) block.redacted = reasoning.redactedContent;
      else throw protocol('reasoning delta');
      this.sink.onReasoning();
    } else {
      throw protocol('delta kind');
    }
  }

  /** The response after the stream ended; a stream that ended without a message stop is a protocol failure. */
  finish(): AssembledResponse {
    if (this.stopReason === undefined) throw protocol('stream ended before message stop');
    const blocks = [...this.blocks.entries()].sort(([a], [b]) => a - b).map(([, { stopped: _stopped, ...block }]) => block);

    return { stopReason: this.stopReason, blocks, usage: this.usage };
  }
}
