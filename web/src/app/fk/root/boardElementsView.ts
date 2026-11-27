import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { canStartEdit, Message as BoardMessage, type Model as BoardModel } from '../../../diagrams/native/model';
import type { createBoardConnectMount } from './boardConnectMount';
import type { createBoardLinkMount } from './boardLinkMount';
import type { Message } from './message';

export function elementListButton(h: HtmlBuilder<Message>, board: BoardModel, send: (message: BoardMessage) => Message, t: TFunction) {
  return h.button([h.Type('button'), h.AriaExpanded(board.elementListOpen), h.OnClick(send(BoardMessage.ToggleElementList())),
    h.Class('rounded px-2 py-1')], [String(t('routes.nativeBoard.elements.label'))]);
}

export function elementListPanel(h: HtmlBuilder<Message>, board: BoardModel, send: (message: BoardMessage) => Message, t: TFunction,
  connect: (target: string | null, focus: boolean) => ReturnType<ReturnType<typeof createBoardConnectMount>>,
  openLink: (id: string, href: string) => ReturnType<ReturnType<typeof createBoardLinkMount>>) {
  if (!board.elementListOpen) return null;
  const busy = !!board.gesture || !!board.pendingEdits.length || !!board.imageJob || !!board.textJob || !!board.modeRequest;
  const editable = canStartEdit(board) && !busy;
  const candidates = board.elements.filter(element => element.connectable && element.id !== board.connectionFrom);
  const first = board.connectionFrom ? candidates[0]?.id : null;

  return h.div([h.Class('max-h-56 overflow-y-auto border-b border-border p-2 text-sm'), h.Attribute('role', 'region'),
    h.AriaLabel(String(t('routes.nativeBoard.elements.label')))], [
    board.connectionFrom ? h.button([h.Type('button'), h.OnMount(connect(null, !first)), h.Class('rounded px-2 py-1 underline')],
      [String(t('routes.nativeBoard.elements.cancelConnection'))]) : null,
    board.elements.length ? h.ul([], board.elements.map((element, index) => {
      const kind = String(t(`routes.nativeBoard.elements.kinds.${element.kind}`, { defaultValue: t('routes.nativeBoard.elements.kinds.other') }));
      const label = element.label ? `${kind}: ${element.label}` : kind;
      const named = `${label} (${index + 1})`;

      return h.li([h.Key(element.id), h.DataAttribute('board-element', element.id)], [h.button([h.Type('button'), h.Disabled(busy || element.locked), h.AriaPressed(String(board.selected === element.id)),
        h.OnClick(send(BoardMessage.SelectElement({ id: element.id }))),
        h.Class('block w-full rounded px-2 py-1 text-left aria-pressed:bg-accent aria-pressed:text-accent-foreground disabled:opacity-50')],
      [label, element.locked ? ` (${String(t('routes.nativeBoard.elements.locked'))})` : '']),
      element.link ? h.button([h.Key(element.link), h.Type('button'), h.OnMount(openLink(element.id, element.link)), h.Class('rounded px-2 py-1 underline')],
        [String(t('routes.nativeBoard.elements.openLink', { name: named }))]) : null,
      editable && board.connectionFrom && element.id !== board.connectionFrom && element.connectable
        ? h.button([h.Type('button'), h.OnMount(connect(element.id, element.id === first)), h.Class('rounded px-2 py-1 underline')],
          [String(t('routes.nativeBoard.elements.connectTo', { name: named }))])
        : editable && !board.connectionFrom && board.selected === element.id && element.connectable &&
          board.elements.some(other => other.id !== element.id && other.connectable)
          ? h.button([h.Type('button'), h.OnClick(send(BoardMessage.StartConnection({ id: element.id }))), h.Class('rounded px-2 py-1 underline')],
            [String(t('routes.nativeBoard.elements.connect'))]) : null]);
    })) : h.p([], [String(t('routes.nativeBoard.elements.empty'))]),
  ]);
}
