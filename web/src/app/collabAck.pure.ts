export interface Clock { readonly client: number; readonly clock: number }

export interface Deletion { readonly client: number; readonly clock: number; readonly len: number }

interface InsertCheckpoint { readonly vector: readonly Clock[]; readonly at: number }

interface DeleteCheckpoint { readonly deletions: readonly Deletion[]; readonly at: number }

export interface AckState {
  readonly phase: 'pending' | 'confirmed' | 'disposed';
  readonly mine: readonly Clock[];
  readonly remote: readonly Clock[] | null;
  readonly remoteDeletes: readonly Deletion[];
  readonly inserts: readonly InsertCheckpoint[];
  readonly deletes: readonly DeleteCheckpoint[];
}

export type AckEvent =
  | { readonly type: 'local'; readonly vector: readonly Clock[]; readonly deletions: readonly Deletion[]; readonly at: number }
  | { readonly type: 'server-vector'; readonly vector: readonly Clock[] }
  | { readonly type: 'server-deletions'; readonly deletions: readonly Deletion[] }
  | { readonly type: 'dispose' };

export const emptyAck: AckState = { phase: 'confirmed', mine: [], remote: null, remoteDeletes: [], inserts: [], deletes: [] };

export function vectorCovered(local: readonly Clock[], remote: readonly Clock[] | null): boolean {
  return local.every(item => item.clock <= (remote?.find(other => other.client === item.client)?.clock ?? 0));
}

function mergeClocks(left: readonly Clock[], right: readonly Clock[]): readonly Clock[] {
  const merged = [...left];

  for (const item of right) {
    const index = merged.findIndex(other => other.client === item.client);

    if (index < 0) merged.push(item);
    else if (merged[index].clock < item.clock) merged[index] = item;
  }

  return merged;
}

function mergeDeletions(left: readonly Deletion[], right: readonly Deletion[]): readonly Deletion[] {
  const ordered = [...left, ...right].sort((a, b) => a.client - b.client || a.clock - b.clock);
  const merged: Deletion[] = [];

  for (const item of ordered) {
    const previous = merged[merged.length - 1];

    if (previous && previous.client === item.client && previous.clock + previous.len >= item.clock) {
      const end = previous.clock + previous.len > item.clock + item.len ? previous.clock + previous.len : item.clock + item.len;
      merged[merged.length - 1] = { client: item.client, clock: previous.clock, len: end - previous.clock };
    } else merged.push(item);
  }

  return merged;
}

function deletionsCovered(local: readonly Deletion[], remote: readonly Deletion[]): boolean {
  return local.every(item => remote.some(other => other.client === item.client && other.clock <= item.clock && other.clock + other.len >= item.clock + item.len));
}

export function transitionAck(state: AckState, event: AckEvent): AckState {
  if (state.phase === 'disposed') return state;

  if (event.type === 'dispose') return { ...state, phase: 'disposed' };
  let next = state;

  switch (event.type) {
    case 'local': {
      const mine = mergeClocks(state.mine, event.vector);
      const inserts = [...state.inserts];
      const deletes = [...state.deletes];

      if (event.vector.length) {
        const previous = inserts[inserts.length - 1];

        if (previous && event.at - previous.at < 250) inserts[inserts.length - 1] = { vector: mine, at: previous.at };
        else inserts.push({ vector: mine, at: event.at });
      }

      if (event.deletions.length) {
        const previous = deletes[deletes.length - 1];

        if (previous && event.at - previous.at < 250) deletes[deletes.length - 1] = { deletions: mergeDeletions(previous.deletions, event.deletions), at: previous.at };
        else deletes.push({ deletions: event.deletions, at: event.at });
      }

      next = { ...state, mine, inserts, deletes };
      break;
    }

    case 'server-vector': next = { ...state, remote: event.vector }; break;
    case 'server-deletions': next = { ...state, remoteDeletes: mergeDeletions(state.remoteDeletes, event.deletions) }; break;
  }

  const inserts = next.inserts.filter(checkpoint => !vectorCovered(checkpoint.vector, next.remote));
  const deletes = next.deletes.filter(checkpoint => !deletionsCovered(checkpoint.deletions, next.remoteDeletes));

  return { ...next, inserts, deletes, phase: inserts.length === 0 && deletes.length === 0 && vectorCovered(next.mine, next.remote) ? 'confirmed' : 'pending' };
}

export function oldestPending(state: AckState): number | null {
  const insert = state.inserts[0]?.at;
  const deletion = state.deletes[0]?.at;

  if (insert === undefined) return deletion ?? null;

  if (deletion === undefined) return insert;

  return insert < deletion ? insert : deletion;
}
