// Spike (malleable UI): the agent host's panel, a row of its own under the screen's content (never over a control): the last notice, and
// "Undo the agent's changes" while the agent has changed something Cmd-Z can put back. With the surface on it is always drawn,
// with "No agent changes yet" when there is nothing to show, and the header chip opens its details: what the agent can do
// here now (JOS-39). The guided tour draws from the root (`fk/root/tourPanel.ts`, ADR 0050). Announcements go through the
// shared live region (`Announce`), so nothing here is a live region itself.
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { type Translate } from '../../errorText';
import { type Notice } from './host.pure';
import { firstSentence, outlineCss, type Marks } from './cue.pure';

/** The id of the details region that the header chip controls. */
export const DETAILS_ID = 'sotai-agent-panel-details';

export type HostViewInput<M> = Readonly<{
  /** The newest notice of any screen. */
  notice: Notice | null;
  /** How many agent steps Cmd-Alt-Z would undo, over all screens. */
  agentSteps: number;
  /** The tools the page agent lists now (`tools()`): the details list them and the chip outlines their controls. */
  tools: ReadonlyArray<Readonly<{ name: string; description: string }>>;
  detailsOpen: boolean;
  /** The drawn controls the agent may drive now: outlined while the chip is hovered or focused. */
  outline: Marks;
  t: Translate;
  onUndoAgent: M;
}>;

export const hostView = <M>(h: HtmlBuilder<M>, input: HostViewInput<M>): Html => {
  const { t, notice, agentSteps, tools } = input;

  const undoButton = agentSteps
    ? h.button(
        [
          h.Type('button'),
          h.DataAttribute('agent-action', 'undoAgent'),
          h.OnClick(input.onUndoAgent),
          h.Class('shrink-0 text-xs text-accent underline-offset-2 hover:underline'),
        ],
        [t('agentSurface.undo.agentButton', { count: agentSteps })],
      )
    : null;

  const noticeRow =
    notice || agentSteps
      ? h.div([h.Key('agent-notice'), h.Class('flex items-center gap-2 text-sm')], [
          h.p([h.Id('sotai-agent-notice'), h.Class('min-w-0 flex-1')], [notice ? t(notice.key, notice.values) : '']),
          undoButton,
        ])
      : h.p([h.Key('agent-empty'), h.Id('sotai-agent-empty'), h.Class('text-sm text-muted')], [t('agentSurface.cue.empty')]);

  const details = input.detailsOpen
    ? h.div([h.Key('agent-details'), h.Id(DETAILS_ID), h.Class('flex flex-col gap-1 text-sm')], [
        h.p([h.Class('text-muted')], [t('agentSurface.cue.toolCount', { count: tools.length })]),
        h.ul([h.Class('flex max-h-48 flex-col gap-0.5 overflow-y-auto')], tools.map(tool => h.li([h.Key(tool.name), h.DataAttribute('agent-tool', tool.name), h.Class('flex gap-2')], [
          h.code([h.Class('shrink-0 text-xs')], [tool.name]),
          h.span([h.Class('min-w-0 text-muted')], [firstSentence(tool.description)]),
        ]))),
      ])
    : null;

  const outline = outlineCss(input.outline);

  return h.div([h.Key('agent-panel'), h.Id('sotai-agent-panel'), h.Class('flex shrink-0 flex-col gap-2 border-t border-border px-4 py-2')], [
    outline ? h.style([h.Key('agent-outline')], [outline]) : null,
    noticeRow,
    details,
  ]);
};
