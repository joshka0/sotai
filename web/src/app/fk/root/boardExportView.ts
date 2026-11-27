import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { canSnapshot, Message as BoardMessage, type Model as BoardModel } from '../../../diagrams/native/model';
import type { Message } from './message';

export function exportButtons(h: HtmlBuilder<Message>, board: BoardModel, send: (message: BoardMessage) => Message, t: TFunction) {
  return h.div([h.Class('flex items-center gap-1')], [
    h.div([h.Class('flex shrink-0 items-center gap-1'), h.Attribute('role', 'group'),
      h.AriaLabel(String(t('routes.nativeBoard.camera.label')))], [
      ...(['zoomOut', 'resetZoom', 'zoomIn', 'fit'] as const).map(operation => h.button([
        h.Type('button'), h.Disabled(board.fontsPending || !!board.gesture || board.cameraZoom === null),
        h.AriaLabel(String(t(`routes.nativeBoard.camera.${operation}`))), h.OnClick(send(BoardMessage.CameraRequested({ operation }))),
        h.Class('rounded px-2 py-1 disabled:opacity-50'),
      ], [operation === 'zoomOut' ? '−' : operation === 'zoomIn' ? '+' : operation === 'resetZoom'
        ? `${Math.round((board.cameraZoom ?? 1) * 100)}%` : String(t('routes.nativeBoard.camera.fit'))])),
    ]),
    board.mode === 'edit' && board.page?.permission === 'edit' ? h.button([h.Type('button'),
      h.Disabled(board.fontsPending || !!board.imageJob || !!board.textJob), h.OnClick(send(BoardMessage.ImagePickerRequested())),
      h.Class('rounded px-2 py-1 disabled:opacity-50')], [String(t('routes.nativeBoard.image.pick'))]) : null,
    ...(['svg', 'png', 'excalidraw'] as const).map(format => h.button([
      h.Type('button'), h.Disabled(!canSnapshot(board) || !!board.exportPending),
      h.OnClick(send(BoardMessage.ExportRequested({ format }))), h.Class('rounded px-2 py-1 disabled:opacity-50'),
    ], [String(t(`routes.nativeBoard.export.${format}`))])),
    board.exportPending ? h.span([h.Attribute('role', 'status')], [String(t('routes.nativeBoard.export.pending'))]) : null,
    board.imageJob ? h.span([h.Attribute('role', 'status')], [String(t('routes.nativeBoard.image.pending'))]) : null,
    h.span([h.Attribute('role', 'status'), h.DataAttribute('board-connection', board.connection),
      h.Class('shrink-0 px-2 text-muted')], [String(t(`routes.nativeBoard.connection.${board.connection}`))]),
  ]);
}
