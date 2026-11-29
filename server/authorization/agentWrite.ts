import { forbidden } from '../errors.js';
import { check } from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { admin } from '../authz/subjects.js';
import type * as T from '../authz/types.js';
import { isAgentPath } from '../agentPath.js';
import { normalizeDirParam } from '../storage.js';
import * as store from './store.js';

/**
 * Text under `.agent/**` rides into the assistant's system prompt of every member, so only an administrator of the
 * space may put a page there: create, upload, copy, duplicate, move or make a folder. The one gate for every
 * structural write that names a destination directory (authorization/resources.ts calls it); `dir` is the directory
 * the page lands in, relative to the space root. An agent (token) actor never writes there.
 */
export async function assertAgentWriteAllowed(actor: T.Actor, space: string, dir: string): Promise<void> {
  if (isAgentPath(normalizeDirParam(dir)) && !(await administers(actor, space))) throw forbidden('.agent is admin-only');
}

/**
 * A page can own a directory: `.agent.md` at the space root is the parent of the `.agent` folder. Deleting, moving or
 * renaming such a page takes its subtree along, so `nodes` (the page and its descendants) may hold none under `.agent`
 * unless the actor administers the space.
 */
export async function assertNoAgentInSubtree(actor: T.Actor, nodes: ReadonlyArray<store.Node>): Promise<void> {
  (await agentSubtreeGate(actor, nodes))();
}

/**
 * The same judgement in two steps, for a command whose ordinary permission check must answer first: a person without
 * that permission gets the ordinary refusal whether or not `.agent` exists, so the refusal does not tell them. Call this
 * before the command changes anything (a deleted space no longer shows who manages it), run the command, then call the
 * returned function: it refuses only an actor the command let through, with the plain `forbidden` of any other refusal
 * (only a refusal to put something INTO `.agent` names it).
 */
export async function agentSubtreeGate(actor: T.Actor, nodes: ReadonlyArray<store.Node>): Promise<() => void> {
  let allowed = true;

  for (const node of nodes) if (node.type !== 'space' && node.space && isAgentPath(node.path) && !(await administers(actor, node.space))) allowed = false;

  return () => { if (!allowed) throw new store.AuthorizationError(403, 'forbidden'); };
}

async function administers(actor: T.Actor, space: string): Promise<boolean> {
  if (actor.$ !== 'Person') return false;
  const { state } = await store.current();
  const request: T.Request = { $: 'Request', subject: { $: 'User', id: actor.id }, now: Date.now(), link: { $: 'None' } };

  return admin(snapshot(state), actor.id) || check(state, request, { $: 'Manage' }, await store.id('node', space));
}
