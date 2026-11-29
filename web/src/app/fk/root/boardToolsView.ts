import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { BOARD_TOOL_SHORTCUTS } from '../../../diagrams/boardToolShortcuts';
import { Message as BoardMessage, type Model as BoardModel } from '../../../diagrams/native/model';
import type { createBoardDeleteMount } from './boardDeleteMount';
import type { createBoardDuplicateMount } from './boardDuplicateMount';
import type { Message } from './message';

export function boardTools(h: HtmlBuilder<Message>, board: BoardModel, send: (message: BoardMessage) => Message, t: TFunction,
  remove: ReturnType<ReturnType<typeof createBoardDeleteMount>>,
  duplicate: ReturnType<ReturnType<typeof createBoardDuplicateMount>>) {
  return h.div([h.Class('flex items-center gap-1 overflow-x-auto border-b border-border px-4 py-2 text-sm'),
    h.Attribute('role', 'toolbar'), h.AriaLabel(String(t('routes.nativeBoard.tools')))], [
    ...(['select', 'hand', 'eraser', 'rectangle', 'diamond', 'ellipse', 'line', 'arrow', 'freedraw', 'text', 'frame'] as const).map(tool => h.button([
      h.Type('button'), h.OnClick(send(BoardMessage.SetTool({ tool }))), h.AriaPressed(String(board.tool === tool)),
      h.Attribute('aria-keyshortcuts', BOARD_TOOL_SHORTCUTS[tool]),
      h.Class('rounded px-2 py-1 aria-pressed:bg-accent aria-pressed:text-accent-foreground'),
    ], [String(t(`routes.nativeBoard.${tool}`))])),
    h.button([h.Type('button'), h.Disabled(!board.selected || !!board.gesture || !!board.imageJob || !!board.textJob),
      h.OnMount(remove), h.Class('rounded px-2 py-1 disabled:opacity-50')], [String(t('routes.nativeBoard.delete'))]),
    h.button([h.Type('button'), h.Disabled(!board.selected || !!board.gesture || !!board.imageJob || !!board.textJob),
      h.Attribute('aria-keyshortcuts', 'Control+D Meta+D'), h.OnMount(duplicate),
      h.Class('rounded px-2 py-1 disabled:opacity-50')], [String(t('routes.nativeBoard.duplicate'))]),
    h.button([h.Type('button'), h.Disabled(!board.canUndo || !!board.gesture || !!board.pendingEdits.length || !!board.textJob), h.OnClick(send(BoardMessage.Undo())),
      h.Class('rounded px-2 py-1 disabled:opacity-50')], [String(t('routes.nativeBoard.undo'))]),
    h.button([h.Type('button'), h.Disabled(!board.canRedo || !!board.gesture || !!board.pendingEdits.length || !!board.textJob), h.OnClick(send(BoardMessage.Redo())),
      h.Class('rounded px-2 py-1 disabled:opacity-50')], [String(t('routes.nativeBoard.redo'))]),
  ]);
}
