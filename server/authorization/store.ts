/**
 * The authorization kernel state, cached per replica and published only after
 * the database commits. Replicas share one kernel (ADR 0019): every authorization
 * transaction takes one cross-replica advisory lock first and reloads a stale
 * state under it, and a request refreshes a stale cache before it authenticates.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { read, load } from './stateLoad.js';
import type { Pool, PoolClient } from 'pg';
import { getPool } from '../db/pool.js';
import { personalTransactionClient } from '../db/personalTransaction.js';
import { HttpError } from '../errors.js';
import * as kernel from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { admin } from '../authz/subjects.js';
import { field } from '../authz/facts.js';
import { isAgentPath } from '../agentPath.js';
import { nextId, nextAgent } from '../authz/allocation.js';
import type * as T from '../authz/types.js';
import { commitRunWrite, outsideRunWrites, toolStatementBounds } from '../db/runWrites.js';
import { admitCredentialWrite } from '../auth/writeAdmission.js';
import { outsideWriteCredential } from '../auth/writeCredential.js';
import { outsideSqlTransaction, sqlTransactionClient } from '../db/transactionContext.js';
import { tokenAuditName } from './tokenAudit.js';

/** `group-retired` holds the bindings of deleted groups that gave up their key; it is no key namespace (see `retireBinding`). */
export type IdKind = 'user' | 'group' | 'group-retired' | 'node' | 'agent' | 'link';
export interface Id { kind: IdKind; id: string; nat: number; metadata: Record<string, unknown> }
export interface Node { id: string; parent: string | null; type: 'instance' | 'space' | 'folder' | 'page'; space: string | null; path: string; name: string; deleted: boolean }
export interface Data { state: T.State; ids: Id[]; nodes: Node[]; revision: number; sequence: number }
interface Transaction extends Data { client: PoolClient; afterCommit: (() => void)[]; dirty: boolean; active: boolean; committedPages: Set<string>; changedSpaces: Set<string> }
/** Two-int advisory namespace that serializes authorization transactions across replicas. */
export const AUTHORIZATION_QUEUE_NAMESPACE = 590161;
const context = new AsyncLocalStorage<Transaction>();
function activeContext(): Transaction | undefined {
  const tx = context.getStore();
  return tx?.active ? tx : undefined;
}
let loaded: { pool: Pool; data: Promise<Data> } | undefined;
let tail: Promise<unknown> = Promise.resolve();
const subscribers = new Set<(state:T.State)=>void>();
export function subscribe(listener:(state:T.State)=>void):()=>void { subscribers.add(listener);return ()=>{subscribers.delete(listener);}; }
export const UNKNOWN = Number.MAX_SAFE_INTEGER;

export class AuthorizationError extends HttpError {
  constructor(status: number, readonly reason: string) { super(status, reason.replaceAll('_', ' ')); }
}
const reasons: Record<T.Reason['$'], [number, string]> = {
  Forbidden: [403, 'forbidden'], NotFoundReason: [404, 'not_found'], Invalid: [400, 'invalid'],
  LastAdmin: [409, 'last_admin'], Cycle: [409, 'cycle'], SystemGroup: [409, 'system_group'], SyncOnly: [409, 'sync_only'],
  BatchRefused: [409, 'batch_refused'],
};
export function invalid(): never { throw new AuthorizationError(400, 'invalid'); }
export function missing(): never { throw new AuthorizationError(404, 'not_found'); }

/** Keeps the newer of two loaded states: a slow refresh never replaces a later commit. */
function publish(pool: Pool, data: Data): void {
  const previous = loaded?.pool === pool ? loaded.data : undefined;
  loaded = { pool, data: previous ? previous.then(p => p.revision > data.revision ? p : data, () => data) : Promise.resolve(data) };
}
/** The refresh whose revision query may already have run, and the one queued after it (its query has not started). */
let running: Promise<void> | undefined;
let queued: Promise<void> | undefined;
function startRefresh(): Promise<void> {
  const run: Promise<void> = (async () => {
    const pool = getPool();
    const data = await current();
    const committed = Number((await pool.query<{ revision: string }>('SELECT revision FROM authorization_revision')).rows[0]?.revision ?? 0);
    if (committed > data.revision) publish(pool, await load(pool, data));
  })().finally(() => { if (running === run) running = undefined; });
  running = run;
  return run;
}
/**
 * Brings this replica's cached kernel state up to the committed revision. Identity
 * resolution and every anonymous check call it once per request, so a grant, token,
 * user or move that another replica committed before the request started is visible
 * to every check of it. A caller shares only a refresh whose revision query starts
 * after the caller arrived: while one runs, callers share one refresh queued after it.
 */
export function refresh(): Promise<void> {
  if (activeContext()) return Promise.resolve();
  if (queued) return queued;
  if (!running) return startRefresh();
  const next: Promise<void> = running.catch(() => undefined).then(() => {
    queued = undefined;
    return startRefresh();
  });
  queued = next;
  return next;
}
export async function current(): Promise<Data> {
  const active = activeContext();
  if (active) return active;
  const pool = getPool();
  if (!loaded || loaded.pool !== pool) loaded = { pool, data: load(pool) };
  return loaded.data;
}
export async function currentForAdmission(client: PoolClient): Promise<Data> {
  const tx = activeContext();
  if (tx?.client === client) return tx;
  const pool = getPool();
  const cached = loaded?.pool === pool ? await loaded.data : undefined;
  const revision = Number((await client.query<{ revision: string }>('SELECT revision FROM authorization_revision')).rows[0]?.revision ?? 0);
  if (cached?.revision === revision) return cached;
  return read(client, cached && cached.revision < revision ? cached : undefined);
}
export function transactionClient(): PoolClient | undefined { return activeContext()?.client; }
/** The client of the open authorization transaction, for a helper that takes a `Db` (ADR 0025 R6). */
export function transactionDb(): PoolClient { const tx = activeContext(); if (!tx) throw new Error('transaction required'); return tx.client; }
/** A page whose content this transaction commits: the outermost transaction indexes it once the queue and the client are released (R6). */
export function noteContentCommit(pageId: string): void { const tx = activeContext(); if (!tx) throw new Error('transaction required'); tx.committedPages.add(pageId); }
/** A space whose pages, paths or files this transaction changes: its index generation moves on before COMMIT (ADR 0025 R3). */
export function noteSpaceChange(space: string): void { const tx = activeContext(); if (!tx) throw new Error('transaction required'); tx.changedSpaces.add(space); }
/**
 * Runs `fn` in the authorization queue and one transaction. The outermost call
 * owns the post-commit work: after COMMIT it runs `afterCommit`, and after the
 * queue and the client are released it indexes the pages whose content the
 * transaction committed (ADR 0025 R6); the caller's await includes that index,
 * so page metadata read after it carries the index outcome (content/savedPage.ts).
 */
export async function transaction<A>(fn: () => Promise<A>): Promise<A> {
  if (activeContext()) return fn();
  if (personalTransactionClient() || sqlTransactionClient()) throw new Error('Enter the authorization queue before taking a SQL transaction or personal-data lock');
  const run = tail.then(async () => {
    let data = await current();
    const pool = getPool();
    const client = await pool.connect();
    let tx: Transaction | undefined;
    try {
      await client.query('BEGIN');
      const bounds = toolStatementBounds();
      if (bounds) await client.query(bounds);
      await client.query('SELECT pg_advisory_xact_lock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]);
      const committed = Number((await client.query<{ revision: string }>('SELECT revision FROM authorization_revision')).rows[0]?.revision ?? 0);
      if (committed !== data.revision) data = await read(client, committed > data.revision ? data : undefined);
      tx = { ...data, ids: [...data.ids], nodes: data.nodes.map(n => ({ ...n })), client, afterCommit: [], dirty: false, active: true, committedPages: new Set(), changedSpaces: new Set() };
      const answer = await context.run(tx, async () => {
        await admitCredentialWrite(client);
        return fn();
      });
      tx.active = false;
      if (tx.dirty) tx.revision = Number((await client.query<{ revision: string }>('UPDATE authorization_revision SET revision = revision + 1 RETURNING revision')).rows[0].revision);
      // R3, R5: the generations of the changed spaces, last before COMMIT. A new space starts at 1.
      if (tx.changedSpaces.size) await client.query(`INSERT INTO space_index_gen (space_slug, gen) SELECT s, 1 FROM unnest($1::text[]) AS s ORDER BY s
        ON CONFLICT (space_slug) DO UPDATE SET gen = space_index_gen.gen + 1`, [[...tx.changedSpaces].sort()]);
      const commit = await commitRunWrite(() => client.query('COMMIT'));
      if (commit.command !== 'COMMIT') throw new Error('authorization transaction did not commit');
      const committedAt = Date.now();
      publish(pool, { state: tx.state, ids: tx.ids, nodes: tx.nodes, revision: tx.revision, sequence: tx.sequence });
      for (const listener of subscribers) listener(tx.state);
      for (const action of tx.afterCommit) action();
      return { answer, pages: [...tx.committedPages], spacesChanged: tx.changedSpaces.size > 0, committedAt };
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { if (tx) tx.active = false; client.release(); }
  });
  tail = run.catch(() => {});
  const { answer, pages, spacesChanged, committedAt } = await run;
  if (!pages.length && !spacesChanged) return answer;
  // Loaded here, not at the top: the index writer imports modules that subscribe to this store when they load.
  const [{ indexCommittedPages }, { wakeSweeper }] = await Promise.all([import('../indexV2/indexPage.js'), import('../indexV2/sweeper.js')]);
  // Outside the transaction's context here; inside a tool call the index COMMIT is one of its writes (indexPage.ts).
  if (pages.length) await indexCommittedPages(pages, committedAt);
  // Links that resolved against a changed space are stale now: the sweeper resolves them again (R3, R4).
  if (spacesChanged) wakeSweeper();
  return answer;
}
/**
 * Runs `fn` without the current transaction's client. A timer or other deferred
 * work armed inside a transaction must not keep that client after the
 * transaction commits or rolls back and releases it (review N6). Nor is it a
 * write of the assistant tool call that armed it (db/runWrites.ts).
 */
export function withoutTransactionClient<A>(fn: () => A): A {
  return context.exit(() => outsideRunWrites(() => outsideSqlTransaction(() => outsideWriteCredential(fn))));
}
export function afterCommit(action: () => void): void { const tx = activeContext(); if (!tx) throw new Error('transaction required'); tx.afterCommit.push(action); }
export async function id(kind: IdKind, external: string): Promise<number> { return (await current()).ids.find(i => i.kind === kind && i.id === external)?.nat ?? UNKNOWN; }
export async function external(kind: IdKind, nat: number): Promise<string> { return (await current()).ids.find(i => i.kind === kind && i.nat === nat)?.id ?? `missing-${kind}-${nat}`; }
export async function bind(kind: IdKind, external: string, nat: number, metadata: Record<string, unknown> = {}): Promise<void> {
  const tx = activeContext(); if (!tx) throw new Error('transaction required');
  await tx.client.query('INSERT INTO authorization_ids(kind,id,nat,metadata) VALUES ($1,$2,$3,$4)', [kind, external, nat, JSON.stringify(metadata)]);
  tx.dirty = true;
  tx.ids.push({ kind, id: external, nat, metadata });
}
/** Merges `metadata` into the metadata of a bound id, such as a synced group's SCIM displayName. */
export async function setMetadata(kind: IdKind, external: string, metadata: Record<string, unknown>): Promise<void> {
  const tx = activeContext(); if (!tx) throw new Error('transaction required');
  await tx.client.query('UPDATE authorization_ids SET metadata = metadata || $3::jsonb WHERE kind = $1 AND id = $2', [kind, external, JSON.stringify(metadata)]);
  tx.dirty = true;
  // tx.ids shares its entries with the committed data: replace the entry, never mutate it,
  // so a rollback leaves the committed metadata unchanged.
  const at = tx.ids.findIndex(i => i.kind === kind && i.id === external);
  if (at >= 0) tx.ids[at] = { ...tx.ids[at], metadata: { ...tx.ids[at].metadata, ...metadata } };
}
/**
 * Frees the key of a deleted group for a new kernel id. The binding moves to kind `group-retired`, keyed by its
 * kernel id, with the old key in its metadata: no accepted key lives in that kind, so nothing can collide with it.
 */
export async function retireBinding(key: string): Promise<void> {
  const tx = activeContext(); if (!tx) throw new Error('transaction required');
  const metadata = JSON.stringify({ key });
  await tx.client.query("UPDATE authorization_ids SET kind='group-retired', id=nat::text, metadata=metadata || $2::jsonb WHERE kind='group' AND id=$1", [key, metadata]);
  tx.dirty = true;
  const at = tx.ids.findIndex(i => i.kind === 'group' && i.id === key);
  if (at >= 0) tx.ids[at] = { kind: 'group-retired', id: String(tx.ids[at].nat), nat: tx.ids[at].nat, metadata: { ...tx.ids[at].metadata, key } };
}
export async function allocate(kind: 'user' | 'group', external: string): Promise<number> {
  const existing = await id(kind, external); if (existing !== UNKNOWN) return existing;
  const nat = Math.max(0, ...(await current()).ids.filter(i => i.kind === kind || (kind === 'group' && i.kind === 'group-retired')).map(i => i.nat)) + 1;
  await bind(kind, external, nat); return nat;
}
/**
 * `.agent/**` nodes belong to the administrators of their space: any command on one (delete, move, rename, grant,
 * restrict, publish, share link) from anyone else answers "not found", so an id does not reveal that it exists.
 * Creating under `.agent` is refused earlier, with a 403, by agentWrite.ts.
 */
function assertAgentNodeReachable(tx: Transaction, actor: T.Actor, command: T.Command): void {
  if ('resource' in command) assertAgentNodeIdReachable(tx, actor, command.resource);
  else if (command.$ === 'DeleteResource' || command.$ === 'MoveResource') assertAgentNodeIdReachable(tx, actor, command.id);
  else if (command.$ === 'RevokeLink') {
    // A link names its page, not the other way round: the node is the link's target.
    const target = field(snapshot(tx.state), { $: 'LinkTarget' }, command.id);
    if (target.$ === 'Some') assertAgentNodeIdReachable(tx, actor, target.value);
  }
}
function assertAgentNodeIdReachable(tx: Transaction, actor: T.Actor, nat: number): void {
  const id = tx.ids.find(i => i.kind === 'node' && i.nat === nat)?.id;
  const node = tx.nodes.find(n => n.id === id);
  if (!node || node.type === 'space' || !node.space || !isAgentPath(node.path)) return;
  if (actor.$ === 'Person') {
    const space = tx.ids.find(i => i.kind === 'node' && i.id === node.space)?.nat;
    const request: T.Request = { $: 'Request', subject: { $: 'User', id: actor.id }, now: Date.now(), link: { $: 'None' } };
    if (admin(snapshot(tx.state), actor.id) || (space !== undefined && kernel.check(tx.state, request, { $: 'Manage' }, space))) return;
  }
  missing();
}
export async function apply(actor: T.Actor, command: T.Command): Promise<void> {
  const tx = activeContext(); if (!tx) throw new Error('transaction required');
  assertAgentNodeReachable(tx, actor, command);
  const now = Date.now();
  const result = kernel.apply(tx.state, actor, command, now);
  if (result.$ === 'Rejected') throw new AuthorizationError(...reasons[result.reason.$]);
  if (actor.$ === 'Token' && (command.$ === 'Grant' || command.$ === 'Revoke')) {
    const binding = tx.ids.find(i => i.kind === 'agent' && i.nat === actor.id);
    const owner = field(snapshot(tx.state), { $: 'AgentOwner' }, actor.id);
    if (!binding || owner.$ !== 'Some') throw new Error('Accepted token command has no credential binding');
    await setMetadata('agent', binding.id, {
      auditTokenName: await tokenAuditName(tx.client, binding.id),
      auditOwner: await external('user', owner.value),
    });
  }
  const logged = await tx.client.query<{ sequence: string }>('INSERT INTO authorization_log(record) VALUES ($1) RETURNING sequence', [JSON.stringify({ $: 'Event', actor, command, now })]);
  tx.sequence = Number(logged.rows[0].sequence);
  tx.dirty = true;
  tx.state = result.state;
  // Resource changes affect their spaces; group and user changes can affect any space.
  // PostgreSQL delivers these bare invalidations only when this transaction commits.
  const targets = 'resource' in command ? [command.resource] : 'parent' in command ? [command.parent]
    : command.$ === 'MoveResource' ? [command.id, command.destination] : command.$ === 'DeleteResource' ? [command.id] : null;
  const changed = targets?.map(nat => tx.nodes.find(n => n.id === tx.ids.find(i => i.kind === 'node' && i.nat === nat)?.id)?.space);
  const spaces = changed?.every((space): space is string => !!space) ? [...new Set(changed)] : null;
  await tx.client.query("SELECT pg_notify('sotai_tree_changed', json_build_object('schema', current_schema(), 'space', slug)::text) FROM spaces WHERE $1::text[] IS NULL OR slug=ANY($1::text[])", [spaces]);
  if (command.$ === 'Publish' || command.$ === 'Unpublish') {
    const space = tx.ids.find(i => i.kind === 'node' && i.nat === command.resource)?.id;
    if (space && tx.nodes.some(n => n.id === space && n.type === 'space')) await tx.client.query('UPDATE spaces SET visibility=$2 WHERE slug=$1',[space, command.$ === 'Publish' ? 'public' : 'private']);
  }
}
export async function fresh(kind: 'node' | 'link' | 'agent'): Promise<number> { const facts = snapshot((await current()).state); return kind === 'agent' ? nextAgent(facts) : nextId(facts); }
export async function saveNode(node: Node): Promise<void> {
  const tx = activeContext(); if (!tx) throw new Error('transaction required');
  await tx.client.query(`INSERT INTO authorization_nodes(id,parent,type,space,path,name,deleted) VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(id) DO UPDATE SET parent=excluded.parent,space=excluded.space,path=excluded.path,name=excluded.name,deleted=excluded.deleted`,
    [node.id, node.parent, node.type, node.space, node.path, node.name, node.deleted]);
  tx.dirty = true;
  const index = tx.nodes.findIndex(n => n.id === node.id); if (index < 0) tx.nodes.push(node); else tx.nodes[index] = node;
}
export async function node(external: string): Promise<Node | undefined> { return (await current()).nodes.find(n => n.id === external); }
