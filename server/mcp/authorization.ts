import { assistantRole, assistantPageRole } from '../assistant/readAccess.js';
import type { SpaceRole, User } from "../../shared/contracts.js";
import * as storage from "../storage.js";
import type { PageIndexEntry } from "../storage.js";
import { userViewer, type PageViewer } from "../authorization/visibility.js";
import { getPublicSpace, isPublicPage, publicReadablePageIds } from "../publicSites.js";
import * as session from "../auth/session.js";
import { isAgentPath } from "../agentPath.js";
import { type McpActor } from './metadata.js';


/** The space a public-site actor is confined to, or undefined for a normal (signed-in / PAT) actor. */
export function publicSpaceOf(actor: McpActor): string | undefined {
  return actor.publicSpace;
}


/** The actor as the SQL ACL fragment (accessSql.ts) sees it: the public reader of its one space, or the user. */
export function viewerOf(actor: McpActor): PageViewer {
  const publicSpace = publicSpaceOf(actor);

  return publicSpace !== undefined ? { kind: 'public', space: publicSpace } : { ...userViewer(actor.user), grantedOnly: actor.assistant === true };
}


/** Page ids of `space` the actor may list (tree, tables). The public actor: the space's public page set. */
export async function listablePageIds(actor: McpActor, space: string): Promise<Set<string>> {
  if (publicSpaceOf(actor) !== undefined) return space === actor.publicSpace ? publicReadablePageIds(space) : new Set();
  const ids = await session.readablePageIds(actor.user, space);

  if (!actor.assistant) return ids;
  const entries = await storage.listEntries(space);
  const visible = await Promise.all(entries.filter(entry => ids.has(entry.id)).map(async entry => (await assistantPageRole(actor.user, entry)) ? entry.id : undefined));

  return new Set(visible.filter((id): id is string => id !== undefined));
}


export async function membershipsOf(actor: McpActor): Promise<Record<string, SpaceRole>> {
  const memberships = await session.membershipsFor(actor.user);

  if (!actor.assistant) return Object.fromEntries(Object.entries(memberships).filter((entry): entry is [string, SpaceRole] => entry[1] !== 'guest'));
  const entries = await Promise.all(Object.keys(memberships).map(async space => [space, await assistantRole(actor.user, space)] as const));

  return Object.fromEntries(entries.filter((entry): entry is readonly [string, SpaceRole] => entry[1] !== undefined));
}

/**
 * Same shape as auth/session.ts's requireSpaceRole, reimplemented off the actor's plain User (no Fastify request
 * here) — returns an error string instead of throwing an HttpError. A public-site actor (actor.publicSpace) is a
 * viewer of that one published space and of nothing else: any other slug is `space not found`.
 */
export async function checkSpaceRole(actor: McpActor, space: string, min: SpaceRole): Promise<string | null> {
  const publicSpace = publicSpaceOf(actor);

  if (publicSpace !== undefined) {
    if (space !== publicSpace || !(await getPublicSpace(space))) return 'space not found';

    return min === 'viewer' ? null : `requires ${min}+ role in this space`;
  }

  const user = actor.user;

  if (!(await storage.spaceExists(space))) return 'space not found';
  const role = actor.assistant ? await assistantRole(user, space) : await session.effectiveRole(user, space);

  // No role at all: the same answer as for a slug that does not exist, so that a caller (the assistant included)
  // cannot probe which private spaces there are. A role that is merely too low (a viewer asking to write) is told so.
  if (role === undefined) return 'space not found';

  if (!session.roleAtLeast(role, min)) return `requires ${min}+ role in this space`;

  return null;
}


/**
 * Same shape as auth/session.ts's requirePageRole — including its `.agent/**` -> "not found" (never a role-mismatch
 * error that would reveal the page exists) for anyone below space/instance admin. A public-site actor reads a page
 * only when it is in its one space AND in that space's public page set; everything else is `page not found`.
 */
export async function checkPageRole(actor: McpActor, id: string, min: SpaceRole): Promise<{ entry?: PageIndexEntry; error?: string }> {
  let entry: PageIndexEntry;

  try {
    entry = await storage.requireEntry(id);
  } catch {
    return { error: 'page not found' };
  }

  const publicSpace = publicSpaceOf(actor);

  if (publicSpace !== undefined) {
    if (entry.space !== publicSpace || !(await isPublicPage(entry))) return { error: 'page not found' };

    return min === 'viewer' ? { entry } : { error: `requires ${min}+ role in this page's space` };
  }

  const user = actor.user;

  if (isAgentPath(entry.relPath) && !(await session.canAdministerSpace(user, entry.space))) return { error: 'page not found' };
  const role = actor.assistant ? await assistantPageRole(user, entry) : await session.effectivePageRole(user, entry);

  // No role at all (a private space, or a page hidden by page-level access): "not found", like `.agent` above.
  if (role === undefined) return { error: 'page not found' };

  if (!session.roleAtLeast(role, min)) return { error: `requires ${min}+ role in this page's space` };

  return { entry };
}


/** Same shape as auth/session.ts's requireAgentWriteAllowed — every tool that lets the caller choose a destination directory (sotai_create_page, sotai_create_board, sotai_table_create) checks this before writing, same reasoning as its doc comment: `.agent` content rides into the assistant's own system prompt. */
export async function checkAgentWriteAllowed(user: User, space: string, parentPath: string): Promise<string | null> {
  if (isAgentPath(storage.normalizeDirParam(parentPath)) && !(await session.canAdministerSpace(user, space))) return '.agent is admin-only';

  return null;
}


/** Checks role + that the target page really is a data table; one shared shape for every sotai_table_* tool. */
/** A formula read for an agent uses a sheet only when that agent could read the sheet itself. */
export function mcpFormulaReader(actor: McpActor): { canReadSheet: (pageId: string) => Promise<boolean> } {
  return { canReadSheet: async (pageId) => !(await checkTableRole(actor, pageId, 'viewer')).error };
}

export async function checkTableRole(actor: McpActor, id: string, min: SpaceRole): Promise<{ entry?: PageIndexEntry; error?: string }> {
  const { entry, error } = await checkPageRole(actor, id, min);

  if (error || !entry) return { error };

  if (entry.kind !== 'table') return { error: 'page is not a data table' };

  return { entry };
}

