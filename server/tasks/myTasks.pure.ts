/**
 * Which task pages `sotai_list_my_tasks` returns to a user, without I/O. The shell
 * (server/mcp/taskReads.ts) applies the reminder rules of
 * server/taskReminders/rules.ts to each readable document page first, so a
 * task here is exactly what reminds its assignees: a due date, an open state,
 * and the user's username in a `person` property (ADR 0018). The caller passes
 * `today` in the reminder time zone.
 */

/** One readable document page, with the reminder rules already applied to its front matter. */
export interface TaskFacts {
  id: string;
  space: string;
  title: string;
  path: string;
  /** The local due date (rules.ts `dueDateOf`), or null when `due` is missing or not a date. */
  due: string | null;
  /** The front matter `state`, as written. */
  state: unknown;
  /** Whether `state` is not a done state (rules.ts `isOpen`). */
  open: boolean;
  /** The lower-case usernames of the page's `person` properties (rules.ts `assignedUsernames`). */
  assignees: readonly string[];
}

export interface MyTasksQuery {
  /** The caller's username. */
  username: string;
  /** Today's date (`YYYY-MM-DD`) in the reminder time zone. */
  today: string;
  /** Only tasks due on or after this date. */
  dueFrom?: string;
  /** Only tasks due on or before this date. */
  dueTo?: string;
  /** At most this many tasks, at least 1. */
  limit: number;
}

export interface MyTask {
  id: string;
  space: string;
  title: string;
  path: string;
  due: string;
  /** The front matter `state` when it is text, else null. */
  state: string | null;
  /** Due before `today`. */
  overdue: boolean;
}

export interface MyTasks {
  /** Sorted by due date, then space, title and id. */
  tasks: MyTask[];
  /** Matching tasks before the limit. */
  total: number;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The open tasks assigned to `query.username` and due in the window, earliest due date first. */
export function selectMyTasks(pages: readonly TaskFacts[], query: MyTasksQuery): MyTasks {
  const username = query.username.toLowerCase();
  const matching: MyTask[] = [];

  for (const page of pages) {
    const due = page.due;

    if (due === null || !page.open || !page.assignees.includes(username)) continue;

    if (query.dueFrom !== undefined && due < query.dueFrom) continue;

    if (query.dueTo !== undefined && due > query.dueTo) continue;
    matching.push({
      id: page.id,
      space: page.space,
      title: page.title,
      path: page.path,
      due,
      state: typeof page.state === 'string' ? page.state : null,
      overdue: due < query.today,
    });
  }

  matching.sort((a, b) => compare(a.due, b.due) || compare(a.space, b.space) || compare(a.title, b.title) || compare(a.id, b.id));

  return { tasks: matching.slice(0, Math.max(1, query.limit)), total: matching.length };
}
