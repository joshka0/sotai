import { pauseOfflineSession, retainOfflineSessionWork } from '../../app/collabOffline';
import { registerRetiringWork, reportRetiredBoardConflict } from '../../app/offline/retirementWork';
import type { BoardCollabSession } from '../boardRoom';
import type { BoardEdit, BoardEditor, PreparedBoardWrite } from './editor';
import type { StagedImages } from './imageInput';
import type { CompletedGesture } from './interaction';
import { CanvasAction, type Model } from './model';
import type { CanvasResult } from './port';
import { abortable } from './abortable';

type AcceptedWrite =
  | { kind: 'gesture'; action: BoardEdit; model: Model; zoom: number; write: PreparedBoardWrite | null }
  | { kind: 'image'; images: StagedImages; model: Model; write: PreparedBoardWrite | null }
  | { kind: 'text'; action: Extract<BoardEdit, { _tag: 'CreateText' }>; model: Model; ready: boolean; write: PreparedBoardWrite | null };

export function createAcceptedBoardWrites(doc: Document) {
  let sequence = 0;
  const pending = new Map<number, AcceptedWrite>();
  const completed = new Map<number, CanvasResult>();
  const images = new Map<number, number>();
  const texts = new Map<number, number>();
  const unreportedConflicts = new Set<number>();

  const prepare = (editor: BoardEditor, staged: AcceptedWrite) =>
    staged.kind === 'gesture'
      ? editor.prepare(staged.action, staged.zoom, staged.model)
      : staged.kind === 'text'
        ? editor.prepare(staged.action, 1, staged.model)
        : editor.prepareImages(staged.images, staged.model);

  const takeCompleted = (id: number, editor: BoardEditor | null): CanvasResult | null => {
    const result = completed.get(id) ?? null;
    completed.delete(id);

    return result?.type === 'history' && editor
      ? { ...editor.historyState(), skipped: result.skipped, ...(result.selected ? { selected: result.selected } : {}) }
      : result;
  };

  const perform = (editor: BoardEditor | null, accepted?: number): CanvasResult | null => {
    if (accepted === undefined) return null;
    const previous = takeCompleted(accepted, editor);

    if (previous) return previous;

    if (!pending.has(accepted) || !editor) return { type: 'failed', reason: 'failed' };

    for (const [id, staged] of pending) {
      if (staged.kind === 'text' && !staged.ready) return { type: 'waiting' };

      if (!staged.write) {
        const prepared = prepare(editor, staged);

        if (prepared.type === 'failed') {
          if (prepared.reason !== 'unsupported' || staged.kind !== 'gesture') return prepared;
          unreportedConflicts.add(id);
          pending.delete(id);
          completed.set(id, prepared);

          if (id === accepted) return takeCompleted(id, editor);
          continue;
        }

        staged.write = prepared.write;
      }

      const result = staged.write.commit();

      if (result.type !== 'history') return result;

      if (staged.kind !== 'gesture' && result.skipped) return { type: 'failed', reason: 'failed' };

      if (staged.kind === 'gesture' && result.skipped) unreportedConflicts.add(id);
      pending.delete(id);
      completed.set(id, result);

      if (id === accepted) return takeCompleted(id, editor);
    }

    return { type: 'failed', reason: 'failed' };
  };

  return {
    stage(gesture: CompletedGesture): number | null {
      const action =
        gesture.model.tool === 'select' && gesture.target
          ? CanvasAction.Move({ id: gesture.target, dx: gesture.end.x - gesture.start.x, dy: gesture.end.y - gesture.start.y, pointer: gesture.end })
          : gesture.model.tool === 'line' || gesture.model.tool === 'arrow'
            ? CanvasAction.CreateLinear({ tool: gesture.model.tool, start: gesture.start, end: gesture.end })
            : gesture.model.tool === 'eraser' && gesture.eraser?.length
              ? CanvasAction.Erase({ ids: gesture.eraser })
              : gesture.model.tool === 'freedraw' && gesture.stroke
                ? CanvasAction.CreateFreeDraw(gesture.stroke)
                : gesture.model.tool === 'frame'
                  ? CanvasAction.CreateFrame({ start: gesture.start, end: gesture.end })
                  : gesture.model.tool === 'rectangle' || gesture.model.tool === 'diamond' || gesture.model.tool === 'ellipse'
                    ? CanvasAction.Create({ shape: gesture.model.tool, start: gesture.start, end: gesture.end })
                    : null;

      if (!action) return null;
      const id = ++sequence;
      pending.set(id, { kind: 'gesture', action, model: gesture.model, zoom: gesture.zoom, write: null });

      return id;
    },
    stageAction(model: Model, action: BoardEdit, zoom: number): number {
      const id = ++sequence;
      pending.set(id, { kind: 'gesture', action, model, zoom, write: null });

      return id;
    },
    stageMove(model: Model, target: string, dx: number, dy: number, zoom: number): number {
      const id = ++sequence;
      pending.set(id, { kind: 'gesture', action: CanvasAction.Move({ id: target, dx, dy }), model, zoom, write: null });

      return id;
    },
    stageDelete(model: Model, id: string): number {
      const accepted = ++sequence;
      pending.set(accepted, { kind: 'gesture', action: CanvasAction.Delete({ id }), model, zoom: 1, write: null });

      return accepted;
    },
    stageImages(token: number, imageBatch: StagedImages, model: Model): void {
      const id = ++sequence;
      pending.set(id, { kind: 'image', images: imageBatch, model, write: null });
      images.set(token, id);
    },
    stageText(token: number, model: Model, point: { x: number; y: number }, text: string): number | null {
      const existingId = texts.get(token);
      const existing = existingId === undefined ? undefined : pending.get(existingId);

      if (existing?.kind === 'text' && (existing.write || existing.ready)) return existingId ?? null;

      if (!text) {
        if (existingId !== undefined) pending.delete(existingId);
        texts.delete(token);

        return null;
      }

      const id = existingId ?? ++sequence;
      pending.set(id, { kind: 'text', action: CanvasAction.CreateText({ point, text }), model, ready: false, write: null });
      texts.set(token, id);

      return id;
    },
    readyText(token: number): number | null {
      const id = texts.get(token);
      const staged = id === undefined ? undefined : pending.get(id);

      if (staged?.kind !== 'text') return null;
      staged.ready = true;

      return id ?? null;
    },
    finishText(token: number): void {
      texts.delete(token);
    },
    hasImage: () => images.size > 0,
    acknowledge(model: Model, current: () => Model | null): void {
      const id = model.noticeAccepted;
      const window = doc.defaultView;

      if (id === undefined || !unreportedConflicts.has(id) || !window || (model.notice !== 'conflict' && model.notice !== 'unsupported')) return;
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          const visible = current();

          if (visible?.noticeAccepted === id && (visible.notice === 'conflict' || visible.notice === 'unsupported')) {
            unreportedConflicts.delete(id);
          }
        }),
      );
    },
    perform,
    flush(editor: BoardEditor | null): CanvasResult | null {
      const last = [...pending.keys()].at(-1);

      if (last === undefined) return null;
      const result = perform(editor, last);

      if (result && !pending.has(last)) completed.set(last, result);

      return result;
    },
    performImages(editor: BoardEditor | null, token: number): CanvasResult {
      const id = images.get(token);

      if (id === undefined) return { type: 'failed', reason: 'failed' };
      const result = perform(editor, id) ?? { type: 'failed', reason: 'failed' };

      if (result.type === 'history' && !pending.has(id)) images.delete(token);

      return result;
    },
    retire(editor: BoardEditor | null, room: BoardCollabSession | null, closeRoom: () => void): boolean {
      if (unreportedConflicts.size) {
        reportRetiredBoardConflict();
        unreportedConflicts.clear();
      }

      if (!pending.size) return false;
      let disconnected = false;

      try {
        if (room) {
          pauseOfflineSession(room.provider);
          disconnected = true;
        }
      } catch {
        /* Retry before any retained write. */
      }

      const unregister = room
        ? registerRetiringWork(room.provider.roomname, () => {
            pending.clear();
            images.clear();
            texts.clear();
          })
        : () => {};

      retainOfflineSessionWork(
        async () => {
          if (!editor || !room) throw new Error('The accepted board edit has no room');

          if (!disconnected) {
            pauseOfflineSession(room.provider);
            disconnected = true;
          }

          editor.setLive(true);

          for (const [id, staged] of pending) {
            if (staged.kind === 'text' && !staged.write) {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 30_000);

              try {
                const { loadBoardTextFonts } = await abortable(import('./textFonts'), controller.signal);
                await loadBoardTextFonts(staged.action.text, doc, controller.signal);
              } finally {
                clearTimeout(timer);
              }
            }

            if (!staged.write) {
              const prepared = prepare(editor, staged);

              if (prepared.type === 'failed') {
                if (staged.kind !== 'gesture' || prepared.reason !== 'unsupported') throw new Error('The accepted board edit could not be prepared');
                reportRetiredBoardConflict();
                pending.delete(id);
                continue;
              }

              staged.write = prepared.write;
            }

            const result = staged.write.commit();

            if (result.type !== 'history') throw new Error('The accepted board edit could not be retained');

            if (result.skipped) {
              if (staged.kind !== 'gesture') throw new Error('The accepted board edit could not be retained');
              reportRetiredBoardConflict();
            }

            pending.delete(id);
          }
        },
        () => {
          try {
            editor?.close();
          } finally {
            closeRoom();
          }

          unregister();
        },
      );

      return true;
    },
  };
}
