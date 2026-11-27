/**
 * The reminder scanner (docs/design/task-reminders.md, "Scanner"). From the
 * reminder hour on, each run inserts one outbox row per reminder due today.
 * A key is inserted at most once, ever: ON CONFLICT DO NOTHING on the unique
 * (page, user, due date). One replica scans at a time: the run holds a
 * transaction-level advisory lock, and a replica that cannot take it skips the
 * run without reading a page.
 */
import { getPool } from '../db/pool.js';
import * as authorization from '../authorization/store.js';
import type { TaskReminderConfig } from './config.js';
import { remindedUsers, type PersonKeyCache, type TaskPage } from './eligibility.js';
import { addDays, reminderDate } from './rules.js';

/** The advisory lock namespace of the scan; the second key is the schema, as in entraSync/runStore.ts. */
const SCAN_LOCK_NAMESPACE = 590164;

export async function scanDueTasks(config: TaskReminderConfig): Promise<void> {
  const date = reminderDate(Date.now(), config.timeZone);

  if (date === null) return;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const lock = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_xact_lock($1, hashtext(current_schema())) AS locked', [SCAN_LOCK_NAMESPACE]);

    if (!lock.rows[0].locked) {
      await client.query('ROLLBACK');

      return;
    }

    // A date-time with an offset can name the day before or after its local date: read those too, the rules decide.
    const pages = await client.query<TaskPage>(
      `SELECT id, space_slug, title, frontmatter FROM pages_index
        WHERE kind = 'doc' AND left(frontmatter->>'due', 10) = ANY($1::text[])`,
      [[addDays(date, -1), date, addDays(date, 1)]],
    );

    await authorization.refresh();
    const keys: PersonKeyCache = new Map();
    const inserted: string[] = [];

    for (const page of pages.rows) {
      const users = await remindedUsers(client, page, date, config, keys);

      if (users.length === 0) continue;

      const rows = await client.query<{ id: string }>(
        `INSERT INTO task_reminders (page_id, user_id, due_date)
         SELECT $1, unnest($2::uuid[]), $3::date
         ON CONFLICT (page_id, user_id, due_date) DO NOTHING RETURNING id`,
        [page.id, users.map((user) => user.id), date],
      );

      inserted.push(...rows.rows.map((row) => row.id));
    }

    await client.query('COMMIT');

    if (inserted.length > 0) {
      console.log(`[task-reminders] scan date=${date} pages=${pages.rows.length} inserted=${inserted.length} ids=${inserted.join(',')}`);
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
