import type { Awareness } from 'y-protocols/awareness';
import { PrincipalWebsocketProvider } from '../../PrincipalWebsocketProvider';
import * as Y from 'yjs';
import type { TableDoc } from '@shared/contracts';
import { track, trackEdit } from '../../../analytics';
import { TABLE_LOCAL_ORIGIN, applyTablePatches, isTableYDocSeeded, tableDocFromYDoc, undoScope } from '../../../tables/collab/ydoc';
import type { TablePatch } from '../../../tables/types';

const UNDO_CAPTURE_MS = 400;

export type SessionIdentity = Readonly<{ id?: string; name: string; username?: string; color: string; colorLight: string }>;

export type DocState = Readonly<{ doc: TableDoc | null; seeded: boolean; invalid: boolean; reason?: string }>;

export type TableSession = Readonly<{
  apply: (patches: ReadonlyArray<TablePatch>) => void;
  undo: () => void;
  redo: () => void;
  read: () => DocState;
  /** Who is in the room: the host counts them in the page header. */
  awareness: Awareness;
  onChange: (listener: () => void) => () => void;
  close: () => void;
}>;

const sessions = new Map<string, TableSession>();

const roomParams = new Map<string, Readonly<Record<string, string>>>();

/** A share-link guest joins the room with the link's token. The host sets it before the page starts, under the page's key. */
export const setRoomParams = (key: string, params: Readonly<Record<string, string>>): void => {
  roomParams.set(key, params);
};

export const clearRoomParams = (key: string): void => {
  roomParams.delete(key);
};

export const sessionFor = (key: string): TableSession | undefined => sessions.get(key);

/** One live room. Commands reach it by key, so a command that outlives its page finds nothing to write to. */
export const openSession = (key: string, pageId: string, identity: SessionIdentity): TableSession => {
  const doc = new Y.Doc();
  const url = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/collab`;
  const params = roomParams.get(key);
  const provider = new PrincipalWebsocketProvider(url, pageId, doc, params ? { params: { ...params } } : undefined);
  provider.awareness.setLocalStateField('user', identity);
  const undoManager = new Y.UndoManager(undoScope(doc), { trackedOrigins: new Set([TABLE_LOCAL_ORIGIN]), captureTimeout: UNDO_CAPTURE_MS });

  const session: TableSession = {
    // The events say that rows were added or the table was edited, never the values. A view patch records nothing.
    apply: (patches) => {
      if (patches.some((patch) => patch.kind === 'rows:create')) track('table_row_add');

      if (patches.some((patch) => patch.kind.startsWith('rows:') || patch.kind.startsWith('columns:'))) trackEdit('table', pageId);
      applyTablePatches(doc, patches);
    },
    undo: () => {
      undoManager.undo();
    },
    redo: () => {
      undoManager.redo();
    },
    read: () => {
      if (!isTableYDocSeeded(doc)) return { doc: null, seeded: false, invalid: false };

      try {
        return { doc: tableDocFromYDoc(doc), seeded: true, invalid: false };
      } catch (error) {
        return { doc: null, seeded: true, invalid: true, reason: error instanceof Error ? error.message : String(error) };
      }
    },
    awareness: provider.awareness,
    onChange: (listener) => {
      doc.on('update', listener);

      return () => doc.off('update', listener);
    },
    close: () => {
      if (sessions.get(key) === session) sessions.delete(key);
      undoManager.destroy();
      provider.destroy();
      doc.destroy();
    },
  };

  sessions.set(key, session);

  return session;
};
