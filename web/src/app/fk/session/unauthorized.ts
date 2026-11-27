export const UNAUTHORIZED_EVENT = 'sotai:unauthorized';

export interface SessionStamp {
  instance: string;
  generation: number;
}

interface ActiveSession {
  stamp: SessionStamp;
  userId: string | undefined;
  withdraw: () => void;
  controller: AbortController;
  retired: boolean;
}

let active: ActiveSession | null = null;
let sessionRevision = 0;
const listeners = new Set<() => void>();
export function subscribeSession(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
function changed(): void { sessionRevision++; for (const listener of listeners) listener(); }
export function currentSessionPrincipal(): string | undefined { return active?.userId; }

const same = (left: SessionStamp, right: SessionStamp): boolean =>
  left.instance === right.instance && left.generation === right.generation;

export function installSession(stamp: SessionStamp, withdraw: () => void, userId?: string): () => void {
  const entry: ActiveSession = { stamp, userId, withdraw, controller: new AbortController(), retired: false };
  active = entry;
  changed();
  return () => { if (active === entry) { active = null; changed(); } };
}

export function captureSession(): SessionStamp | null {
  return active && !active.retired ? active.stamp : null;
}

export function sessionSignal(stamp: SessionStamp): AbortSignal {
  return active && same(active.stamp, stamp) ? active.controller.signal : AbortSignal.abort();
}

export function captureSessionRevision(): number { return sessionRevision; }

export function isCurrentSessionRevision(revision: number): boolean { return sessionRevision === revision; }

export function isCurrentSession(stamp: SessionStamp | null): boolean {
  if (!stamp) return !active || active.retired;
  return !!active && !active.retired && same(active.stamp, stamp);
}

export function retireSession(stamp: SessionStamp): boolean {
  if (!active || active.retired || !same(active.stamp, stamp)) return false;
  active.retired = true;
  changed();
  active.withdraw();
  active.controller.abort();
  return true;
}

export function signalUnauthorized(stamp: SessionStamp | null): void {
  if (!stamp || !retireSession(stamp)) return;
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: stamp }));
}
