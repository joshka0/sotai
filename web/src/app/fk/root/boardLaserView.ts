import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { canUseLaser, Message as BoardMessage, type Model as BoardModel } from '../../../diagrams/native/model';
import type { Message } from './message';

export function laserButton(h: HtmlBuilder<Message>, board: BoardModel, send: (message: BoardMessage) => Message, t: TFunction) {
  return h.button([h.Type('button'), h.Disabled(!canUseLaser(board)),
    h.OnClick(send(BoardMessage.ToggleTool({ tool: 'laser' }))), h.AriaPressed(String(board.tool === 'laser')),
    h.Attribute('aria-keyshortcuts', 'K'),
    h.Class('rounded px-2 py-1 disabled:opacity-50 aria-pressed:bg-accent aria-pressed:text-accent-foreground'),
  ], [String(t('routes.nativeBoard.laser'))]);
}
