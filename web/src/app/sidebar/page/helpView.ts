import { type Html } from 'foldkit/html';
import { Message } from './message';
import { type Model } from './model';
import { type H, type T } from './viewTypes';

/** The editor commands, owner-specified verbatim: the trigger's key, then the description's key. The table merge and metadata syntax is left out on purpose: it is file format, done with the mouse in the table. */
const SHORTCUT_KEYS: ReadonlyArray<readonly [trigger: string, description: string]> = [
  ['help.shortcuts.slash.trigger', 'help.shortcuts.slash.desc'],
  ['help.shortcuts.pageLink.trigger', 'help.shortcuts.pageLink.desc'],
  ['help.shortcuts.emojiPicker.trigger', 'help.shortcuts.emojiPicker.desc'],
  ['help.shortcuts.emojiName.trigger', 'help.shortcuts.emojiName.desc'],
  ['help.shortcuts.quickSwitcher.trigger', 'help.shortcuts.quickSwitcher.desc'],
  ['help.shortcuts.pageSearch.trigger', 'help.shortcuts.pageSearch.desc'],
  ['help.shortcuts.sidebarToggle.trigger', 'help.shortcuts.sidebarToggle.desc'],
  ['help.shortcuts.dragDrop.trigger', 'help.shortcuts.dragDrop.desc'],
  ['help.shortcuts.diagram.trigger', 'help.shortcuts.diagram.desc'],
  ['help.shortcuts.toolbar.trigger', 'help.shortcuts.toolbar.desc'],
  ['help.shortcuts.taskBoard.trigger', 'help.shortcuts.taskBoard.desc'],
];

/** "Editor commands": a static list, and a link to Report a problem while error reporting is on. */
export const helpBody = (h: H, t: T, model: Model): ReadonlyArray<Html> => [
  h.dl([h.Class('flex flex-col gap-2.5')], SHORTCUT_KEYS.map(([trigger, description]) => h.div([h.Key(trigger), h.Class('grid grid-cols-[minmax(0,auto)_1fr] items-baseline gap-x-3')], [
    h.dt([h.Class('shrink-0 whitespace-nowrap rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-foreground')], [t(trigger)]),
    h.dd([h.Class('text-sm text-muted')], [t(description)]),
  ]))),
  ...(model.context.errorReporting ? [h.button([
    h.Type('button'), h.OnClick(Message.OpenedReport()), h.Class('mt-4 text-xs text-muted underline underline-offset-2 hover:text-foreground'),
  ], [t('auth.userMenu.reportProblem')])] : []),
];
