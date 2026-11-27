/**
 * One directory sync run: read Graph, plan, stop if the plan is too big, apply.
 *
 *  - Graph is read before anything is written. A Graph failure ends the run as
 *    `failed` with no change.
 *  - One run at a time (runStore.ts `withSyncLock`); a run that finds the lock
 *    taken is `skipped` and stores nothing. If the lock is lost with its
 *    connection, a newer run takes a new generation and this run ends as
 *    `failed` (`superseded`) at its next item.
 *  - Too many disables and deletes, or an empty scope on an instance with
 *    synced users, end the run as `held`. `applyHeld` applies only a fresh plan
 *    with the digest the admin saw; any other plan, held or not, ends the run
 *    as `held` with the new plan and its digest (`holdReason` null if none).
 *  - A removal waits for the removed user's assistant work to stop (after its commit). If that fails, the run ends
 *    as `failed`: the user is removed and counted, and nobody can refuse a removal that already committed.
 *  - A kernel refusal skips its item and goes into the result. Anything else
 *    that goes wrong while applying ends the run as `failed`; items already
 *    applied stay, and the next run continues from the new state.
 */
import { authConfig } from '../auth/config.js';
import { AuthorizationError } from '../authorization/store.js';
import { SyncConflict } from '../authorization/syncCommon.js';
import { HttpError } from '../errors.js';
import type { SyncOutcome, SyncRun } from '../../shared/entraSync.js';
import { applyItem, type Applied } from './apply.js';
import { readDirectory, isDeletedInDirectory } from './directory.js';
import { connectGraph } from './graphClient.js';
import { loadKnown } from './known.js';
import { counts, holdReason, planDigest, planSync, type Item, type Refusal } from './plan.js';
import { lastOkAt, saveRun, startGeneration, withSyncLock } from './runStore.js';
import { beginSyncEmailProofs, collectSyncEmailProofs, finishSyncEmailProofs, failSyncEmailProofs, establishSyncTenants, type SyncEmailProofs } from '../auth/graphEmailProofs.js';

/** `applyHeld` is the digest of the plan the admin saw; the run applies a held plan only if a fresh plan has that digest. */
export interface RunOptions { trigger: SyncRun['trigger']; applyHeld?: string }

export type RunResult = SyncRun & { lastOkAt: string | null };

/** A refusal reason an admin can read: the kernel's code, or the fixed text of a conflict. */
function refusalReason(error: unknown): string | undefined {
  if (error instanceof AuthorizationError) return error.reason;

  if (error instanceof SyncConflict) return error.message;

  if (error instanceof HttpError && error.status < 500) return error.message;

  return undefined;
}

const item = (i: Item) => ({ kind: i.kind, target: i.target });

async function execute(options: RunOptions, startedAt: Date): Promise<SyncRun> {
  const entra = authConfig().entra!;
  const base = { trigger: options.trigger, startedAt: startedAt.toISOString(), planned: {}, refused: [], held: [], holdReason: null, appliedHeld: false, error: null };
  const finish = (r: Partial<SyncRun> & { outcome: SyncOutcome; counts: SyncRun['counts'] }): SyncRun => ({ ...base, finishedAt: new Date().toISOString(), planDigest: hash, ...r });
  let hash: string | null = null;
  const applied: Item[] = [], refused: Refusal[] = [];
  let proofBatch: SyncEmailProofs | undefined;
  let generation: number | undefined;

  try {
    // The run lock can be lost with its connection while this process lives; the generation tells an older run to stop.
    generation = await startGeneration();
    proofBatch = await beginSyncEmailProofs();
    // A failed proof observation clears evidence before the directory client's longer Retry-After budget.
    await collectSyncEmailProofs(proofBatch, entra.tenantIds[0], undefined, []);
    await finishSyncEmailProofs(proofBatch, generation);
    const graph = await connectGraph(entra, entra.tenantIds[0]);
    const directory = await readDirectory(graph, entra.clientId);
    await collectSyncEmailProofs(proofBatch, entra.tenantIds[0], graph, [...directory.users.keys()]);
    await establishSyncTenants(proofBatch, entra.tenantIds[0], [...directory.users.keys()], generation);
    const plan = await planSync(directory, await loadKnown(directory), oid => isDeletedInDirectory(graph, oid));
    hash = planDigest(plan.items);
    refused.push(...plan.refused);
    const hold = holdReason(plan);
    // A confirmation covers exactly the plan the admin saw, whether or not the fresh plan still needs a hold.
    const confirmed = options.applyHeld !== undefined && options.applyHeld === hash;

    if ((hold && !confirmed) || (options.applyHeld !== undefined && !confirmed)) {
      await finishSyncEmailProofs(proofBatch, generation);

      return finish({ outcome: 'held', counts: {}, planned: counts(plan.items), held: plan.removals.map(item), holdReason: hold ?? null, refused });
    }

    const reported = new Set(refused.map(r => r.target));

    for (const i of plan.items) {
      let done: Applied;

      try {
        done = await applyItem(i, generation, proofBatch);
      } catch (error) {
        const reason = refusalReason(error);

        if (reason === undefined) throw error;
        refused.push({ kind: i.kind, target: i.target, reason });
        continue;
      }

      if (done.changed) applied.push(i);

      // A member without an account is normally explained by a refused user item; report any other.
      for (const oid of done.unresolved) if (!reported.has(oid)) { reported.add(oid); refused.push({ kind: i.kind, target: oid, reason: 'member_not_synced' }); }

      // An object id bound to a local account after the plan: reported once, as the plan reports one it already saw.
      for (const oid of done.linked) if (!reported.has(oid)) { reported.add(oid); refused.push({ kind: 'convert', target: oid, reason: 'linked_local_account' }); }

      // The removal is committed and counted. A failed shutdown ends the run as `failed`, not as a refusal (see the header).
      await done.cleanup?.catch(error => { throw new Error(`User ${i.target} is removed, but its assistant work did not stop: ${error instanceof Error ? error.message : String(error)}`); });
    }

    await finishSyncEmailProofs(proofBatch, generation);

    return finish({ outcome: 'ok', counts: counts(applied), refused, appliedHeld: confirmed });
  } catch (error) {
    if (proofBatch && generation !== undefined) await failSyncEmailProofs(proofBatch, generation).catch(() => undefined);

    // The message is ours (Graph status and path) or a database error: no directory data.
    return finish({ outcome: 'failed', counts: counts(applied), refused, error: error instanceof Error ? error.message : String(error) });
  }
}

/** Runs the sync once. Needs Entra to be configured (callers check). */
export async function runSync(options: RunOptions): Promise<RunResult> {
  if (!authConfig().entra) throw new Error('Entra is not configured: the sync has nothing to read.');
  const startedAt = new Date();

  const done = await withSyncLock(async () => {
    const run = await execute(options, startedAt);
    await saveRun(run);

    return run;
  });

  const run: SyncRun = done ?? {
    trigger: options.trigger, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), outcome: 'skipped',
    counts: {}, planned: {}, refused: [], held: [], holdReason: null, planDigest: null, appliedHeld: false, error: null,
  };

  const total = Object.values(run.counts).reduce((a, b) => a + b, 0);
  // One line, ids and counts only.
  console.log(`[entra-sync] ${run.outcome} trigger=${run.trigger} commands=${total} refused=${run.refused.length} held=${run.held.length} ms=${Date.parse(run.finishedAt) - startedAt.getTime()}${run.error ? ` error=${JSON.stringify(run.error)}` : ''}`);

  return { ...run, lastOkAt: await lastOkAt() };
}
