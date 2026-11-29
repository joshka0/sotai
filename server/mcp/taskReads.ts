import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import { getPool, query } from "../db/pool.js";
import { visiblePagesSql } from "../authorization/visibility.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { personKeysOf } from "../tasks/assignments.js";
import { selectMyTasks, type TaskFacts } from "../tasks/myTasks.pure.js";
import { taskRuleSettings } from "../taskReminders/config.js";
import { assignedUsernames, dueDateOf, isOpen, localTime } from "../taskReminders/rules.js";
import { CONTENT_IS_DATA_NOTE, MCP_TASKS_DEFAULT_LIMIT, MCP_TASKS_MAX_LIMIT, NOT_ON_PUBLIC_SITE, READ_ONLY } from './metadata.js';
import { publicSpaceOf, viewerOf } from './authorization.js';
import { errorResult, structuredResult } from './results.js';


const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A `YYYY-MM-DD` that names a real calendar day. */
const calendarDate = z.string().regex(DATE, 'expected a date YYYY-MM-DD').refine((date) => {
  // Zod runs this check even after the pattern fails, so the date can be invalid here.
  const parsed = new Date(`${date}T00:00:00Z`);

  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}, 'not a calendar date');


export function registerTaskReads(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_list_my_tasks',
    {
      outputSchema: outputSchemas.sotai_list_my_tasks,
      annotations: READ_ONLY,
      title: 'List my tasks',
      description: `Lists the open tasks assigned to the caller, across every space, earliest due date first. A task is a document page whose front matter has a \`due\` date and names the caller as \`@username\` in a property the space types as \`person\`; a task whose \`state\` is a done state (TASK_DONE_STATES, by default Done, Closed or Cancelled) is left out. Only pages the caller can open count. Each task has id, space, title, path, url, \`due\` (YYYY-MM-DD), \`state\` (as written, or null) and \`overdue\` (due before today). \`dueFrom\` and \`dueTo\` narrow the due dates (both inclusive). Answers at most limit tasks (default ${MCP_TASKS_DEFAULT_LIMIT}); \`total\` counts every match. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: {
        dueFrom: calendarDate.optional().describe('Only tasks due on or after this date, YYYY-MM-DD'),
        dueTo: calendarDate.optional().describe('Only tasks due on or before this date, YYYY-MM-DD'),
        limit: z.number().int().optional().describe(`Maximum number of tasks to return, 1-${MCP_TASKS_MAX_LIMIT} (default ${MCP_TASKS_DEFAULT_LIMIT})`),
      },
    },
    async ({ dueFrom, dueTo, limit }) => {
      // A public-site visitor is nobody: nothing is assigned to them.
      if (publicSpaceOf(actor) !== undefined) return errorResult(NOT_ON_PUBLIC_SITE);

      if (dueFrom !== undefined && dueTo !== undefined && dueFrom > dueTo) return errorResult('dueFrom is after dueTo');
      const { timeZone, doneStates } = taskRuleSettings();
      const today = localTime(Date.now(), timeZone).date;
      const cap = Math.min(MCP_TASKS_MAX_LIMIT, Math.max(1, Math.floor(limit ?? MCP_TASKS_DEFAULT_LIMIT)));
      // A disabled user reads nothing, as in sotai_search_pages.
      const username = actor.user.username?.toLowerCase();

      if (actor.user.disabled || !username) return structuredResult({ tasks: [], total: 0, truncated: false });

      // The same ACL as search (visiblePagesSql), in SQL. The `@username` test only narrows the rows; the rules decide.
      const params: unknown[] = [`@${username}`];
      const visible = await visiblePagesSql('p', viewerOf(actor), params, { excludeTemplates: true });

      const rows = await query<{ id: string; space_slug: string; title: string; path: string; frontmatter: unknown }>(
        `SELECT p.id, p.space_slug, p.title, p.path, p.frontmatter FROM pages_index p
          WHERE p.kind = 'doc' AND jsonb_typeof(p.frontmatter) = 'object' AND p.frontmatter ? 'due'
            AND strpos(lower(p.frontmatter::text), $1) > 0 AND ${visible}`,
        params,
      );

      const personKeys = new Map<string, Promise<string[]>>();
      const facts: TaskFacts[] = [];

      for (const row of rows) {
        let keys = personKeys.get(row.space_slug);

        if (!keys) {
          keys = personKeysOf(getPool(), row.space_slug);
          personKeys.set(row.space_slug, keys);
        }

        const frontmatter = row.frontmatter as Record<string, unknown>;
        facts.push({
          id: row.id,
          space: row.space_slug,
          title: row.title,
          path: row.path,
          due: dueDateOf(frontmatter.due, timeZone),
          state: frontmatter.state,
          open: isOpen(frontmatter.state, doneStates),
          assignees: assignedUsernames(frontmatter, await keys),
        });
      }

      const { tasks, total } = selectMyTasks(facts, { username, today, dueFrom, dueTo, limit: cap });

      return structuredResult({ tasks: tasks.map((task) => ({ ...task, url: pageUrl(task.space, task.id) })), total, truncated: total > tasks.length });
    },
  );
}
