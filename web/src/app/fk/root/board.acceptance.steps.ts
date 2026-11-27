import { Command, Mount } from 'foldkit/scene';
import { Effect } from 'effect';
import { STICKY_NOTE_COLORS } from '../../../diagrams/boardStickyPalette';
import { Message as BoardMessage, init, update as updateBoard, type Model as BoardModel } from '../../../diagrams/native/model';
import { authenticated, rootAt } from './acceptance.steps';
import { BridgeEvent } from './bridge';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';

export function readyBoard(patch: Partial<BoardModel> = {}): BoardModel {
  return { ...updateBoard(updateBoard(init('board-a', 'eng'), BoardMessage.PageLoaded({ page: {
    id: 'board-a', title: 'Acceptance board', path: 'acceptance.excalidraw.svg', icon: null, source: 'server', permission: 'edit',
  } })), BoardMessage.SceneReady()), ...patch };
}

export function boardRoot(patch: Partial<BoardModel> = {}): Model {
  const root = update(rootAt('/s/eng/p/board-a/native-board'), authenticated()).model;

  return { ...root, child: { _tag: 'NativeBoard', lifetime: root.routeLifetime, model: readyBoard(patch) } };
}

export function boardEvent(root: Model, message: BoardMessage, overrides: Partial<{ generation: number; lifetime: number; attempt: number }> = {}) {
  if (!root.session || root.child._tag !== 'NativeBoard') throw new Error('native board root prerequisite');

  return Message.Bridge({ event: BridgeEvent.NativeBoard({ generation: root.session.reporter, lifetime: root.child.lifetime,
    attempt: root.child.model.attempt, message, ...overrides }) });
}

export function boardOf(root: Model): BoardModel {
  if (root.child._tag !== 'NativeBoard') throw new Error('native board child prerequisite');

  return root.child.model;
}

const finished = Message.EffectFinished();

const canvasResolvers = [[{ name: 'NativeBoardCanvas' }, finished], [{ name: 'NativeBoardHelp' }, finished]] as const;

const editResolvers = [[{ name: 'NativeBoardDelete' }, finished], [{ name: 'NativeBoardDuplicate' }, finished],
  ...STICKY_NOTE_COLORS.map(() => [{ name: 'NativeBoardSticky' }, finished] as const)] as const;

/** The Mounts that Edit mode adds: delete, duplicate and one sticky note per colour. */
export const editMounts = () => Mount.resolveAll(...editResolvers);

/** Edit mode ended: its Mounts are gone from the view. */
export const editMountsEnded = () => Mount.expectEnded(...editResolvers.map(([matcher]) => matcher));

/** The Mounts of a ready board that opens in the given mode: the canvas and the help, and in Edit mode the Edit ones too. */
export const boardMounts = (mode: 'view' | 'edit' = 'view') => Mount.resolveAll(...canvasResolvers, ...(mode === 'edit' ? editResolvers : []));

/** The Commands that one mode change leaves pending: the projection and the stored mode. */
export const modeChanged = () => Command.resolveAll(
  [{ name: 'RunNativeBoardAction', effect: Effect.succeed(finished) }, finished], [{ name: 'StoreNativeBoardMode', effect: Effect.succeed(finished) }, finished]);
