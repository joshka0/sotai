/**
 * The reminder worker (docs/design/task-reminders.md, "Worker"). One run:
 *
 * 1. Expires every `pending` row whose due date has ended in the time zone.
 * 2. Claims up to 50 `pending` rows whose `next_attempt_at` has come, in one
 *    autocommit statement (FOR UPDATE SKIP LOCKED): a fresh `claim_id` and a
 *    2-minute deadline in `next_attempt_at`. The row locks end with the
 *    statement, before any I/O.
 * 3. Keeps only the rows still `pending` with this claim.
 * 4. Checks each reminder again with its stored due date; a row that no longer
 *    holds becomes `dropped` while its day lasts.
 * 5. Reads the day again: a row whose due day has ended is not sent and
 *    becomes `expired`. The recheck can cross midnight, so this read comes
 *    after it and just before the send.
 * 6. Sends the rest in one request and applies each event's result.
 *
 * Every status change is conditional on `pending`, and every write of this
 * worker also on its `claim_id`. A claim can expire between step 3 and the
 * send; the agent service posts one event id at most once.
 */
import { randomUUID } from 'node:crypto';
import { authConfig, ENTRA_PROVIDER_ID } from '../auth/config.js';
import * as authorization from '../authorization/store.js';
import { getPool, query } from '../db/pool.js';
import type { TaskReminderConfig } from './config.js';
import { postEvents, type TaskDueEvent } from './delivery.js';
import { remindedUsers, type PersonKeyCache, type TaskPage } from './eligibility.js';
import { localTime, retryDelayMinutes } from './rules.js';

const BATCH_LIMIT = 50;

const CLAIM_SQL = `UPDATE task_reminders SET claim_id = $1, next_attempt_at = now() + interval '2 minutes'
  WHERE id IN (SELECT id FROM task_reminders
                WHERE status = 'pending' AND next_attempt_at <= now()
                ORDER BY next_attempt_at, id LIMIT $2 FOR UPDATE SKIP LOCKED)
  RETURNING id, page_id, user_id, due_date::text AS due_date, attempts`;

const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ClaimedRow {
  id: string;
  page_id: string;
  user_id: string;
  due_date: string;
  attempts: number;
}

function today(config: TaskReminderConfig): string {
  return localTime(Date.now(), config.timeZone).date;
}

function log(message: string): void {
  console.log(`[task-reminders] ${message}`);
}

async function expireEnded(config: TaskReminderConfig): Promise<void> {
  const rows = await query<{ id: string }>(
    `UPDATE task_reminders SET status = 'expired', settled_at = now()
      WHERE status = 'pending' AND due_date < $1::date RETURNING id`,
    [today(config)],
  );

  if (rows.length > 0) log(`expired=${rows.length} ids=${rows.map((row) => row.id).join(',')}`);
}

/** A client of its own: the claim is one promise-based autocommit statement. */
async function claim(claimId: string): Promise<ClaimedRow[]> {
  const client = await getPool().connect();

  try {
    return (await client.query<ClaimedRow>(CLAIM_SQL, [claimId, BATCH_LIMIT])).rows;
  } finally {
    client.release();
  }
}

async function stillClaimed(claimId: string, rows: readonly ClaimedRow[]): Promise<ClaimedRow[]> {
  const owned = new Set((await query<{ id: string }>(
    `SELECT id FROM task_reminders WHERE id = ANY($1::uuid[]) AND status = 'pending' AND claim_id = $2`,
    [rows.map((row) => row.id), claimId],
  )).map((row) => row.id));

  return rows.filter((row) => owned.has(row.id));
}

/** Expires rows of this claim whose due day ended before they were sent; returns how many changed. */
async function expireClaimed(claimId: string, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;

  return (await getPool().query(
    `UPDATE task_reminders SET status = 'expired', settled_at = now()
      WHERE id = ANY($1::uuid[]) AND claim_id = $2 AND status = 'pending'`,
    [ids, claimId],
  )).rowCount ?? 0;
}

/**
 * Settles rows of this claim; returns how many changed. A result from the agent
 * service settles as itself even after the due day ended (the reminder did or did
 * not reach a chat); only a drop decided after the day ended gives way to expiry.
 */
async function settle(config: TaskReminderConfig, claimId: string, ids: readonly string[], status: 'delivered' | 'no_chat' | 'dropped'): Promise<number> {
  if (ids.length === 0) return 0;

  return (await getPool().query(
    `UPDATE task_reminders SET status = $3, settled_at = now()
      WHERE id = ANY($1::uuid[]) AND claim_id = $2 AND status = 'pending' AND ($3 <> 'dropped' OR due_date >= $4::date)`,
    [ids, claimId, status, today(config)],
  )).rowCount ?? 0;
}

/** Records a failed attempt of a row of this claim and sets its retry time. */
async function retry(config: TaskReminderConfig, claimId: string, row: ClaimedRow): Promise<number> {
  return (await getPool().query(
    `UPDATE task_reminders SET attempts = attempts + 1, next_attempt_at = now() + make_interval(mins => $3)
      WHERE id = $1 AND claim_id = $2 AND attempts = $4 AND status = 'pending' AND due_date >= $5::date`,
    [row.id, claimId, retryDelayMinutes(row.attempts + 1), row.attempts, today(config)],
  )).rowCount ?? 0;
}

/** The events of the rows that still hold, and the ids of the rows that do not. */
async function recheck(config: TaskReminderConfig, rows: readonly ClaimedRow[]): Promise<{ events: TaskDueEvent[]; sent: ClaimedRow[]; dropped: string[] }> {
  await authorization.refresh();
  const pool = getPool();

  const pages = new Map((await query<TaskPage>(
    `SELECT id, space_slug, title, frontmatter FROM pages_index WHERE kind = 'doc' AND id = ANY($1::text[])`,
    [[...new Set(rows.map((row) => row.page_id))]],
  )).map((page) => [page.id, page]));

  const oids = new Map((await query<{ user_id: string; account_id: string }>(
    'SELECT user_id, account_id FROM accounts WHERE provider_id = $1 AND user_id = ANY($2::uuid[])',
    [ENTRA_PROVIDER_ID, [...new Set(rows.map((row) => row.user_id))]],
  )).filter((account) => OBJECT_ID.test(account.account_id)).map((account) => [account.user_id, account.account_id.toLowerCase()]));

  const keys: PersonKeyCache = new Map();
  const reminded = new Map<string, Promise<Set<string>>>();
  const { publicOrigin } = authConfig();
  const events: TaskDueEvent[] = [];
  const sent: ClaimedRow[] = [];
  const dropped: string[] = [];

  for (const row of rows) {
    const page = pages.get(row.page_id);
    const key = `${row.page_id}\n${row.due_date}`;
    let users = reminded.get(key);

    if (!users) {
      users = page ? remindedUsers(pool, page, row.due_date, config, keys).then((found) => new Set(found.map((user) => user.id))) : Promise.resolve(new Set<string>());
      reminded.set(key, users);
    }

    if (!page || !(await users).has(row.user_id)) {
      dropped.push(row.id);
      continue;
    }

    sent.push(row);
    events.push({
      id: row.id,
      kind: 'task_due',
      due: row.due_date,
      user: { id: row.user_id, entraOid: oids.get(row.user_id) ?? null },
      page: { id: page.id, title: page.title, url: `${publicOrigin}/s/${encodeURIComponent(page.space_slug)}/p/${encodeURIComponent(page.id)}` },
    });
  }

  return { events, sent, dropped };
}

export async function deliverReminders(config: TaskReminderConfig): Promise<void> {
  await expireEnded(config);
  const claimId = randomUUID();
  const claimed = await claim(claimId);

  if (claimed.length === 0) return;
  const owned = await stillClaimed(claimId, claimed);

  if (owned.length < claimed.length) log(`claim ${claimId} lost=${claimed.length - owned.length} before send`);

  if (owned.length === 0) return;
  const checked = await recheck(config, owned);
  // The day check comes after the recheck, which can cross midnight, and just before the send.
  // A row whose due day has ended expires, whether the recheck kept or dropped it.
  const day = today(config);
  const dueOf = new Map(owned.map((row) => [row.id, row.due_date]));
  const droppedOpen = checked.dropped.filter((id) => (dueOf.get(id) ?? '') >= day);
  const droppedEnded = checked.dropped.filter((id) => (dueOf.get(id) ?? '') < day);
  const droppedCount = await settle(config, claimId, droppedOpen, 'dropped');

  if (droppedCount > 0) log(`claim ${claimId} dropped=${droppedCount} ids=${droppedOpen.join(',')}`);
  const ended = [...droppedEnded, ...checked.sent.filter((row) => row.due_date < day).map((row) => row.id)];
  const expiredCount = await expireClaimed(claimId, ended);

  if (ended.length > 0) log(`claim ${claimId} expired=${expiredCount} before send ids=${ended.join(',')}`);
  const sent = checked.sent.filter((row) => row.due_date >= day);
  const events = checked.events.filter((event) => event.due >= day);

  if (events.length === 0) return;

  const answer = await postEvents(config, events);
  const delivered: string[] = [];
  const noChat: string[] = [];
  const retried: ClaimedRow[] = [];

  for (const row of sent) {
    const result = answer.results?.get(row.id) ?? 'retry';

    if (result === 'delivered') delivered.push(row.id);
    else if (result === 'no_chat') noChat.push(row.id);
    else retried.push(row);
  }

  const settledDelivered = await settle(config, claimId, delivered, 'delivered');
  const settledNoChat = await settle(config, claimId, noChat, 'no_chat');
  // A failed attempt whose due day ended meanwhile expires instead of waiting for the sweep.
  const after = today(config);
  const retryEnded = retried.filter((row) => row.due_date < after).map((row) => row.id);
  const expiredAfter = await expireClaimed(claimId, retryEnded);

  if (retryEnded.length > 0) log(`claim ${claimId} expired=${expiredAfter} after send ids=${retryEnded.join(',')}`);
  let retriedCount = 0;

  for (const row of retried.filter((r) => r.due_date >= after)) retriedCount += await retry(config, claimId, row);
  const failure = answer.results === null ? ` failure="${answer.reason}"` : '';
  log(`claim ${claimId} sent=${events.length} delivered=${settledDelivered} no_chat=${settledNoChat} retried=${retriedCount}${failure} ids=${sent.map((row) => row.id).join(',')}`);
}
