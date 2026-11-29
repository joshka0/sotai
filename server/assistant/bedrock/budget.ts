/**
 * The product budgets of one Bedrock turn (operator decision D5, 2026-10-27).
 * They are not AWS model limits. Tests shorten deadlines only, never these.
 * A breach ends the turn with the `limit` category; it never truncates an
 * answer into a success and never switches the model.
 */
import { AssistantProviderError } from '../runtimeErrors.js';

export const BEDROCK_LIMITS = {
  requests: 24,
  toolCalls: 64,
  requestOutputTokens: 4096,
  runOutputTokens: 32_768,
  toolInputBytes: 256 * 1024,
  requestBytes: 1024 * 1024,
} as const;

/** Output usage reported by one response: a valid count, or `invalid` (absent, duplicated, negative or not an integer). */
export type ReportedUsage = { outputTokens: number } | 'invalid';

export class TurnBudget {
  private requests = 0;
  private toolCalls = 0;
  private spentTokens = 0;

  /**
   * Counts the next model request and reserves its output tokens: the full
   * per-request cap, or what is left of the run's budget. Refuses when no
   * request or no token is left.
   */
  reserveRequest(): number {
    const remaining = BEDROCK_LIMITS.runOutputTokens - this.spentTokens;

    if (this.requests >= BEDROCK_LIMITS.requests) throw new AssistantProviderError('limit', 'model requests');

    if (remaining <= 0) throw new AssistantProviderError('limit', 'output tokens');
    this.requests += 1;

    return Math.min(BEDROCK_LIMITS.requestOutputTokens, remaining);
  }

  /** Settles a reservation. Only valid usage can return unused tokens; usage above the reservation is a breach. */
  settle(reserved: number, usage: ReportedUsage): void {
    if (usage === 'invalid') {
      this.spentTokens += reserved;

      return;
    }

    if (usage.outputTokens > reserved) throw new AssistantProviderError('limit', 'output tokens');
    this.spentTokens += usage.outputTokens;
  }

  /** Counts the tool calls of one response before any of them runs. */
  addToolCalls(count: number): void {
    if (this.toolCalls + count > BEDROCK_LIMITS.toolCalls) throw new AssistantProviderError('limit', 'tool calls');
    this.toolCalls += count;
  }
}

export function assertRequestSize(body: unknown): void {
  if (Buffer.byteLength(JSON.stringify(body)) > BEDROCK_LIMITS.requestBytes) throw new AssistantProviderError('limit', 'request size');
}
