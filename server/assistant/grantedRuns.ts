/**
 * The runs whose run grant /mcp currently accepts (docs/design/agent-runtime.md).
 * The `agent` adapter opens an entry for its run and closes it when the run ends,
 * which revokes the grant.
 *
 * A granted /mcp request acts through the run's own tool handle (tools.ts,
 * openAssistantTools): the same McpActor, the same filtered list, the same
 * built-in tools, truncation and write scope as any other runtime. This module
 * holds no access check of its own. It only decides whether the grant is still
 * good, and counts the run's tool calls.
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { AssistantFailureReason } from '../../shared/contracts.js';
import { verifyRunGrant, type RunGrantClaims } from '../auth/runGrant.js';
import { findUserById } from '../auth/store.js';
import { queryOne } from '../db/pool.js';
import { FOLIO_SERVER_VERSION } from '../mcp.js';
import { productName } from '../theme/index.js';
import { AGENT_RUN_LIMITS } from './agentConfig.js';
import type { AssistantToolHandle, AssistantToolResult } from './tools.js';

export interface GrantedRun {
  runId: string;
  userId: string;
  publicSpace: string | null;
  scp: RunGrantClaims['scp'];
  tools: AssistantToolHandle;
  /** Aborts when the run stops for any reason: from then on the grant fails, before the entry is closed. */
  signal: AbortSignal;
  /** Real tool activity: resets the run's idle deadline. */
  onActivity: () => void;
  /** Ends the run with an error (the run's user was disabled, or its tool-call budget ran out). */
  fail: (reason: AssistantFailureReason, detail: string) => void;
}

interface OpenRun extends GrantedRun {
  toolCalls: number;
  /** Set when the grant is closed or the run's user is disabled. A request that resolved the run earlier holds it, so a tool call checks this before it starts. */
  revoked: boolean;
}

const openRuns = new Map<string, OpenRun>();

/** Accepts the run's grant at /mcp until the returned function is called. */
export function openGrantedRun(run: GrantedRun): () => void {
  const open: OpenRun = { ...run, toolCalls: 0, revoked: false };
  openRuns.set(run.runId, open);

  return () => {
    open.revoked = true;
    openRuns.delete(run.runId);
  };
}

/**
 * Revokes the grants of a disabled user's open runs and ends those runs. Call it
 * where the disable commits, next to the end of the user's sessions.
 */
export function revokeUserRuns(userId: string): void {
  for (const run of openRuns.values()) {
    if (run.userId !== userId || run.revoked) continue;
    run.revoked = true;
    run.fail('access_denied', 'run user disabled');
  }
}

/**
 * The open run a grant belongs to, or null. A grant holds only for a run that is
 * still running in memory and in ai_runs, for the same user, space and scope. A
 * disabled user also ends the run: the next call at /mcp is the point where
 * Sotai learns it.
 */
export async function resolveGrantedRun(token: string): Promise<OpenRun | null> {
  const claims = await verifyRunGrant(token);

  if (!claims) return null;
  const run = openRuns.get(claims.run);

  if (!run || run.revoked || run.signal.aborted) return null;

  if (claims.sub !== run.userId || claims.space !== run.publicSpace || claims.scp !== run.scp) return null;
  const row = await queryOne<{ user_id: string; status: string }>('SELECT user_id, status FROM ai_runs WHERE id = $1', [run.runId]);

  if (!row || row.status !== 'running' || row.user_id !== run.userId) return null;
  const user = await findUserById(run.userId);

  if (!user || user.disabled) {
    run.fail('access_denied', 'run user disabled');

    return null;
  }

  return run.revoked || run.signal.aborted ? null : run;
}

async function callTool(run: OpenRun, name: string, args: Record<string, unknown>): Promise<AssistantToolResult> {
  // No await between this check and the start of the call below.
  if (run.revoked || run.signal.aborted) return { text: 'This run has ended.', isError: true };
  run.toolCalls += 1;

  if (run.toolCalls > AGENT_RUN_LIMITS.toolCalls) {
    run.fail('limit', 'tool calls');

    return { text: 'This run has used all of its tool calls.', isError: true };
  }

  run.onActivity();

  try {
    return await run.tools.call(name, args);
  } catch {
    // The handle rejects only when the run was aborted during the call.
    return { text: 'This run has ended.', isError: true };
  } finally {
    run.onActivity();
  }
}

/** The MCP server of one /mcp request of a granted run: the run's tool handle, unchanged. */
export function buildGrantedRunMcpServer(run: OpenRun): Server {
  const server = new Server({ name: 'sotai', title: productName(), version: FOLIO_SERVER_VERSION }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: run.tools.definitions as never }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const result = await callTool(run, params.name, params.arguments ?? {});

    return { content: [{ type: 'text' as const, text: result.text }], isError: result.isError };
  });

  return server;
}
