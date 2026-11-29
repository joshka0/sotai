/**
 * Which users a task page reminds on a date (docs/design/task-reminders.md,
 * "Which reminders exist"). The scanner asks it for today; the worker asks it
 * again for each claimed row, with the row's stored due date.
 *
 * The page row comes from pages_index, so a trashed page (it leaves the index)
 * and a page of another kind never remind. The people rule is the one of task
 * assignment notifications (server/tasks/assignments.ts, ADR 0018).
 */
import type { User } from '../../shared/contracts.js';
import type { Db } from '../db/pool.js';
import { activeReaders, personKeysOf } from '../tasks/assignments.js';
import type { TaskReminderConfig } from './config.js';
import { assignedUsernames, remindsOn } from './rules.js';

/** A document page as the reminder rules read it. */
export interface TaskPage {
  id: string;
  space_slug: string;
  title: string;
  frontmatter: unknown;
}

/** The `person` keys of each space, read once per scan or worker run. */
export type PersonKeyCache = Map<string, Promise<string[]>>;

function frontmatterObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** The users `page` reminds on `date`; none when its due date, state or assignees do not ask for it. */
export async function remindedUsers(db: Db, page: TaskPage, date: string, config: TaskReminderConfig, keys: PersonKeyCache): Promise<User[]> {
  const frontmatter = frontmatterObject(page.frontmatter);

  if (!frontmatter || !remindsOn(frontmatter, date, config.timeZone, config.doneStates)) return [];
  let personKeys = keys.get(page.space_slug);

  if (!personKeys) {
    personKeys = personKeysOf(db, page.space_slug);
    keys.set(page.space_slug, personKeys);
  }

  return activeReaders(db, page.id, assignedUsernames(frontmatter, await personKeys));
}
