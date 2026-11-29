import { Schema } from 'effect';
import { defineTaggedUnion } from 'foldkit/schema';
import { settleMode } from './modeState';
import { updateCompletion } from './updateCompletion';

export const PageInfo = Schema.Struct({
  id: Schema.String, title: Schema.String, path: Schema.String, icon: Schema.NullOr(Schema.String),
  source: Schema.Literals(['local', 'server']), permission: Schema.Literals(['edit', 'view', 'unavailable', 'checking']),
});

export const Tool = Schema.Literals(['select', 'hand', 'eraser', 'laser', 'rectangle', 'diamond', 'ellipse', 'line', 'arrow', 'freedraw', 'text', 'frame']);

export const ShapeTool = Schema.Literals(['rectangle', 'diamond', 'ellipse']);

export const LinearTool = Schema.Literals(['line', 'arrow']);

export const CameraOperation = Schema.Literals(['zoomIn', 'zoomOut', 'resetZoom', 'fit']);

export const ExportFormat = Schema.Literals(['svg', 'png', 'excalidraw']);

export const ImageJob = Schema.Struct({ token: Schema.Number, phase: Schema.Literals(['reading', 'ready']), after: Schema.NullOr(Schema.Literals(['view', 'edit'])) });

const Mode = Schema.Literals(['view', 'edit']);

const ModeRequest = Schema.Struct({ sequence: Schema.Number, mode: Mode, prepared: Schema.Boolean });

export const ImageFailure = Schema.Literals(['imageFailed', 'imageTooLarge', 'imageBusy']);

export const Point = Schema.Struct({ x: Schema.Number, y: Schema.Number });

export const StrokeSample = Schema.Struct({ x: Schema.Number, y: Schema.Number, pressure: Schema.Number });

export const ElementEntry = Schema.Struct({ id: Schema.String, kind: Schema.String, label: Schema.NullOr(Schema.String), locked: Schema.Boolean, connectable: Schema.Boolean, link: Schema.optional(Schema.String) });

export const Gesture = Schema.Struct({
  pointerId: Schema.Number, start: Point, current: Point, target: Schema.NullOr(Schema.String),
});

export const Model = Schema.Struct({
  pageId: Schema.String,
  space: Schema.String,
  attempt: Schema.Number,
  permissionAttempt: Schema.Number,
  status: Schema.Literals(['loadingPage', 'loadingScene', 'ready', 'failed']),
  connection: Schema.Literals(['connecting', 'connected', 'offline']),
  newBoardHint: Schema.NullOr(Schema.Boolean),
  page: Schema.NullOr(PageInfo),
  mode: Mode,
  modeSequence: Schema.Number,
  modeRequest: Schema.NullOr(ModeRequest),
  tool: Tool,
  previousTool: Schema.NullOr(Tool),
  selected: Schema.NullOr(Schema.String),
  connectionFrom: Schema.NullOr(Schema.String),
  elements: Schema.Array(ElementEntry),
  elementListOpen: Schema.Boolean,
  gesture: Schema.NullOr(Gesture),
  cameraZoom: Schema.NullOr(Schema.Number),
  fontsPending: Schema.Boolean,
  exportAttempt: Schema.Number,
  exportPending: Schema.NullOr(ExportFormat),
  missingGlyphs: Schema.Array(Schema.String),
  imageJob: Schema.NullOr(ImageJob),
  textJob: Schema.NullOr(Schema.Struct({ token: Schema.Number, phase: Schema.Literals(['editing', 'saving', 'failed']) })),
  imagePickerAttempt: Schema.Number,
  editSequence: Schema.Number,
  pendingEdits: Schema.Array(Schema.Number),
  historyRevision: Schema.Number,
  canUndo: Schema.Boolean,
  canRedo: Schema.Boolean,
  notice: Schema.NullOr(Schema.Literals(['conflict', 'unsupported', 'failed', 'linkNotFound', 'exportFailed', 'missingGlyphs', 'imageFailed', 'imageTooLarge', 'imageBusy'])),
  noticeAccepted: Schema.optional(Schema.Number),
});

export type Model = typeof Model.Type;

export const Message = defineTaggedUnion({
  PageLoaded: { page: PageInfo },
  SceneReady: {},
  InitialScene: { empty: Schema.Boolean },
  SceneEdited: {},
  ConnectionChanged: { connection: Schema.Literals(['connecting', 'connected', 'offline']) },
  FontsLoading: {},
  FontsReady: {},
  ElementsChanged: { elements: Schema.Array(ElementEntry) },
  ToggleElementList: {},
  SelectElement: { id: Schema.String },
  StartConnection: { id: Schema.String },
  CancelConnection: {},
  ConnectionRequested: { accepted: Schema.Number },
  ExportRequested: { format: ExportFormat },
  ExportFinished: { attempt: Schema.Number, ok: Schema.Boolean, missing: Schema.optional(Schema.Array(Schema.String)) },
  TextStarted: { token: Schema.Number },
  TextReady: { token: Schema.Number, accepted: Schema.Number },
  TextCancelled: { token: Schema.Number },
  TextFailed: { token: Schema.Number },
  TextFinished: { token: Schema.Number, ok: Schema.Boolean, canUndo: Schema.Boolean, canRedo: Schema.Boolean,
    historyRevision: Schema.optional(Schema.Number) },
  ImagePickerRequested: {},
  ImageStarted: { token: Schema.Number },
  ImageReady: { token: Schema.Number },
  ImageFinished: { token: Schema.Number, ok: Schema.Boolean, canUndo: Schema.Boolean, canRedo: Schema.Boolean, reason: Schema.optional(ImageFailure),
    historyRevision: Schema.optional(Schema.Number) },
  Failed: {},
  Retry: {},
  RetryPermission: {},
  PageHandoff: { id: Schema.String },
  PermissionChanged: { id: Schema.String, attempt: Schema.Number, permission: Schema.Literals(['edit', 'view', 'unavailable']) },
  SetMode: { mode: Mode },
  ModePrepared: { sequence: Schema.Number },
  EditFinished: { id: Schema.Number, ok: Schema.Boolean, canUndo: Schema.Boolean, canRedo: Schema.Boolean,
    skipped: Schema.Number, reason: Schema.Literals(['unsupported', 'failed']), historyRevision: Schema.optional(Schema.Number),
    selected: Schema.optional(Schema.String), selectionSource: Schema.optional(Schema.String), accepted: Schema.optional(Schema.Number) },
  SetTool: { tool: Tool },
  ToggleTool: { tool: Schema.Literals(['hand', 'eraser', 'laser']) },
  CameraRequested: { operation: CameraOperation },
  CameraChanged: { zoom: Schema.Number },
  FocusResult: { search: Schema.String, status: Schema.Literals(['focused', 'missing', 'failed']) },
  PointerDown: { pointerId: Schema.Number, point: Point, hit: Schema.NullOr(Schema.String) },
  PointerMove: { pointerId: Schema.Number, point: Point },
  PointerUp: { pointerId: Schema.Number, point: Point, accepted: Schema.optional(Schema.Number) },
  PointerCancel: { pointerId: Schema.Number },
  KeyboardMove: { accepted: Schema.Number, id: Schema.String, dx: Schema.Number, dy: Schema.Number },
  KeyboardCreate: { accepted: Schema.Number },
  StickyRequested: { accepted: Schema.Number },
  DeleteSelected: { accepted: Schema.Number, id: Schema.String },
  DuplicateSelected: { accepted: Schema.Number, id: Schema.String },
  ReactionRequested: { accepted: Schema.Number },
  Undo: {},
  Redo: {},
  HistoryChanged: { canUndo: Schema.Boolean, canRedo: Schema.Boolean, skipped: Schema.Number, historyRevision: Schema.Number },
  ActionFailed: { reason: Schema.Literals(['unsupported', 'failed', 'imageFailed', 'imageTooLarge', 'imageBusy']) },
});

export type Message = typeof Message.Type;

export const CanvasAction = defineTaggedUnion({
  Project: {},
  PrepareMode: {},
  CommitInput: { pointerId: Schema.Number },
  CommitText: { token: Schema.Number },
  Export: { format: ExportFormat, attempt: Schema.Number },
  OpenImagePicker: { attempt: Schema.Number },
  InsertImages: { token: Schema.Number },
  Create: { shape: ShapeTool, start: Point, end: Point },
  CreateFrame: { start: Point, end: Point },
  CreateSticky: { color: Schema.String, center: Point },
  CreateLinear: { tool: LinearTool, start: Point, end: Point },
  CreateFreeDraw: { samples: Schema.Array(StrokeSample), simulatePressure: Schema.Boolean },
  CreateText: { point: Point, text: Schema.String },
  MakeHeading: { id: Schema.String },
  Camera: { operation: CameraOperation },
  FocusElement: { id: Schema.String, search: Schema.String },
  Move: { id: Schema.String, dx: Schema.Number, dy: Schema.Number, pointer: Schema.optional(Point) },
  Delete: { id: Schema.String },
  Erase: { ids: Schema.Array(Schema.String) },
  Duplicate: { id: Schema.String },
  Reaction: { id: Schema.String, emoji: Schema.String, userId: Schema.String, active: Schema.Boolean },
  Connect: { from: Schema.String, to: Schema.String },
  Undo: {},
  Redo: {},
});

export type CanvasAction = typeof CanvasAction.Type;

export function init(pageId: string, space: string, mode: typeof Mode.Type = 'view'): Model {
  return { pageId, space, attempt: 1, permissionAttempt: 0, status: 'loadingPage', connection: 'connecting', newBoardHint: null, page: null, mode, modeSequence: 0, modeRequest: null, tool: 'select', previousTool: null,
    selected: null, connectionFrom: null, elements: [], elementListOpen: false, gesture: null, cameraZoom: null, fontsPending: false, exportAttempt: 0, exportPending: null, missingGlyphs: [], imageJob: null, textJob: null, imagePickerAttempt: 0,
    editSequence: 0, pendingEdits: [], historyRevision: 0, canUndo: false, canRedo: false, notice: null };
}

export function canEdit(model: Model): boolean {
  return model.status === 'ready' && !model.fontsPending && model.page?.permission === 'edit' && model.mode === 'edit';
}

export function canStartEdit(model: Model): boolean {
  return canEdit(model) && model.modeRequest === null && model.textJob === null;
}

export function canUseLaser(model: Model): boolean {
  return model.status === 'ready' && !model.fontsPending && !!model.page && model.page.permission !== 'checking' &&
    !model.modeRequest && !model.gesture && !model.imageJob && !model.textJob;
}

export function canSnapshot(model: Model): boolean {
  return model.status === 'ready' && !model.fontsPending && !!model.page && !model.gesture &&
    !model.pendingEdits.length && !model.imageJob && !model.textJob && !model.modeRequest;
}

function validPoint(point: typeof Point.Type): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function update(model: Model, message: Message): Model {
  switch (message._tag) {
    case 'PageLoaded': return model.status === 'loadingPage'
      ? { ...model, page: message.page, status: 'loadingScene', mode: message.page.permission === 'edit' ? model.mode : 'view' } : model;
    case 'SceneReady': return model.status === 'loadingScene' ? { ...model, status: 'ready' } : model;
    case 'InitialScene': return model.newBoardHint === null ? { ...model, newBoardHint: message.empty } : model;
    case 'SceneEdited': return model.newBoardHint !== false ? { ...model, newBoardHint: false } : model;
    case 'ConnectionChanged': return model.connection === message.connection ? model : { ...model, connection: message.connection };
    case 'FontsLoading': return model.fontsPending ? model : { ...model, fontsPending: true, gesture: null };
    case 'FontsReady': return model.fontsPending ? { ...model, fontsPending: false } : model;
    case 'ElementsChanged':
      return { ...model, elements: message.elements,
        selected: model.selected && message.elements.some(element => element.id === model.selected) ? model.selected : null,
        connectionFrom: model.connectionFrom && message.elements.some(element => element.id === model.connectionFrom && element.connectable)
          ? model.connectionFrom : null };
    case 'ToggleElementList':
      return model.status === 'ready' ? { ...model, elementListOpen: !model.elementListOpen, connectionFrom: null } : model;
    case 'SelectElement':
      return model.status === 'ready' && !model.gesture && !model.pendingEdits.length && !model.imageJob && !model.textJob && !model.modeRequest &&
        model.elements.some(element => element.id === message.id && !element.locked)
        ? { ...model, tool: 'select', selected: message.id, connectionFrom: null, notice: null } : model;
    case 'StartConnection':
      return canStartEdit(model) && model.elementListOpen && !model.gesture && !model.pendingEdits.length && !model.imageJob &&
        model.selected === message.id && model.elements.some(element => element.id === message.id && element.connectable)
        ? { ...model, connectionFrom: message.id } : model;
    case 'CancelConnection': return model.connectionFrom ? { ...model, connectionFrom: null } : model;
    case 'ConnectionRequested': return model.connectionFrom ? { ...model, connectionFrom: null } : model;
    case 'ExportRequested':
      return canSnapshot(model) && !model.exportPending
        ? { ...model, exportAttempt: model.exportAttempt + 1, exportPending: message.format, missingGlyphs: [], notice: null } : model;
    case 'ExportFinished':
    case 'TextFinished':
    case 'ImageFinished':
    case 'EditFinished':
    case 'HistoryChanged':
      return updateCompletion(model, message);
    case 'TextStarted':
      return canStartEdit(model) && !model.imageJob
        ? { ...model, textJob: { token: message.token, phase: 'editing' }, selected: null, notice: null } : model;
    case 'TextReady':
      return model.textJob?.token === message.token && model.textJob.phase !== 'saving'
        ? { ...model, textJob: { token: message.token, phase: 'saving' }, notice: null } : model;
    case 'TextCancelled':
      return model.textJob?.token === message.token ? settleMode({ ...model, textJob: null }) : model;
    case 'TextFailed':
      return model.textJob?.token === message.token
        ? { ...model, textJob: { token: message.token, phase: 'failed' }, notice: 'failed' } : model;
    case 'ImagePickerRequested':
      return canStartEdit(model) && !model.imageJob ? { ...model, imagePickerAttempt: model.imagePickerAttempt + 1, notice: null } : model;
    case 'ImageStarted':
      return canEdit(model) && !model.imageJob ? { ...model, imageJob: { token: message.token, phase: 'reading', after: null }, notice: null } : model;
    case 'ImageReady':
      return model.status === 'ready' && model.page?.permission === 'edit' && model.mode === 'edit' &&
        model.imageJob?.token === message.token && model.imageJob.phase === 'reading'
        ? { ...model, imageJob: { ...model.imageJob, phase: 'ready' } } : model;
    case 'ModePrepared':
      return model.modeRequest?.sequence === message.sequence
        ? settleMode({ ...model, gesture: null, modeRequest: { ...model.modeRequest, prepared: true } }) : model;
    case 'Failed': return model.status === 'failed' ? model : { ...model, status: 'failed', exportPending: null, imageJob: null };
    case 'Retry': return model.status === 'failed' ? { ...init(model.pageId, model.space, model.mode), attempt: model.attempt + 1 } : model;
    case 'RetryPermission':
      return model.page?.source === 'server' && model.page.permission === 'unavailable'
        ? { ...model, page: { ...model.page, permission: 'checking' }, permissionAttempt: model.permissionAttempt + 1,
          mode: 'view', gesture: null } : model;
    case 'PageHandoff':
      return model.page ? { ...model, page: { ...model.page, id: message.id, source: 'server', permission: 'checking' },
        permissionAttempt: model.permissionAttempt + 1, mode: 'view', gesture: null, selected: null, connectionFrom: null, exportPending: null, imageJob: null } : model;
    case 'PermissionChanged':
      return model.page?.source === 'server' && model.page.permission === 'checking' && model.page.id === message.id &&
        model.permissionAttempt === message.attempt
        ? { ...model, page: { ...model.page, permission: message.permission }, mode: 'view', gesture: null, connectionFrom: null } : model;
    case 'SetMode':
      if (model.status !== 'ready' || (message.mode === 'edit' && model.page?.permission !== 'edit')) return model;

      if (model.mode === 'view' && message.mode === 'edit' && !model.modeRequest && !model.pendingEdits.length && !model.imageJob && !model.textJob) {
        return { ...model, mode: 'edit', gesture: null, selected: null, connectionFrom: null, notice: null };
      }

      return { ...model, modeSequence: model.modeSequence + 1,
        modeRequest: { sequence: model.modeSequence + 1, mode: message.mode, prepared: false }, connectionFrom: null, notice: null };
    case 'SetTool': return canStartEdit(model) ? { ...model, tool: message.tool, gesture: null, connectionFrom: null, notice: null } : model;
    case 'ToggleTool': return (message.tool === 'laser' ? canUseLaser(model) : canStartEdit(model)) ? { ...model,
      tool: model.tool === message.tool ? (message.tool === 'laser' ? 'select' : model.previousTool ?? 'select') : message.tool,
      previousTool: model.tool === message.tool ? null : model.tool,
      selected: null, gesture: null, connectionFrom: null, notice: null } : model;
    case 'CameraRequested': return model;
    case 'CameraChanged':
      return Number.isFinite(message.zoom) && message.zoom >= 0.1 && message.zoom <= 30 && message.zoom !== model.cameraZoom
        ? { ...model, cameraZoom: message.zoom } : model;
    case 'FocusResult': return message.status === 'focused'
      ? model.notice === 'linkNotFound' ? { ...model, notice: null } : model
      : { ...model, notice: message.status === 'missing' ? 'linkNotFound' : 'failed' };
    case 'PointerDown': {
      if (!canEdit(model) || model.tool === 'hand' || model.textJob || model.gesture || !validPoint(message.point)) return model;
      const selected = model.tool === 'select' ? message.hit : null;

      const gesture = model.tool !== 'select' || selected
        ? { pointerId: message.pointerId, start: message.point, current: message.point, target: selected } : null;

      return { ...model, selected, gesture, connectionFrom: null, notice: null };
    }

    case 'PointerMove':
      return canEdit(model) && model.gesture?.pointerId === message.pointerId && validPoint(message.point)
        ? { ...model, gesture: { ...model.gesture, current: message.point } } : model;
    case 'PointerUp':
      return canEdit(model) && model.gesture?.pointerId === message.pointerId && validPoint(message.point)
        ? { ...model, gesture: null } : model;
    case 'PointerCancel': return model.gesture?.pointerId === message.pointerId ? { ...model, gesture: null } : model;
    case 'KeyboardMove': case 'ReactionRequested': case 'DuplicateSelected': return model;
    case 'KeyboardCreate': return { ...model, selected: null, notice: null };
    case 'StickyRequested': return canStartEdit(model) ? { ...model, tool: 'select', selected: null, connectionFrom: null, notice: null } : model;
    case 'DeleteSelected': return model.selected === message.id ? { ...model, selected: null, notice: null } : model;
    case 'Undo': case 'Redo': return canStartEdit(model) ? { ...model, notice: null } : model;
    case 'ActionFailed': return { ...model, notice: message.reason };
  }
}
