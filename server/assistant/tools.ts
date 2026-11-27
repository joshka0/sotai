import { productName } from '../theme/index.js';
/**
 * AI assistant — the provider-neutral tool handle of one run. It connects
 * Sotai's own MCP server (server/mcp.ts) to an MCP client over the SDK's
 * InMemoryTransport, so the assistant calls the exact same RBAC-checked tool
 * implementations a PAT-authenticated MCP client would. No HTTP round trip,
 * no separate process, no copy of the access checks.
 *
 * The handle owns discovery, filtering, execution, truncation and cleanup.
 * A runtime adapter only converts `definitions`, arguments and the
 * `{ text, isError }` result into its provider's shapes (cursorTools.ts,
 * bedrock/turn.ts).
 *
 * Ask mode gets read-only tools only: write tools are filtered out by name
 * BEFORE the model ever sees them (never relying solely on the MCP server's
 * own scope check, which is the second line of defense) — the actor's own
 * scopes are set to ['read'] for ask, ['read','write'] for agent, so even a
 * name that slipped through the filter would still be rejected server-side.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { AssistantRunMode } from '../../shared/contracts.js';
import type { User } from '../../shared/contracts.js';
import { reportUnansweredQuestionInputSchema } from '../../shared/contracts.js';
import { MCP_WRITE_TOOL_NAMES, buildSotaiMcpServer } from '../mcp.js';
import { ASSET_TRANSFER_TOOL_NAMES } from '../mcp/assetTransfer.js';
import { isSystemUser } from '../auth/session.js';
import { MAX_UNANSWERED_REPORTS_PER_RUN, insertUnanswered } from './analytics.js';
import { listAssistantSkillNames, readAssistantSkill } from './skills.js';
import { READ_SKILL_TOOL } from './context.js';
import type { RunWrites } from '../db/runWrites.js';
import { raceAbort } from './runtimeErrors.js';

export { READ_SKILL_TOOL } from './context.js';

const MAX_TOOL_RESPONSE_CHARS = 120_000;

/**
 * MCP tools the assistant is not offered. The compact `sotai_search` and `sotai_fetch`
 * tools duplicate `sotai_search_pages` and `sotai_read_page`. The attachment
 * transfer tools bind a session to an /mcp bearer credential, which an assistant run does not have (ADR 0019).
 */
export const MCP_ONLY_TOOL_NAMES = new Set<string>(['sotai_search', 'sotai_fetch', 'sotai_share_node', ...ASSET_TRANSFER_TOOL_NAMES]);

/** Not offered to a public-site run at all (the MCP server refuses them for a public actor too): history shows authors and old revisions, the property list shows properties, which a public site never does, and a visitor has no tasks. */
const NOT_ON_PUBLIC_SITE_TOOL_NAMES = new Set(['sotai_page_history', 'sotai_page_at_sha', 'sotai_list_properties', 'sotai_list_my_tasks']);

export interface AssistantToolDefinition {
  name: string;
  description: string;
  /** A JSON Schema object. */
  inputSchema: Record<string, unknown>;
}

/** The first text block of a result, capped; `isError` marks a refusal or failure the model should see as such. */
export interface AssistantToolResult {
  text: string;
  isError: boolean;
}

export interface AssistantToolHandle {
  definitions: AssistantToolDefinition[];
  call: (name: string, args: Record<string, unknown>) => Promise<AssistantToolResult>;
  close: () => Promise<void>;
}

interface LocalTool {
  definition: AssistantToolDefinition;
  run: (args: Record<string, unknown>) => Promise<AssistantToolResult>;
}

const failure = (text: string): AssistantToolResult => ({ text, isError: true });

const success = (text: string): AssistantToolResult => ({ text, isError: false });

function truncate(text: string): { truncated: boolean; body: string } {
  if (text.length <= MAX_TOOL_RESPONSE_CHARS) return { truncated: false, body: text };

  return { truncated: true, body: `${text.slice(0, MAX_TOOL_RESPONSE_CHARS)}\n…[truncated]` };
}

/** Where the built-in report_unanswered_question tool writes: the run it belongs to and where that run was started from. */
export interface AssistantToolContext {
  runId: string;
  conversationId: string;
  space: string | null;
  pageId: string | null;
  /**
   * Public sites: the published space an anonymous visitor's run is confined to
   * (server/assistant/publicRoutes.ts). Becomes McpActor.publicSpace — see its
   * doc comment in mcp.ts. Such a run is Ask-only.
   */
  publicSpace?: string | null;
  /** The run's abort signal: once it aborts, no tool call and no write of a tool call starts. */
  signal: AbortSignal;
  /** The run's tool writes; the run manager waits for them before the run ends (server/db/runWrites.ts). */
  writes: RunWrites;
}

export const REPORT_UNANSWERED_TOOL = 'report_unanswered_question';

/**
 * Built-in (not MCP) tool: lets the assistant flag a question the space's
 * pages could not answer, for the admin analytics. Never throws into the run —
 * a failure comes back as an isError result, and a run records at most
 * MAX_UNANSWERED_REPORTS_PER_RUN reports.
 */
function buildReportUnansweredTool(user: User, context: AssistantToolContext): LocalTool {
  return { definition: { name: REPORT_UNANSWERED_TOOL, description:
      `Report a user question that the available ${productName()} pages could not answer, or that you answered without confidence ` +
      '(inferred, contradictory or outdated pages). Call it at most once per question, then continue answering the user. ' +
      'This is for the documentation owners; it is not shown to the user.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: "The user's question, restated so that it reads on its own." },
        reason: {
          type: 'string',
          enum: ['no_answer', 'low_confidence'],
          description: 'no_answer: the pages do not contain the answer. low_confidence: you answered but are not sure.',
        },
        missing: {
          type: 'string',
          description:
            'What is missing or unclear in the documentation, in one or two short sentences. It is rendered as Markdown for the documentation owners: ' +
            `link each ${productName()} page you actually opened in this run that is related to the gap, as [<title>](/s/<space>/p/<id>) ` +
            '(the same relative links as in your answers; take space and id from the tool results). Never invent a link and never link a page you did not read in this run.',
        },
      },
      required: ['question', 'reason'],
    } },
    async run(args) {
      const fail = failure;

      try {
        const parsed = reportUnansweredQuestionInputSchema.safeParse(args);

        if (!parsed.success) return fail(`Invalid arguments: ${parsed.error.issues[0]?.message ?? 'invalid input'}`);

        const outcome = await insertUnanswered({
          conversationId: context.conversationId,
          runId: context.runId,
          userId: user.id,
          space: context.space,
          pageId: context.pageId,
          question: parsed.data.question,
          reason: parsed.data.reason,
          missing: parsed.data.missing?.trim() || null,
        });

        if (outcome !== 'inserted') return success('Already recorded.');

        return success('Recorded. Continue answering the user.');
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'could not record the report');
      }
    },
  };
}

/**
 * Built-in (not MCP) tool: returns one of the skill texts the server ships.
 * It exists because the run offers the model NO file or shell tools (see
 * ASSISTANT_BUILTIN_TOOLS in cursorRuntime.ts): the Cursor agent runs without
 * an OS sandbox, so a built-in read/grep/shell tool could open any file of the
 * server process, including the git repositories of spaces the user cannot
 * read. Skills used to be read from the conversation workspace with that tool.
 * The name is matched against the shipped skill directory, never used as a path.
 */
async function buildReadSkillTool(): Promise<LocalTool> {
  const names = await listAssistantSkillNames();

  return { definition: { name: READ_SKILL_TOOL, description: `Returns the working instructions of one skill (how to use the ${productName()} tools, page syntax, boards, data tables, forms, bases). Call it once per conversation for the skill the task needs.`,
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', enum: names, description: 'Skill name.' } },
      required: ['name'],
    } },
    async run(args) {
      const name = typeof args.name === 'string' ? args.name : '';
      const text = await readAssistantSkill(name);

      if (text === null) return failure(`Unknown skill. Available: ${names.join(', ')}`);

      return success(text);
    },
  };
}

/**
 * Opens the assistant's in-process tool set for one run. Every runtime offers
 * this one set. close() tears the client/server pair down again once the run
 * is over.
 */
export async function openAssistantTools(
  user: User,
  runMode: AssistantRunMode,
  context: AssistantToolContext,
): Promise<AssistantToolHandle> {
  const publicSpace = context.publicSpace?.trim() || undefined;

  // A public-site run (an anonymous visitor) is read-only, always; and the system user it acts as never runs unconfined.
  if (publicSpace !== undefined && runMode !== 'ask') throw new Error('a public-site assistant run is Ask-only');

  if (publicSpace === undefined && isSystemUser(user)) throw new Error('a system user can only run confined to a public site');

  const server = buildSotaiMcpServer({
    assistant: true,
    user,
    scopes: runMode === 'agent' ? ['read', 'write'] : ['read'],
    tokenId: publicSpace !== undefined ? 'assistant-public' : 'assistant',
    ...(publicSpace !== undefined ? { publicSpace } : {}),
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'sotai-assistant', version: '1.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  const tools = new Map<string, LocalTool>();
  const { tools: mcpTools } = await client.listTools();

  for (const tool of mcpTools) {
    if (MCP_ONLY_TOOL_NAMES.has(tool.name)) continue;

    // Ask hides every write tool before the model sees it: exactly MCP_WRITE_TOOL_NAMES, the list mcp.test.ts checks
    // against each tool's readOnlyHint — one list, so a new write tool cannot reach Ask by being forgotten in a copy
    // here (sotai_board_ops once was). The Ask actor's 'read'-only scope is the second line of defence.
    if (runMode === 'ask' && MCP_WRITE_TOOL_NAMES.has(tool.name)) continue;

    if (publicSpace !== undefined && (MCP_WRITE_TOOL_NAMES.has(tool.name) || NOT_ON_PUBLIC_SITE_TOOL_NAMES.has(tool.name))) continue;
    tools.set(tool.name, {
      definition: { name: tool.name, description: tool.description ?? '', inputSchema: tool.inputSchema as Record<string, unknown> },
      async run(args) {
        try {
          const result = await client.callTool({ name: tool.name, arguments: args });
          const content = Array.isArray(result.content) ? (result.content as Array<{ type: string; text?: string }>) : [];
          const text = truncate(content.find((c) => c.type === 'text')?.text ?? '').body;

          return result.isError ? failure(text) : success(text);
        } catch (error) {
          return failure(error instanceof Error ? error.message : 'tool call failed');
        }
      },
    });
  }

  // Built-in, in both modes, and deliberately not registered in the public MCP server (mcp.ts).
  tools.set(REPORT_UNANSWERED_TOOL, buildReportUnansweredTool(user, context));
  tools.set(READ_SKILL_TOOL, await buildReadSkillTool());

  return {
    definitions: [...tools.values()].map((tool) => tool.definition),
    // Rejects with AssistantRunCancelledError once the run is aborted. A call already running is detached: none of its
    // statements starts after the abort, and the run manager waits for those already started (server/db/runWrites.ts).
    call: (name, args) => raceAbort(
      () => context.writes.run(context.signal, async () => (await tools.get(name)?.run(args)) ?? failure(`Unknown tool: ${name}`)),
      context.signal,
    ),
    close: async () => {
      await client.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    },
  };
}
