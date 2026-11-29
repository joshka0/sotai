/** The configuration and the product budgets of the `agent` runtime (docs/design/agent-runtime.md). */
import { AGENT_SERVICE_MODEL } from '../../shared/contracts.js';
import { loadEnv } from '../env.js';

export { AGENT_SERVICE_MODEL };

/**
 * Sotai counts tool calls at /mcp. The service enforces the model and token
 * budgets that Sotai sends with each run.
 */
export const AGENT_RUN_LIMITS = {
  toolCalls: 64,
  modelRequests: 24,
  outputTokensPerRequest: 4096,
  /** Input plus output tokens of the run: every tool step resends the context. */
  totalTokens: 262_144,
  requestBytes: 1024 * 1024,
} as const;

/** AGENT_SERVICE_URL without a trailing slash; null when it is empty, and then `agent` cannot be selected. */
export function agentServiceUrl(): string | null {
  loadEnv();

  return process.env.AGENT_SERVICE_URL?.trim().replace(/\/+$/, '') || null;
}

/** The service's audience in the grant: AGENT_SERVICE_AUDIENCE, by default the service URL. */
export function agentServiceAudience(serviceUrl: string): string {
  loadEnv();

  return process.env.AGENT_SERVICE_AUDIENCE?.trim() || serviceUrl;
}
