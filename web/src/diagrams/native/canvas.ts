import rough from 'roughjs/bin/rough';
import type { FitViewport } from '../boardFit';
import { openBoardRoom, type BoardAnonUser, type BoardCollabSession } from '../boardRoom';
import { boardLinkCurrent } from '../boardLink';
import { publishBoardPointer, throttledPointerPublisher } from '../boardPresence';
import { orderedElementsFromMap } from '../boardYdoc';
import { prepareScene } from '../boardScene';
import { createViewportPersister } from '../boardViewport';
import { createAcceptedBoardWrites } from './acceptedWrites';
import { attachBoardCameraInput } from './cameraInput';
import { exportBoard, moveBoardCamera } from './canvasCommands';
import { createBoardCanvasDrawing } from './canvasDraw';
import { createBoardCanvasTheme } from './canvasTheme';
import { createBoardEditor } from './editor';
import { createExportControl } from './exportControl';
import { createBoardFontGate } from './fontGate';
import { createBoardImageCache } from './imageCache';
import { attachBoardImageInput } from './imageInput';
import { createBoardRoomStart } from './roomStart';
import { observeBoardRoom } from './roomObservers';
import { attachBoardInput } from './interaction';
import { attachBoardKeyboardInput } from './keyboardInput';
import { attachBoardLaserInput } from './laserInput';
import { canEdit, canStartEdit, canUseLaser, Message, type Model } from './model';
import type { BoardSurface } from './port';
import { attachBoardPresenceInput } from './presenceInput';
import { createBoardReactionAction } from './reactionAction';
import { createBoardOverlays } from './canvasOverlays';
import { createBoardSelectionActions } from './selectionActions';
import { createBoardTextMetrics, idleBoardMetrics as idleMetrics } from './textMetrics';
import { createBoardTextInput } from './textInput';

export interface BoardCanvasOptions {
  pageId: string;
  space: string;
  identity: BoardAnonUser;
  signal: AbortSignal;
  onReady: () => void;
  onFailed: () => void;
  onMessage: (message: Message) => void;
  onLink: (id: string, href: string) => void;
}

export function mountBoardCanvas(canvas: HTMLCanvasElement, options: BoardCanvasOptions): BoardSurface {
  const { signal } = options;
  const send = (message: Message) => options.onMessage(message);
  let closed = false;
  let room: BoardCollabSession | null = null;
  let closeRoom = () => {};
  let unobserve = () => {};
  let stopStart = () => {};
  let frame: number | null = null;
  let synced = false;
  let sceneVersion = 0;
  let live = false;
  let preparingMode = false;
  let handoffId: string | null = null;
  let projection: Model | null = null;
  let viewport: FitViewport | null = null;
  let editor: ReturnType<typeof createBoardEditor> | null = null;
  let input: ReturnType<typeof attachBoardInput> | null = null;
  const acceptedWrites = createAcceptedBoardWrites(canvas.ownerDocument);
  let imageInput: ReturnType<typeof attachBoardImageInput> | null = null;
  let textInput: ReturnType<typeof createBoardTextInput> | null = null;
  let cameraInput: ReturnType<typeof attachBoardCameraInput> | null = null;
  let laserInput: ReturnType<typeof attachBoardLaserInput> | null = null;
  let offKeyboard = () => {};
  let offPresence = () => {};
  let publisher: ReturnType<typeof throttledPointerPublisher> | null = null;
  const viewportPersister = createViewportPersister(options.pageId, 500);
  const context = canvas.getContext('2d');
  const metrics = createBoardTextMetrics(canvas.ownerDocument);
  const roughCanvas = rough.canvas(canvas);
  const resize = new ResizeObserver(() => schedule());

  const notifyFailure = () => {
    if (closed || signal.aborted) return;
    options.onFailed();
    stop();
  };
  const schedule = () => {
    if (!closed && !signal.aborted && synced && frame === null) frame = requestAnimationFrame(draw);
  };
  const theme = createBoardCanvasTheme(canvas, schedule);
  const images = createBoardImageCache(() => !closed && !signal.aborted, schedule);
  const changeViewport = (next: FitViewport) => {
    drawing.stopAutoFit();
    viewport = next;
    viewportPersister.notifyChange(next);
    send(Message.CameraChanged({ zoom: next.zoom }));
    schedule();
  };
  const cancelImage = () => {
    const token = imageInput?.cancel();
    if (token !== null && token !== undefined && !closed && !signal.aborted) {
      send(Message.ImageFinished({ token, ok: false, canUndo: false, canRedo: false }));
    }
  };
  const clearPointer = () => {
    laserInput?.cancel();
    drawing.pointer(null, false);
    publisher?.cancel();
    if (room) publishBoardPointer(room, null);
  };
  const downloads = createExportControl(canvas.ownerDocument, signal, {
    current: () => live && handoffId === null && !!room && !closed && !signal.aborted,
    finish: (attempt, ok, missing) => send(Message.ExportFinished({ attempt, ok, missing })),
  });
  const fonts = createBoardFontGate(canvas.ownerDocument, signal, {
    onPending(pending) {
      if (pending) { input?.cancel(); cameraInput?.cancel(); clearPointer(); }
      send(pending ? Message.FontsLoading() : Message.FontsReady());
    },
    onReady: schedule,
    onFailed: notifyFailure,
  });
  const reactions = createBoardOverlays(canvas, {
    schedule, openLink: options.onLink,
    toggle: createBoardReactionAction({
      active: () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && !textInput?.active(),
      model: () => projection, room: () => room, editor: () => editor, writes: acceptedWrites, message: send,
    }),
  });
  const drawing = createBoardCanvasDrawing({
    canvas, pageId: options.pageId, context, roughCanvas, metrics, idleMetrics, fonts, images,
    active: () => !closed && !signal.aborted, synced: () => synced, room: () => room, live:()=>live&&handoffId===null,
    projection: () => projection, sceneVersion: () => sceneVersion, viewport: () => viewport, theme: theme.current,
    setViewport: value => { viewport = value; }, stroke: () => input?.stroke() ?? null,
    focused:changeViewport, focusBlocked:()=>preparingMode || !!input?.active() || !!textInput?.active() || !!projection?.gesture || !!projection?.pendingEdits.length,
    positionText: () => textInput?.position(), message: send, ready: options.onReady, failed: notifyFailure,
    afterDraw: (elements, view, currentRoom) => reactions.render(elements, view, currentRoom, projection,
      !!projection && canStartEdit(projection) && !preparingMode && !projection.imageJob && handoffId === null && !fonts.isPending(), live),
  });
  const draw = () => { frame = null; drawing.draw(); };
  const stop = () => {
    if (closed) return;
    closed = true;
    drawing.close();
    theme.close();
    signal.removeEventListener('abort', stop);
    resize.disconnect();
    stopStart();
    if (frame !== null) cancelAnimationFrame(frame);
    input?.close();
    input = null;
    cameraInput?.close();
    cameraInput = null;
    offKeyboard();
    offPresence();
    laserInput?.close();
    publisher?.cancel();
    publisher = null;
    viewportPersister.flush();
    imageInput?.close();
    imageInput = null;
    textInput?.close();
    textInput = null;
    reactions.close();
    downloads.cancel();
    fonts.close();
    const activeEditor = editor;
    const activeRoom = room;
    editor = null;
    images.close();
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
    room = null;
    projection = null;
    viewport = null;
    try { unobserve(); } finally {
      if (!acceptedWrites.retire(activeEditor, activeRoom, closeRoom)) {
        try { activeEditor?.close(); } finally { closeRoom(); }
      }
    }
  };
  const selectionActions = createBoardSelectionActions({
    canvas, viewport: () => viewport,
    active: () => live && !closed && !signal.aborted && !preparingMode && handoffId === null && !!editor && !input?.active() && !textInput?.active() && !fonts.isPending(),
    writes: acceptedWrites, message: send,
  });
  const surface: BoardSurface = {
    perform(action, model, accepted) {
      if (closed || signal.aborted) return { type: 'failed', reason: 'failed' };
      if (action._tag === 'PrepareMode') {
        preparingMode = true;
        reactions.closePicker();
        textInput?.finish();
        input?.cancel();
        cameraInput?.cancel();
        clearPointer();
        return { type: 'projected' };
      }
      if (action._tag === 'Project' && !model.modeRequest) preparingMode = false;
      if (action._tag === 'Project') acceptedWrites.acknowledge(model, () => projection);
      if (action._tag === 'Project' && handoffId !== null && model.page?.source === 'server' &&
          model.page.id === handoffId && model.page.permission !== 'checking') {
        handoffId = null;
        editor?.setLive(live);
      }
      if (action._tag === 'CommitText') {
        const retained = acceptedWrites.perform(editor, accepted) ?? { type: 'failed' as const, reason: 'failed' as const };
        const result = retained.type === 'waiting' ? { type: 'failed' as const, reason: 'failed' as const } : retained;
        textInput?.result(action.token, result);
        return result;
      }
      if (handoffId !== null && action._tag !== 'Project') return { type: 'failed', reason: 'failed' };
      if (action._tag === 'FocusElement') { drawing.focus(action.id, action.search); schedule(); return { type: 'projected' }; }
      const retained = acceptedWrites.perform(editor, accepted);
      if (retained) return retained;
      if (action._tag === 'CommitInput') return { type: 'failed', reason: 'failed' };
      if (action._tag !== 'Project' && room && !fonts.ensure(orderedElementsFromMap(room.elements))) {
        return action._tag === 'InsertImages' ? { type: 'waiting' } : { type: 'failed', reason: 'failed' };
      }
      if (action._tag === 'OpenImagePicker') {
        return imageInput?.pick() ? { type: 'projected' } : { type: 'failed', reason: 'failed' };
      }
      if (action._tag === 'Camera') {
        if (!room || !live || !viewport || input?.active()) return { type: 'failed', reason: 'failed' };
        return moveBoardCamera(canvas, room, viewport, action.operation, changeViewport);
      }
      if (action._tag === 'CreateLinear') {
        if (!editor || !viewport) return { type: 'failed', reason: 'failed' };
        return editor.insertLinear(action.tool, action.start, action.end, viewport.zoom, model);
      }
      if (action._tag === 'InsertImages') {
        if (!editor || !live || handoffId !== null) return { type: 'failed', reason: 'failed' };
        return acceptedWrites.performImages(editor, action.token);
      }
      if (action._tag === 'Export') {
        if (!room || !live || !model.page) return { type: 'failed', reason: 'failed' };
        return exportBoard(room, model.page, downloads, action.format, action.attempt);
      }
      if (action._tag === 'Undo' || action._tag === 'Redo') {
        if (input?.active()) return { type: 'projected' };
        const flushed = acceptedWrites.flush(editor);
        if (flushed?.type === 'failed' || flushed?.type === 'waiting') return flushed;
      }
      if (!editor) {
        if (action._tag !== 'Project') return { type: 'failed', reason: 'failed' };
        projection = model;
        return { type: 'projected' };
      }
      return editor.perform(action, model);
    },
    ...selectionActions,
    linkCurrent(id, href) {
      if (!live || !room || !synced || closed || signal.aborted || handoffId !== null) return false;
      return boardLinkCurrent(room.elements.get(id), href, canvas.ownerDocument.baseURI);
    },
    setLive(value) {
      live = value;
      editor?.setLive(value && handoffId === null);
      if (!value) {
        drawing.withdraw();
        reactions.withdraw();
        textInput?.finish();
        const canceled = input?.cancel();
        if (canceled != null && !closed && !signal.aborted) send(Message.PointerCancel({ pointerId: canceled }));
        cameraInput?.cancel();
        clearPointer();
        cancelImage();
        const attempt = downloads.cancel();
        if (attempt !== null && !closed && !signal.aborted) send(Message.ExportFinished({ attempt, ok: false }));
      }
      schedule();
    },
    close: stop,
  };
  if (signal.aborted || !context) {
    notifyFailure();
    stop();
    return surface;
  }
  signal.addEventListener('abort', stop, { once: true });
  resize.observe(canvas);
  textInput = createBoardTextInput(canvas, signal, {
    viewport: () => viewport,
    stage: acceptedWrites.stageText,
    started: token => send(Message.TextStarted({ token })),
    ready: token => {
      const accepted = acceptedWrites.readyText(token);
      if (accepted === null) return false;
      send(Message.TextReady({ token, accepted }));
      return true;
    },
    cancelled: token => send(Message.TextCancelled({ token })),
    failed: token => send(Message.TextFailed({ token })),
    completed: acceptedWrites.finishText,
  });
  input = attachBoardInput(canvas, {
    model: () => projection,
    scene: () => {
      if (!room) return null;
      const scene = prepareScene(orderedElementsFromMap(room.elements));
      return fonts.ensure(scene.elements) ? scene : null;
    },
    viewport: () => viewport,
    live: () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && !textInput?.active(),
    startText: (model, point) => { if (canStartEdit(model) && !model.imageJob) textInput?.start(model, point); },
    send: message => {
      if (message._tag !== 'PointerUp') { send(message); return; }
      const gesture = input?.takeCompleted();
      if (!gesture || !editor) { send(message); return; }
      const accepted = acceptedWrites.stage(gesture);
      send(accepted === null ? message : Message.PointerUp({ pointerId: message.pointerId, point: message.point, accepted }));
    },
  });
  cameraInput = attachBoardCameraInput(canvas, {
    active: () => live && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && !input?.active() && !projection?.gesture,
    touchEnabled: () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending(),
    singlePan: () => (projection?.mode === 'view' && projection.tool !== 'laser') || projection?.tool === 'hand',
    handPan: () => projection?.tool === 'hand',
    mouseEnabled: () => !preparingMode && !textInput?.active() && projection?.status === 'ready',
    pointerType: () => input?.pointerType() ?? null,
    cancelGesture: () => { const id = input?.cancel(); if (id != null) send(Message.PointerCancel({ pointerId: id })); if (laserInput?.active()) clearPointer(); },
    viewport: () => viewport,
    change: changeViewport,
  });
  offKeyboard = attachBoardKeyboardInput(canvas, {
    model: () => projection,
    active: () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && !input?.active() && !textInput?.active(),
    viewport: () => viewport,
    startText: (model, point) => textInput?.start(model, point),
    setTool: tool => send(Message.SetTool({ tool })),
    toggleTool: tool => send(Message.ToggleTool({ tool })),
    create: (model, action, zoom) => send(Message.KeyboardCreate({ accepted: acceptedWrites.stageAction(model, action, zoom) })),
    deleteSelection: model => surface.deleteSelection(model),
    duplicateSelection: model => surface.duplicateSelection(model),
    move: (model, id, dx, dy) => {
      if (!editor || !viewport) return false;
      const accepted = acceptedWrites.stageMove(model, id, dx, dy, viewport.zoom);
      send(Message.KeyboardMove({ accepted, id, dx, dy }));
      return true;
    },
  });
  laserInput = attachBoardLaserInput(canvas, () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && !!projection && canUseLaser(projection) && projection.tool === 'laser', clearPointer);
  offPresence = attachBoardPresenceInput(canvas, {
    active: () => live && !preparingMode && handoffId === null && !closed && !signal.aborted && !fonts.isPending() && projection?.status === 'ready',
    viewport: () => viewport,
    publish: pointer => publisher?.publish(drawing.pointer(pointer, !!laserInput?.active())),
  });
  imageInput = attachBoardImageInput(canvas, signal, {
    editable: () => !!projection && canStartEdit(projection) && live && !preparingMode && !textInput?.active() && !acceptedWrites.hasImage() && handoffId === null && !!room && !closed && !signal.aborted,
    viewport: () => viewport,
    started: token => send(Message.ImageStarted({ token })),
    ready: token => {
      const image = imageInput?.take(token);
      if (!image || !projection) { send(Message.ImageFinished({ token, ok: false, canUndo: false, canRedo: false })); return; }
      acceptedWrites.stageImages(token, image, projection);
      send(Message.ImageReady({ token }));
    },
    failed: (token, reason) => send(token === null ? Message.ActionFailed({ reason })
      : Message.ImageFinished({ token, ok: false, canUndo: false, canRedo: false, reason })),
  });
  try {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    const handoff = (id: string) => {
      handoffId = id;
      drawing.withdraw();
      reactions.withdraw();
      downloads.cancel();
      textInput?.finish();
      input?.cancel();
      clearPointer();
      cancelImage();
      editor?.setLive(false);
      send(Message.PageHandoff({ id }));
    };
    const startRoom = (pageId: string) => {
      if (closed || signal.aborted) return;
      closeRoom = openBoardRoom({
        pageId, collabUrl: `${protocol}://${location.host}/collab`,
        getIdentity: () => options.identity, getSpace: () => options.space,
        onReady: session => {
          if (closed || signal.aborted) return;
          try {
            room = session;
            publisher = throttledPointerPublisher(session);
            editor = createBoardEditor(session, metrics, idleMetrics, model => {
              if (!canEdit(model) || (projection && projection.tool !== model.tool) ||
                  (projection?.gesture && projection.gesture.pointerId !== model.gesture?.pointerId)) input?.cancel();
              if (projection?.tool === 'laser' && (model.tool !== 'laser' || model.mode !== projection.mode)) clearPointer();
              projection = model;
              if (model.status !== 'ready' || model.mode !== 'edit' || model.page?.permission !== 'edit') cancelImage();
              schedule();
            });
            editor.setLive(live && handoffId === null);
            if (projection) editor.perform({ _tag: 'Project' }, projection);
            synced = session.startedLocal === true || session.provider.synced;
            unobserve = observeBoardRoom(session, {
              current: () => !closed && !signal.aborted && room === session, synced: () => synced,
              sync: value => { if (value) synced = true; }, scene: () => { sceneVersion += 1; drawing.sceneChanged(); },
              schedule, send, failed: notifyFailure,
            });
            queueMicrotask(() => {
              if (closed || signal.aborted || room !== session) return;
              const provider = session.provider;
              send(Message.ConnectionChanged({ connection: provider.wsconnected ? 'connected' : provider.wsconnecting ? 'connecting' : 'offline' }));
            });
            schedule();
          } catch {
            notifyFailure();
          }
        },
      });
    };
    const starter = createBoardRoomStart({ pageId: options.pageId, space: options.space, signal,
      stopped: () => closed, handoff, startRoom, fail: notifyFailure });
    stopStart = starter.close;
    starter.open();
  } catch {
    notifyFailure();
    stop();
  }
  return surface;
}
