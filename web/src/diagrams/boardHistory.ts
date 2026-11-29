import { newElementWith } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import * as Y from 'yjs';
import { BOARD_LOCAL_ORIGIN } from './boardYdoc';

type Snapshot = ExcalidrawElement | null;

interface Entry {
  id: string;
  before: Snapshot;
  after: Snapshot;
  remoteRevision: number;
  valid: boolean;
}

type BackgroundSnapshot = { present: false } | { present: true; value: string };

interface BackgroundEntry {
  before: BackgroundSnapshot;
  after: BackgroundSnapshot;
  remoteRevision: number;
  valid: boolean;
}

interface Step {
  elements: Entry[];
  background: BackgroundEntry | null;
}

export interface BoardHistoryResult {
  applied: readonly string[];
  skipped: readonly string[];
}

function snapshot(value: unknown, id: string): Snapshot | undefined {
  if (value === undefined) return null;

  if (value === null || typeof value !== 'object' || Array.isArray(value) || Reflect.get(value, 'id') !== id) return undefined;
  const version = Reflect.get(value, 'version');

  if (version != null && (typeof version !== 'number' || !Number.isFinite(version))) return undefined;
  const element = structuredClone(value) as ExcalidrawElement;

  if (version == null) Reflect.set(element, 'version', 1);

  return element;
}

function backgroundSnapshot(present: boolean, value: unknown): BackgroundSnapshot | undefined {
  if (!present) return { present: false };

  return typeof value === 'string' ? { present: true, value } : undefined;
}

function related(element: Snapshot): string[] {
  if (!element) return [];
  const ids = (element.boundElements ?? []).map((bound) => bound.id);

  if (element.frameId) ids.push(element.frameId);

  if ('containerId' in element && element.containerId) ids.push(element.containerId);

  if ('startBinding' in element && element.startBinding) ids.push(element.startBinding.elementId);

  if ('endBinding' in element && element.endBinding) ids.push(element.endBinding.elementId);

  return ids;
}

/** Local history for board elements and background. Each gesture is one step. */
export function createBoardHistory(doc: Y.Doc, elements: Y.Map<unknown>, board?: Y.Map<unknown>) {
  if (elements.doc !== doc || (board && board.doc !== doc)) throw new Error('Board history requires the scene document');
  const remoteRevisions = new Map<string, number>();
  const undoStack: Step[] = [];
  const redoStack: Step[] = [];
  const replayOrigin = Symbol('board-history-replay');
  let pending: Map<string, Entry> | null = null;
  let pendingBackground: BackgroundEntry | null = null;
  let backgroundRevision = 0;
  let closed = false;
  const revision = (id: string) => remoteRevisions.get(id) ?? 0;

  const finishGesture = () => {
    if (closed || !pending) return;

    if (pending.size || pendingBackground) undoStack.push({ elements: [...pending.values()], background: pendingBackground });
    pending = null;
    pendingBackground = null;
  };

  const observe = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction) => {
    if (closed || transaction.origin === replayOrigin) return;

    if (transaction.origin !== BOARD_LOCAL_ORIGIN) {
      for (const id of event.keysChanged) remoteRevisions.set(id, revision(id) + 1);

      return;
    }

    redoStack.length = 0;
    const implicit = pending === null;

    if (!pending) pending = new Map();

    for (const id of event.keysChanged) {
      const before = snapshot(event.changes.keys.get(id)?.oldValue, id);
      const after = snapshot(elements.get(id), id);
      const previous = pending.get(id);
      const remoteRevision = revision(id);

      if (previous && previous.remoteRevision === remoteRevision) {
        previous.after = after ?? null;
        previous.valid = previous.valid && after !== undefined;
      } else {
        pending.set(id, { id, before: before ?? null, after: after ?? null, remoteRevision, valid: before !== undefined && after !== undefined });
      }
    }

    if (implicit) finishGesture();
  };

  elements.observe(observe);

  const observeBoard = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction) => {
    if (closed || !board || transaction.origin === replayOrigin || !event.keysChanged.has('viewBackgroundColor')) return;

    if (transaction.origin !== BOARD_LOCAL_ORIGIN) {
      backgroundRevision += 1;

      return;
    }

    redoStack.length = 0;
    const implicit = pending === null;

    if (!pending) pending = new Map();
    const change = event.changes.keys.get('viewBackgroundColor');
    const before = change ? backgroundSnapshot(change.action !== 'add', change.oldValue) : undefined;
    const after = backgroundSnapshot(board.has('viewBackgroundColor'), board.get('viewBackgroundColor'));

    if (pendingBackground && pendingBackground.remoteRevision === backgroundRevision) {
      pendingBackground.after = after ?? { present: false };
      pendingBackground.valid = pendingBackground.valid && after !== undefined;
    } else {
      pendingBackground = {
        before: before ?? { present: false },
        after: after ?? { present: false },
        remoteRevision: backgroundRevision,
        valid: before !== undefined && after !== undefined,
      };
    }

    if (implicit) finishGesture();
  };

  board?.observe(observeBoard);

  const replay = (from: Step[], to: Step[], direction: 'undo' | 'redo'): BoardHistoryResult => {
    if (closed) return { applied: [], skipped: [] };
    finishGesture();
    const step = from.pop();

    if (!step) return { applied: [], skipped: [] };
    const blocked = new Set<string>();
    const current = new Map<string, Snapshot>();
    const links = new Map<string, Set<string>>();

    for (const entry of step.elements) {
      const value = snapshot(elements.get(entry.id), entry.id);

      if (!entry.valid || value === undefined || entry.remoteRevision !== revision(entry.id)) blocked.add(entry.id);
      current.set(entry.id, value ?? null);
      links.set(entry.id, new Set());
    }

    for (const entry of step.elements) {
      const ids = [...related(entry.before), ...related(entry.after), ...related(current.get(entry.id) ?? null)];

      for (const id of ids) {
        if (!links.has(id)) continue;
        links.get(entry.id)?.add(id);
        links.get(id)?.add(entry.id);
      }
    }

    const queue = [...blocked];

    for (let i = 0; i < queue.length; i++) {
      for (const id of links.get(queue[i]) ?? []) {
        if (!blocked.has(id)) {
          blocked.add(id);
          queue.push(id);
        }
      }
    }

    const applied: string[] = [];
    const inverse: Entry[] = [];
    const background = step.background;
    const backgroundCurrent = board && background ? backgroundSnapshot(board.has('viewBackgroundColor'), board.get('viewBackgroundColor')) : undefined;
    const backgroundBlocked = !!background && (!background.valid || !board || !backgroundCurrent || background.remoteRevision !== backgroundRevision);
    let inverseBackground: BackgroundEntry | null = null;
    doc.transact(() => {
      for (const entry of step.elements) {
        if (blocked.has(entry.id)) continue;
        const now = current.get(entry.id) ?? null;
        const target = direction === 'undo' ? entry.before : entry.after;
        const base = target ?? now;

        if (!base) continue;
        const version = Math.max(now?.version ?? 0, target?.version ?? 0) + 1;
        const next = newElementWith(base, { version, ...(target ? {} : { isDeleted: true }) }, true);
        elements.set(entry.id, next);
        applied.push(entry.id);
        inverse.push({ ...entry, remoteRevision: revision(entry.id) });
      }

      if (board && background && !backgroundBlocked) {
        const target = direction === 'undo' ? background.before : background.after;

        if (target.present) board.set('viewBackgroundColor', target.value);
        else board.delete('viewBackgroundColor');
        applied.push('board:viewBackgroundColor');
        inverseBackground = { ...background, remoteRevision: backgroundRevision };
      }
    }, replayOrigin);

    if (inverse.length || inverseBackground) to.push({ elements: inverse, background: inverseBackground });
    const skipped = step.elements.filter((entry) => blocked.has(entry.id)).map((entry) => entry.id);

    if (backgroundBlocked) skipped.push('board:viewBackgroundColor');

    return { applied, skipped };
  };

  return {
    beginGesture() {
      if (!closed && !pending) pending = new Map();
    },
    finishGesture,
    canUndo() {
      return !closed && (undoStack.length > 0 || Boolean(pending?.size) || !!pendingBackground);
    },
    canRedo() {
      return !closed && redoStack.length > 0;
    },
    undo() {
      return replay(undoStack, redoStack, 'undo');
    },
    redo() {
      return replay(redoStack, undoStack, 'redo');
    },
    dispose() {
      if (closed) return;
      closed = true;
      elements.unobserve(observe);
      board?.unobserve(observeBoard);
      pending = null;
      pendingBackground = null;
      undoStack.length = 0;
      redoStack.length = 0;
      remoteRevisions.clear();
    },
  };
}
