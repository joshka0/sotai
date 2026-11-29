import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import type { Message } from './message';

export function boardHint(h: HtmlBuilder<Message>, t: TFunction) {
  return h.p([h.DataAttribute('board-new-hint', ''), h.Class('pointer-events-none px-4 py-1 text-right text-xs text-muted')],
    [String(t('routes.nativeBoard.newBoardHint'))]);
}
