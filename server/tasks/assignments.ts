/**
 * Task assignment notifications (ADR 0018). A save that adds a username to a
 * `person` property of a document page notifies that user.
 *
 * Every body change of a text page is stored through `writePageContent`
 * (server/content/pageContent.ts): the properties panel, a base cell, MCP
 * tools, the editor and a version restore end there. It calls
 * `recordAssignments` in the transaction of the save, under the page content
 * row lock. A new page is covered by `createPage` in authorization/resources.ts, which calls it once the
 * page's authorization node exists: before that nobody can be checked for the right to read it.
 * The comparison is between the body before and after, both read under that lock, so two saves of
 * the same new assignee cannot both see it as new, and a save that keeps an assignee finds nothing new.
 *
 * The notice rows are written in that transaction: the save is stored together
 * with every notice it owes, or not at all. A recipient is skipped, not an
 * error, when the user does not exist, is disabled or system, cannot read the
 * page now, or is the saver. The socket signal is a content-free `refresh` that
 * the caller sends after the commit.
 *
 * Only document pages count: their properties are the front matter of the body.
 * Tables, forms, boards and files keep theirs elsewhere (properties.ts).
 */
import type { PoolClient } from 'pg';
import type { User } from '../../shared/contracts.js';
import { personUsernames } from '../../shared/person.js';
import { effectivePageRole, isSystemUser, roleAtLeast } from '../auth/session.js';
import { rowToUser, type UserRow } from '../auth/userRecord.js';
import { readFrontmatterBlock } from '../frontmatter.js';
import { notifyRefresh } from '../notifications/dispatch.js';
import { insertTaskNotifications } from '../notifications/store.js';
import { parseTypesFile, PROPERTY_TYPES_FILE } from '../propertyTypes.js';
import { saveActorId } from './saveActor.js';

type Db = Pick<PoolClient, 'query'>;

const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** The leading front matter block of a file text, or ''. */
function leadingBlock(raw: string): string {
  return FRONT_MATTER.exec(raw)?.[0] ?? '';
}

/** The usernames in each `person` key of a block, or undefined when the block cannot be read. */
function assignees(raw: string, personKeys: readonly string[]): Map<string, string[]> | undefined {
  const block = readFrontmatterBlock(raw);

  if (!block.parseable) return undefined;

  return new Map(personKeys.map((key) => [key, personUsernames(block.data[key])]));
}

/** The keys the space types as `person` (`.sotai/properties.json`), read on the caller's connection. */
export async function personKeysOf(db: Db, space: string): Promise<string[]> {
  const file = (await db.query<{ content: string }>('SELECT content FROM space_settings WHERE space_slug = $1 AND name = $2', [space, PROPERTY_TYPES_FILE])).rows[0];
  const types = file ? parseTypesFile(file.content)?.types : undefined;

  return Object.entries(types ?? {}).flatMap(([key, type]) => (type === 'person' ? [key] : []));
}

/**
 * The users among `usernames` who are people a task can name: they exist, are
 * active, are not system users, and can read the page now. Task due reminders
 * (server/taskReminders) use the same rule.
 */
export async function activeReaders(db: Db, pageId: string, usernames: readonly string[]): Promise<User[]> {
  if (usernames.length === 0) return [];
  const users = (await db.query<UserRow>('SELECT * FROM users WHERE username = ANY($1::text[])', [usernames])).rows.map(rowToUser);
  const readers: User[] = [];

  for (const user of users) {
    if (user.disabled || isSystemUser(user)) continue;

    if (roleAtLeast(await effectivePageRole(user, { id: pageId }), 'viewer')) readers.push(user);
  }

  return readers;
}

/**
 * Writes the `task_assigned` rows that the save of `after` over `before` owes,
 * in the caller's transaction. Returns the recipients, for `announceAssigned`
 * after the commit.
 */
export async function recordAssignments(db: Db, save: { pageId: string; before: string; after: string }): Promise<string[]> {
  const block = leadingBlock(save.after);

  if (block === '' || block === leadingBlock(save.before)) return [];
  const page = (await db.query<{ kind: string; space_slug: string }>('SELECT kind, space_slug FROM pages_index WHERE id = $1', [save.pageId])).rows[0];

  if (page?.kind !== 'doc') return [];
  const personKeys = await personKeysOf(db, page.space_slug);

  if (personKeys.length === 0) return [];
  const now = assignees(save.after, personKeys);
  // A block that was unreadable before cannot tell who was assigned: nobody is "new" then.
  const was = assignees(save.before, personKeys);

  if (!now || !was) return [];
  // Each key on its own: naming a user in `assignee` is a new assignment even when `reviewer` names them. Each user once.
  const added = [...new Set([...now].flatMap(([key, names]) => names.filter((username) => !was.get(key)?.includes(username))))];

  if (added.length === 0) return [];

  const actor = saveActorId();
  const recipients = (await activeReaders(db, save.pageId, added)).flatMap((user) => (user.id === actor ? [] : [user.id]));

  return (await insertTaskNotifications(db, recipients, save.pageId, actor ?? null)).map((row) => row.userId);
}

/** After the save committed: tell the recipients' open tabs to read the feed again. */
export function announceAssigned(userIds: readonly string[]): void {
  if (userIds.length > 0) notifyRefresh([...userIds]);
}
