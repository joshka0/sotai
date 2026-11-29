import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { STICKY_NOTE_COLORS } from '../../../diagrams/boardStickyPalette';
import type { Model as BoardModel } from '../../../diagrams/native/model';
import type { createBoardStickyMount } from './boardStickyMount';
import type { Message } from './message';

export function stickyPalette(h: HtmlBuilder<Message>, board: BoardModel, t: TFunction,
  mount: (color: string) => ReturnType<ReturnType<typeof createBoardStickyMount>>) {
  const disabled = !!board.gesture || !!board.imageJob || !!board.textJob || !!board.modeRequest;

  return h.div([h.Attribute('role', 'toolbar'), h.AriaLabel(String(t('routes.nativeBoard.sticky.label'))),
    h.Class('flex items-center gap-1 border-b border-border px-4 py-2')], STICKY_NOTE_COLORS.map(color => {
    const label = String(t(`routes.nativeBoard.sticky.${color.id}`));

    return h.button([h.Key(color.id), h.Type('button'), h.Disabled(disabled), h.AriaLabel(label), h.Attribute('title', label),
      h.Attribute('draggable', 'true'), h.Attribute('style', `background-color:${color.value}`), h.OnMount(mount(color.id)),
      h.Class('h-5 w-5 shrink-0 rounded border border-border disabled:opacity-50')], []);
  }));
}
