import { Predicate } from 'effect';
import { LoadPage, RunCanvas, CheckPermission, StoreMode } from './nativeBoardCommands';
import { type Update } from 'foldkit';
import { initialBoardMode, isCompactViewport } from '../../../diagrams/boardMode';
import { CanvasAction, Message as BoardMessage, canEdit, canStartEdit, init as initBoard, update as updateBoard } from '../../../diagrams/native/model';
import { localBoardPermission } from './boardPermission';
import { BridgeEvent } from './bridge';
import { Message } from './message';
import { type Model } from './model';
import { RootBridge } from './services';

type Result = Update.Return<Model, Message, RootBridge>;

function load(model: Model, board: ReturnType<typeof initBoard>) {
  const session = model.session;

  if (!session) return [];

  return [
    LoadPage({
      generation: session.reporter,
      lifetime: model.routeLifetime,
      branch: model.branch,
      pathname: model.location.pathname,
      pageId: board.pageId,
      space: board.space,
      attempt: board.attempt,
    }),
  ];
}

function focusAction(search: string): ReturnType<typeof CanvasAction.FocusElement> | null {
  const id = new URLSearchParams(search).get('element');

  return id ? CanvasAction.FocusElement({ id, search }) : null;
}

export function focusNativeBoard(model: Model): Result {
  if (Predicate.isTagged(model.child, 'NativeBoard') && model.child.model.notice === 'linkNotFound') {
    model = { ...model, child: { ...model.child, model: { ...model.child.model, notice: null } } };
  }

  const child = model.child;
  const session = model.session;

  if (!session || !Predicate.isTagged(child, 'NativeBoard') || child.model.status !== 'ready' || child.model.fontsPending) return { model };
  const action = focusAction(model.location.search);

  return action
    ? { model, commands: [RunCanvas({ generation: session.reporter, lifetime: child.lifetime, attempt: child.model.attempt, action })] }
    : { model };
}

export function beginNativeBoard(model: Model): Result {
  if (!model.session || !Predicate.isTagged(model.route, 'NativeBoard')) return { model };
  const board = initBoard(model.route.id, model.route.space, initialBoardMode());

  return { model: { ...model, child: { _tag: 'NativeBoard', lifetime: model.routeLifetime, model: board } }, commands: load(model, board) };
}

export function refreshNativeBoardPermission(model: Model): Result {
  const child = model.child;

  if (!model.session || !Predicate.isTagged(child, 'NativeBoard') || child.model.page?.source !== 'local') return { model };
  const permission = localBoardPermission(model, child.model.space);

  if (permission === child.model.page.permission) return { model };

  const board = {
    ...child.model,
    page: { ...child.model.page, permission },
    ...(permission === 'view' ? { mode: 'view' as const, gesture: null, selected: null, connectionFrom: null } : {}),
  };

  return {
    model: { ...model, child: { ...child, model: board } },
    commands: [
      RunCanvas({
        generation: model.session.reporter,
        lifetime: child.lifetime,
        attempt: board.attempt,
        action: CanvasAction.Project(),
      }),
    ],
  };
}

export function updateNativeBoard(model: Model, event: Extract<BridgeEvent, { _tag: 'NativeBoard' }>): Result {
  const child = model.child;

  if (
    !model.session ||
    model.session.reporter !== event.generation ||
    !Predicate.isTagged(child, 'NativeBoard') ||
    child.lifetime !== event.lifetime ||
    child.model.attempt !== event.attempt
  )
    return { model };

  const message =
    Predicate.isTagged(event.message, 'PageLoaded') && event.message.page.source === 'local'
      ? BoardMessage.PageLoaded({ page: { ...event.message.page, permission: localBoardPermission(model, child.model.space) } })
      : event.message;

  if (Predicate.isTagged(message, 'FocusResult') && message.search !== model.location.search) return { model };
  let board = updateBoard(child.model, message);
  const camera = Predicate.isTagged(message, 'CameraRequested') && board.status === 'ready' && !board.fontsPending && !board.gesture;

  const accepted =
    ((Predicate.isTagged(message, 'PointerUp') && message.accepted !== undefined) ||
      Predicate.isTagged(message, 'KeyboardMove') ||
      Predicate.isTagged(message, 'DeleteSelected') ||
      Predicate.isTagged(message, 'DuplicateSelected') ||
      Predicate.isTagged(message, 'KeyboardCreate') ||
      Predicate.isTagged(message, 'StickyRequested') ||
      Predicate.isTagged(message, 'ReactionRequested') ||
      Predicate.isTagged(message, 'ConnectionRequested')) &&
    canEdit(child.model);

  if (board === child.model && !camera && !accepted) return { model };
  const lease = { generation: event.generation, lifetime: event.lifetime, attempt: event.attempt };
  const commands: Array<ReturnType<typeof RunCanvas> | ReturnType<typeof LoadPage> | ReturnType<typeof CheckPermission> | ReturnType<typeof StoreMode>> = [];

  if (Predicate.isTagged(message, 'Retry')) commands.push(...load(model, board));

  if ((Predicate.isTagged(message, 'RetryPermission') || Predicate.isTagged(message, 'PageHandoff')) && board.page)
    commands.push(
      CheckPermission({
        ...lease,
        branch: model.branch,
        pathname: model.location.pathname,
        pageId: board.page.id,
        permissionAttempt: board.permissionAttempt,
      }),
    );
  const previous = child.model;

  if ((Predicate.isTagged(message, 'SceneReady') || Predicate.isTagged(message, 'FontsReady')) && board.status === 'ready' && !board.fontsPending) {
    const action = focusAction(model.location.search);

    if (action) commands.push(RunCanvas({ ...lease, action }));
  }

  if (Predicate.isTagged(message, 'SetMode') && (board.mode !== previous.mode || board.modeSequence !== previous.modeSequence)) {
    commands.push(StoreMode({ ...lease, branch: model.branch, pathname: model.location.pathname, mode: message.mode, compact: isCompactViewport() }));
  }

  if (Predicate.isTagged(message, 'ExportRequested') && board.exportPending === message.format) {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Export({ format: message.format, attempt: board.exportAttempt }) }));
  }

  if (camera && Predicate.isTagged(message, 'CameraRequested')) commands.push(RunCanvas({ ...lease, action: CanvasAction.Camera({ operation: message.operation }) }));

  if (Predicate.isTagged(message, 'ImagePickerRequested') && board.imagePickerAttempt !== previous.imagePickerAttempt) {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.OpenImagePicker({ attempt: board.imagePickerAttempt }) }));
  }

  if (Predicate.isTagged(message, 'TextReady') && board.textJob?.token === message.token && board.textJob.phase === 'saving' && previous.textJob?.phase !== 'saving') {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.CommitText({ token: message.token }), accepted: message.accepted }));
  }

  if ((Predicate.isTagged(message, 'ImageReady') || Predicate.isTagged(message, 'FontsReady')) && board.imageJob?.phase === 'ready' && canEdit(board)) {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.InsertImages({ token: board.imageJob.token }) }));
  }

  if (Predicate.isTagged(message, 'PointerUp') && canEdit(previous) && (previous.gesture?.pointerId === message.pointerId || message.accepted !== undefined)) {
    const gesture = previous.gesture?.pointerId === message.pointerId ? previous.gesture : null;

    const action =
      gesture && previous.tool === 'select' && gesture.target
        ? CanvasAction.Move({ id: gesture.target, dx: message.point.x - gesture.start.x, dy: message.point.y - gesture.start.y, pointer: message.point })
        : gesture && (previous.tool === 'line' || previous.tool === 'arrow')
          ? CanvasAction.CreateLinear({ tool: previous.tool, start: gesture.start, end: message.point })
          : gesture && previous.tool === 'frame'
            ? CanvasAction.CreateFrame({ start: gesture.start, end: message.point })
            : gesture && (previous.tool === 'rectangle' || previous.tool === 'diamond' || previous.tool === 'ellipse')
              ? CanvasAction.Create({ shape: previous.tool, start: gesture.start, end: message.point })
              : message.accepted !== undefined
                ? CanvasAction.CommitInput({ pointerId: message.pointerId })
                : null;

    if (action) {
      const editId = board.editSequence + 1;
      board = { ...board, editSequence: editId, pendingEdits: [...board.pendingEdits, editId] };
      commands.push(RunCanvas({ ...lease, action, editId, ...(message.accepted === undefined ? {} : { accepted: message.accepted }) }));
    }
  }

  if (Predicate.isTagged(message, 'KeyboardMove') && canEdit(previous)) {
    const editId = board.editSequence + 1;
    board = { ...board, editSequence: editId, pendingEdits: [...board.pendingEdits, editId] };
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Move({ id: message.id, dx: message.dx, dy: message.dy }), editId, accepted: message.accepted }));
  }

  if (
    (Predicate.isTagged(message, 'KeyboardCreate') ||
      Predicate.isTagged(message, 'StickyRequested') ||
      Predicate.isTagged(message, 'ReactionRequested') ||
      Predicate.isTagged(message, 'ConnectionRequested')) &&
    canEdit(previous)
  ) {
    const editId = board.editSequence + 1;
    board = { ...board, editSequence: editId, pendingEdits: [...board.pendingEdits, editId] };
    commands.push(RunCanvas({ ...lease, action: CanvasAction.CommitInput({ pointerId: -1 }), editId, accepted: message.accepted }));
  }

  if (Predicate.isTagged(message, 'DeleteSelected') && canEdit(previous)) {
    const editId = board.editSequence + 1;
    board = { ...board, editSequence: editId, pendingEdits: [...board.pendingEdits, editId] };
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Delete({ id: message.id }), editId, accepted: message.accepted }));
  }

  if (Predicate.isTagged(message, 'DuplicateSelected') && canEdit(previous)) {
    const editId = board.editSequence + 1;
    board = { ...board, editSequence: editId, pendingEdits: [...board.pendingEdits, editId] };
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Duplicate({ id: message.id }), editId, accepted: message.accepted, selectionSource: message.id }));
  }

  if (Predicate.isTagged(message, 'Undo') && canStartEdit(previous)) {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Undo() }));
  }

  if (Predicate.isTagged(message, 'Redo') && canStartEdit(previous)) {
    commands.push(RunCanvas({ ...lease, action: CanvasAction.Redo() }));
  }

  commands.push(RunCanvas({ ...lease, action: CanvasAction.Project() }));

  return { model: { ...model, child: { ...child, model: board } }, commands };
}
