interface RetiringWork {
  pageId: string;
  discard: () => void;
}

const work = new Set<RetiringWork>();

let boardConflict = false;

const conflictListeners = new Set<() => void>();

export function reportRetiredBoardConflict(): void {
  if (boardConflict) return;
  boardConflict = true;

  for (const listener of [...conflictListeners]) listener();
}

export function hasRetiredBoardConflict(): boolean { return boardConflict; }

export function subscribeRetiredBoardConflict(listener: () => void): () => void {
  conflictListeners.add(listener);

  return () => { conflictListeners.delete(listener); };
}

export function dismissRetiredBoardConflict(): void {
  if (!boardConflict) return;
  boardConflict = false;

  for (const listener of [...conflictListeners]) listener();
}

export function registerRetiringWork(pageId: string, discard: () => void): () => void {
  const entry = { pageId, discard };
  work.add(entry);

  return () => { work.delete(entry); };
}

export function volatileRetiringWorkPages(): Set<string> {
  return new Set([...work].map(entry => entry.pageId));
}

export function discardRetiringWork(keys: ReadonlySet<string>): boolean {
  const eligible = volatileRetiringWorkPages();
  let discarded = false;

  for (const entry of work) {
    if (!keys.has(entry.pageId) || !eligible.has(entry.pageId)) continue;
    entry.discard();
    discarded = true;
  }

  return discarded;
}
