import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@shared/contracts';
import type { EntraSyncResult, EntraSyncStatus, SyncCounts, SyncItem, SyncRun } from '@shared/entraSync';
import { ApiError } from '../../api';
import { request } from '../../api-request';
import { Button } from '../../ui/Button';

const KEY = ['entra-sync'] as const;

const ENDPOINT = '/api/admin/entra-sync';

const OUTCOME: Record<SyncRun['outcome'], string> = {
  ok: 'Finished',
  held: 'Held: waiting for you to confirm',
  failed: 'Failed',
  skipped: 'Skipped: another sync is running',
};

const KIND: Record<keyof SyncCounts, string> = {
  provision: 'added', convert: 'converted', enable: 'enabled', disable: 'disabled', update: 'updated', delete: 'removed',
  createGroup: 'groups created', renameGroup: 'groups renamed', setMembers: 'group member lists set', deleteGroup: 'groups removed',
};

const HOLD_TEXT = {
  empty_scope: 'Nobody is assigned to the app in Entra. The sync holds these changes:',
  cap: 'This is more removals than the sync makes on its own. It holds these changes:',
  changed: 'The new plan makes these removals:',
};

const when = (iso: string) => new Date(iso).toLocaleString();

function summary(counts: SyncCounts): string {
  const parts = (Object.keys(KIND) as (keyof SyncCounts)[]).flatMap(k => counts[k] ? [`${counts[k]} ${KIND[k]}`] : []);

  return parts.length ? parts.join(', ') : 'no changes';
}

/** A held or refused item names a person by Sotai user id when it has one; the list of people supplies the name. */
function who(item: SyncItem, users: User[]): string {
  return users.find(u => u.id === item.target)?.name ?? item.target;
}

/**
 * The Entra directory sync (ADR 0028): the last run, the last good run, the
 * items the kernel refused or the safety stop holds, and Sync now. Renders
 * nothing when Entra sign-in is not configured (the endpoint answers 404).
 */
export function EntraSyncBlock({ users }: { users: User[] }) {
  const client = useQueryClient();

  const status = useQuery({
    queryKey: KEY,
    queryFn: () => request<EntraSyncStatus>(ENDPOINT),
    retry: false,
  });

  const run = useMutation({
    // "Apply held changes" sends the digest of the plan on this screen: the server applies only a plan with that digest.
    mutationFn: (applyHeld?: string) => request<EntraSyncResult>(ENDPOINT, { method: 'POST', body: JSON.stringify(applyHeld ? { applyHeld } : {}) }),
    onSuccess: async () => { await client.invalidateQueries(); },
  });

  if (status.error instanceof ApiError && status.error.status === 404) return null;

  if (status.isPending) return null;

  if (status.isError) return <p role="alert">Could not load the Entra sync.</p>;
  const { last, lastOkAt } = status.data;

  return (
    <section aria-labelledby="entra-sync-title" className="mb-4 flex flex-col gap-2 rounded-lg border border-border p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h2 id="entra-sync-title" className="flex-1 text-body font-semibold">Entra sync</h2>
        {last?.outcome === 'held' && last.planDigest && <Button variant="danger" isDisabled={run.isPending} onPress={() => run.mutate(last.planDigest!)}>Apply held changes</Button>}
        <Button variant="primary" isDisabled={run.isPending} onPress={() => run.mutate(undefined)}>Sync now</Button>
      </header>
      {run.isError && <p role="alert">{run.error.message}</p>}
      {run.data?.outcome === 'skipped' && <p role="status">Another sync is running. Try again in a minute.</p>}
      {last ? (
        <p>
          Last run: {OUTCOME[last.outcome]}, {when(last.finishedAt)}.{' '}
          {last.outcome === 'held' ? `It would make ${summary(last.planned)}.` : `${summary(last.counts)}.`}
          {last.error && <> {last.error}</>}
        </p>
      ) : <p>No sync has run yet.</p>}
      <p>{lastOkAt ? `Last good run: ${when(lastOkAt)}.` : 'No run has finished without a problem yet.'}</p>
      {last?.outcome === 'held' && last.holdReason === null && <p>The directory changed after you looked. Nothing was applied. Review this plan, then apply it.</p>}
      {last && last.held.length > 0 && (
        <div>
          <p>{HOLD_TEXT[last.holdReason ?? 'changed']}</p>
          <ul className="list-disc pl-5">{last.held.map(i => <li key={`${i.kind}:${i.target}`}>{i.kind === 'delete' ? 'Remove' : 'Disable'} {who(i, users)}</li>)}</ul>
        </div>
      )}
      {last && last.refused.length > 0 && (
        <div>
          <p>Sotai refused these changes:</p>
          <ul className="list-disc pl-5">{last.refused.map(i => <li key={`${i.kind}:${i.target}`}>{KIND[i.kind]} {who(i, users)}: {i.reason.replaceAll('_', ' ')}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
