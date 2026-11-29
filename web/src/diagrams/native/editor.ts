import { Match, Predicate } from 'effect';
import type { TextMetricsProvider } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import type { BinaryFileData } from '@excalidraw/excalidraw/types';
import { createBoardHistory } from '../boardHistory';
import { deleteBoardElement } from '../boardDelete';
import { eraseBoardElements } from '../boardEraser';
import { duplicateBoardElement } from '../boardDuplicate';
import { createBoardFrame } from '../boardCreateFrame';
import { connectBoardElements } from '../boardConnect';
import { insertBoardFreeDraw } from '../boardFreeDraw';
import { insertBoardImages } from '../boardImage';
import { insertBoardShape, insertBoardStickyNote } from '../boardInsert';
import { STICKY_NOTE_COLORS } from '../boardStickyPalette';
import { insertBoardLinear, type BoardLinearTool } from '../boardLinear';
import { moveBoardShape } from '../boardMove';
import { insertBoardText } from '../boardText';
import { splitBoardHeading } from '../boardHeadingSplit';
import type { BoardCollabSession } from '../boardRoom';
import { restoreBoardElements } from '../boardScene';
import { isReactable, reactionKey } from '../reactionsModel';
import { BOARD_LOCAL_ORIGIN, orderedElementsFromMap, writeElementsToMap, writeFilesToMap } from '../boardYdoc';
import { boardImageFile } from './exportImages';
import type { StagedImages } from './imageInput';
import { canEdit, type CanvasAction, type Model } from './model';
import type { BoardSurface, CanvasResult } from './port';

export type BoardEdit = Extract<
  CanvasAction,
  {
    _tag:
      | 'Create'
      | 'CreateLinear'
      | 'CreateFreeDraw'
      | 'CreateText'
      | 'CreateFrame'
      | 'CreateSticky'
      | 'MakeHeading'
      | 'Move'
      | 'Delete'
      | 'Erase'
      | 'Duplicate'
      | 'Reaction'
      | 'Connect';
  }
>;

export type PreparedBoardWrite = { commit(): CanvasResult };

export type BoardPreparation = { type: 'prepared'; write: PreparedBoardWrite } | { type: 'failed'; reason: 'unsupported' | 'failed' };

export interface BoardEditor extends Omit<BoardSurface, 'deleteSelection' | 'duplicateSelection' | 'connectTarget' | 'insertSticky' | 'linkCurrent'> {
  historyState(): Extract<CanvasResult, { type: 'history' }>;
  prepare(action: BoardEdit, zoom: number, model: Model): BoardPreparation;
  prepareImages(images: StagedImages, model: Model): BoardPreparation;
  insertLinear(tool: BoardLinearTool, start: { x: number; y: number }, end: { x: number; y: number }, zoom: number, model: Model): CanvasResult;
}

export function createBoardEditor(
  session: BoardCollabSession,
  metrics: TextMetricsProvider,
  idleMetrics: TextMetricsProvider,
  project: (model: Model) => void,
): BoardEditor {
  const history = createBoardHistory(session.doc, session.elements, session.board);
  let closed = false;
  let live = false;

  const currentElements = () => {
    const elements = orderedElementsFromMap(session.elements);

    if (elements.some((element) => !element || session.elements.get(element.id) !== element)) {
      throw new Error('Board scene has invalid element keys');
    }

    return restoreBoardElements(elements);
  };

  const result = (skipped = 0, selected?: string): Extract<CanvasResult, { type: 'history' }> => ({
    type: 'history',
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    skipped,
    ...(selected ? { selected } : {}),
  });

  const failed = (reason: 'unsupported' | 'failed' = 'failed'): BoardPreparation => ({ type: 'failed', reason });

  const prepareWrite = (
    elements: readonly ExcalidrawElement[],
    files: Record<string, BinaryFileData> = {},
    retainedFiles: ReadonlyMap<string, string> = new Map(),
    selected?: string,
  ): BoardPreparation => {
    const elementValues = elements.map((element) => ({ element, before: JSON.stringify(session.elements.get(element.id)), after: JSON.stringify(element) }));
    const fileValues = Object.entries(files).map(([id, file]) => ({ id, before: JSON.stringify(session.files.get(id)), after: JSON.stringify(file) }));

    return {
      type: 'prepared',
      write: {
        commit() {
          if (closed) return { type: 'failed', reason: 'failed' };

          try {
            const changed =
              elementValues.filter(({ element, before, after }) => {
                const current = JSON.stringify(session.elements.get(element.id));

                return current !== before && current !== after;
              }).length +
              fileValues.filter(({ id, before, after }) => {
                const current = JSON.stringify(session.files.get(id));

                return current !== before && current !== after;
              }).length +
              [...retainedFiles].filter(([id, before]) => JSON.stringify(session.files.get(id)) !== before).length;

            if (changed) return result(changed);
            session.doc.transact(() => {
              writeFilesToMap(session.files, files);
              writeElementsToMap(session.elements, elements);
            }, BOARD_LOCAL_ORIGIN);

            return result(0, selected);
          } catch {
            return { type: 'failed', reason: 'failed' };
          }
        },
      },
    };
  };

  const prepare = (action: BoardEdit, zoom: number, model: Model): BoardPreparation => {
    if (closed || !live || !canEdit(model)) return failed();

    try {
      const source = currentElements();

      if (Predicate.isTagged(action, 'Duplicate')) {
        const duplicated = duplicateBoardElement(source, action.id);

        if (duplicated.type !== 'created') return failed('unsupported');
        const changed = new Set(duplicated.changedIds);

        return prepareWrite(
          duplicated.elements.filter((element) => changed.has(element.id)),
          {},
          new Map(),
          duplicated.selected,
        );
      }

      if (Predicate.isTagged(action, 'Connect')) {
        const connected = connectBoardElements(source, action.from, action.to);

        if (connected.type !== 'created') return failed('unsupported');
        const changed = new Set(connected.changedIds);

        return prepareWrite(connected.elements.filter((element) => changed.has(element.id)));
      }

      if (Predicate.isTagged(action, 'Reaction')) {
        if (!action.id || !action.emoji || !action.userId || action.id.includes('|') || action.emoji.includes('|')) return failed();
        const key = reactionKey(action.id, action.emoji, action.userId);

        return {
          type: 'prepared',
          write: {
            commit() {
              if (closed) return { type: 'failed', reason: 'failed' };

              try {
                const target = orderedElementsFromMap(session.elements).find((element) => element.id === action.id);

                if (!target || !isReactable(target)) return result(1);
                session.doc.transact(() => {
                  if (action.active && !session.reactions.has(key)) session.reactions.set(key, { at: Date.now() });
                  else if (!action.active && session.reactions.has(key)) session.reactions.delete(key);
                }, BOARD_LOCAL_ORIGIN);

                return result();
              } catch {
                return { type: 'failed', reason: 'failed' };
              }
            },
          },
        };
      }

      if (Predicate.isTagged(action, 'Create')) {
        const inserted = insertBoardShape(source, action.shape, action.start, action.end, {});

        return inserted.type === 'invalid' ? failed() : prepareWrite(inserted.type === 'created' ? [inserted.element] : []);
      }

      if (Predicate.isTagged(action, 'CreateSticky')) {
        const color = STICKY_NOTE_COLORS.find((value) => value.id === action.color);

        if (!color) return failed('unsupported');
        const inserted = insertBoardStickyNote(source, color.id, action.center);

        if (inserted.type !== 'created') return failed();

        return prepareWrite([inserted.element], {}, new Map(), inserted.element.id);
      }

      if (Predicate.isTagged(action, 'CreateLinear')) {
        const inserted = insertBoardLinear(source, action.tool, action.start, action.end, zoom);

        if (inserted.type === 'invalid') return failed();

        if (inserted.type === 'unchanged') return prepareWrite([]);
        const changed = new Set(inserted.changedIds);

        return prepareWrite(inserted.elements.filter((element) => changed.has(element.id)));
      }

      if (Predicate.isTagged(action, 'CreateFrame')) {
        const frame = createBoardFrame(source, action.start, action.end, metrics, idleMetrics);

        if (frame.type === 'invalid') return failed();

        if (frame.type === 'unchanged') return prepareWrite([]);
        const changed = new Set(frame.changedIds);

        return prepareWrite(frame.elements.filter((element) => changed.has(element.id)));
      }

      if (Predicate.isTagged(action, 'CreateFreeDraw')) {
        const inserted = insertBoardFreeDraw(source, action.samples, action.simulatePressure);

        return inserted.type === 'invalid' ? failed() : prepareWrite(inserted.type === 'created' ? [inserted.element] : []);
      }

      if (Predicate.isTagged(action, 'CreateText')) {
        const inserted = insertBoardText(source, action.point, action.text, metrics, idleMetrics);

        return inserted.type === 'invalid' ? failed() : prepareWrite(inserted.type === 'created' ? [inserted.element] : []);
      }

      if (Predicate.isTagged(action, 'MakeHeading')) {
        const split = splitBoardHeading(source, action.id, metrics, idleMetrics);

        if (split.type === 'invalid') return failed(split.reason === 'invalid-scene' ? 'failed' : 'unsupported');

        if (split.type === 'unchanged') return prepareWrite([]);
        const changed = new Set(split.changedIds);

        return prepareWrite(
          split.elements.filter((element) => changed.has(element.id)),
          {},
          new Map(),
          split.selected,
        );
      }

      if (Predicate.isTagged(action, 'Delete')) {
        const deleted = deleteBoardElement(source, action.id);

        if (deleted.type === 'invalid') return failed(deleted.reason === 'invalid-selection' ? 'unsupported' : 'failed');

        if (deleted.type === 'unchanged') return prepareWrite([]);
        const changed = new Set(deleted.changedIds);

        return prepareWrite(deleted.elements.filter((element) => changed.has(element.id)));
      }

      if (Predicate.isTagged(action, 'Erase')) {
        const erased = eraseBoardElements(source, action.ids);

        if (erased.type === 'invalid') return failed(erased.reason === 'invalid-selection' ? 'unsupported' : 'failed');

        if (erased.type === 'unchanged') return prepareWrite([]);
        const changed = new Set(erased.changedIds);

        return prepareWrite(erased.elements.filter((element) => changed.has(element.id)));
      }

      const moved = moveBoardShape(source, action.id, action.dx, action.dy, metrics, idleMetrics, action.pointer);

      if (moved.type === 'invalid') return failed(moved.reason === 'invalid-scene' ? 'failed' : 'unsupported');

      if (moved.type === 'unchanged') return prepareWrite([]);
      const changed = new Set(moved.changedIds);

      return prepareWrite(moved.elements.filter((element) => changed.has(element.id)));
    } catch {
      return failed();
    }
  };

  const prepareImages = (images: StagedImages, model: Model): BoardPreparation => {
    if (closed || !live || !canEdit(model)) return failed();

    try {
      const inserted = insertBoardImages(currentElements(), images.inputs, images.center, images.viewportHeight, images.zoom);

      if (inserted.type !== 'created') return failed();
      const files: Record<string, BinaryFileData> = {};
      const retainedFiles = new Map<string, string>();

      for (const [id, file] of Object.entries(inserted.files)) {
        const existing = session.files.get(id);

        if (existing === undefined) {
          files[id] = file;
          continue;
        }

        if (!existing || typeof existing !== 'object' || Reflect.get(existing, 'id') !== id) return failed();
        const current = boardImageFile(existing);

        if (Reflect.get(existing, 'mimeType') !== current.mimeType || current.mimeType !== file.mimeType || current.dataURL !== file.dataURL) return failed();
        retainedFiles.set(id, JSON.stringify(existing));
      }

      return prepareWrite(inserted.elements, files, retainedFiles);
    } catch {
      return failed();
    }
  };

  const commit = (prepared: BoardPreparation): CanvasResult => (prepared.type === 'prepared' ? prepared.write.commit() : prepared);

  return {
    historyState: () => result(),
    prepare,
    prepareImages,
    insertLinear(tool, start, end, zoom, model) {
      return commit(prepare({ _tag: 'CreateLinear', tool, start, end }, zoom, model));
    },
    perform(action, model) {
      if (closed) return { type: 'failed', reason: 'failed' };

      return Match.value(action).pipe(
        Match.tag('Project', (): CanvasResult => {
          project(model);

          return { type: 'projected' };
        }),
        Match.tag(
          'PrepareMode', 'CommitInput', 'CommitText', 'Export', 'InsertImages',
          'OpenImagePicker', 'FocusElement', 'CreateLinear', 'Camera',
          (): CanvasResult => ({ type: 'failed', reason: 'failed' }),
        ),
        Match.orElse((action): CanvasResult => {
          if (!live || !canEdit(model)) return { type: 'failed', reason: 'failed' };

          try {
            return Match.value(action).pipe(
              Match.tag(
                'Create', 'CreateFrame', 'CreateSticky', 'CreateFreeDraw', 'CreateText', 'MakeHeading',
                'Move', 'Delete', 'Erase', 'Duplicate', 'Reaction', 'Connect',
                action => commit(prepare(action, 1, model)),
              ),
              Match.tag('Undo', () => result(history.undo().skipped.length)),
              Match.tag('Redo', () => result(history.redo().skipped.length)),
              Match.exhaustive,
            );
          } catch {
            return { type: 'failed', reason: 'failed' };
          }
        }),
      );
    },
    setLive(value) {
      live = value;
    },
    close() {
      if (!closed) {
        closed = true;
        live = false;
        history.dispose();
      }
    },
  };
}
