import type { HtmlBuilder } from 'foldkit/html';
import type { TFunction } from 'i18next';
import { BOARD_TOOL_SHORTCUTS } from '../../../diagrams/boardToolShortcuts';
import type { createBoardHelpMount } from './boardHelpMount';
import type { Message } from './message';

export function boardHelp(h: HtmlBuilder<Message>, t: TFunction, editing: boolean,
  mount: ReturnType<ReturnType<typeof createBoardHelpMount>>) {
  const tool = (name: keyof typeof BOARD_TOOL_SHORTCUTS) => ({
    label: String(t(`routes.nativeBoard.${name}`)), keys: BOARD_TOOL_SHORTCUTS[name].split(' ').join(' / '),
  });

  const shortcuts = [
    tool('laser'),
    { label: String(t('routes.nativeBoard.help.pan')), keys: String(t('routes.nativeBoard.help.panKeys')) },
    ...(editing ? [
      ...(['select', 'hand', 'eraser', 'rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'freedraw', 'text', 'frame'] as const).map(tool),
      { label: String(t('routes.nativeBoard.delete')), keys: 'Delete / Backspace' },
      { label: String(t('routes.nativeBoard.duplicate')), keys: 'Ctrl+D / ⌘+D' },
      { label: String(t('routes.nativeBoard.undo')), keys: 'Ctrl+Z / ⌘+Z' },
      { label: String(t('routes.nativeBoard.redo')), keys: 'Ctrl+Y / ⌘+Y / Ctrl+Shift+Z / ⌘+Shift+Z' },
      { label: String(t('routes.nativeBoard.help.move')), keys: '← ↑ ↓ → / Shift+← ↑ ↓ →' },
      { label: String(t('routes.nativeBoard.help.create')), keys: 'Enter' },
      { label: String(t('routes.nativeBoard.help.cancel')), keys: 'Escape' },
      { label: String(t('routes.nativeBoard.help.finishText')), keys: 'Escape / Ctrl+Enter / ⌘+Enter' },
    ] : []),
    { label: String(t('routes.nativeBoard.help.open')), keys: '?' },
  ];

  return h.details([h.Key('board-help'), h.DataAttribute('board-help', ''), h.OnMount(mount),
    h.Class('border-b border-border px-4 py-2 text-sm')], [
    h.summary([h.Class('cursor-pointer')], [String(t('routes.nativeBoard.help.title'))]),
    h.div([h.Class('max-h-[min(18rem,35vh)] overflow-y-auto py-2')], [
      h.div([h.Class('flex flex-wrap items-center gap-4')], [
        h.a([h.Href('https://docs.excalidraw.com'), h.Attribute('target', '_blank'),
          h.Attribute('rel', 'noopener noreferrer'), h.Class('underline underline-offset-2')], [String(t('routes.nativeBoard.help.documentation'))]),
        h.button([h.Type('button'), h.DataAttribute('board-help-report', ''), h.Class('underline underline-offset-2')],
          [String(t('feedback.reportCrash'))]),
      ]),
      h.p([h.Class('mt-2 font-medium')], [String(t('routes.nativeBoard.help.shortcuts'))]),
      h.ul([h.Class('grid gap-x-6 sm:grid-cols-2')], shortcuts.map(item => h.li([h.Class('flex justify-between gap-4 py-0.5')], [
        h.span([], [item.label]), h.kbd([h.Class('text-right text-muted')], [item.keys]),
      ]))),
    ]),
  ]);
}
