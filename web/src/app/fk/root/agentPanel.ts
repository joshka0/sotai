// Spike (malleable UI): where the root draws its agent hosts: the panel, and each screen's count of staged values.
// The guided tour draws from the root, with or without the surface (`tourPanel.ts`).
import { type Html, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { CHIP_ID } from '../agentSurface/cue.pure';
import { DETAILS_ID, hostView } from '../agentSurface/hostView';
import { panelOf, stagedCountOf, toolsNow } from './agentHost';
import { type ScreenKey } from './agentHostState';
import { Message } from './message';
import { type Model } from './model';

export const stagedCount = (model: Model, key: ScreenKey): number | null => stagedCountOf(model, key);

export const agentPanel = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  const panel = panelOf(model);

  if (!panel) return null;
  const t = i18next.getFixedT(model.locale, 'app');

  return hostView(h, {
    ...panel, tools: toolsNow(model), detailsOpen: model.agentDetails, outline: model.agentOutline, t: (key, values) => String(t(key, values)),
    onUndoAgent: Message.AgentPanel({ generation: model.auth.generation, action: 'undoAgent' }),
  });
};

/** The header chip (JOS-39): shown while this browser opted in to the agent surface; it opens the panel's details. */
export const agentChip = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  if (!model.agentSurface) return null;
  const t = i18next.getFixedT(model.locale, 'app');

  return h.button([
    h.Type('button'), h.Id(CHIP_ID), h.AriaExpanded(model.agentDetails), h.AriaControls(DETAILS_ID),
    h.OnClick(Message.AgentPanel({ generation: model.auth.generation, action: 'toggleDetails' })),
    // The marks are read again each time, so the outline follows what is drawn and admitted now.
    h.OnMouseEnter(Message.AgentPanel({ generation: model.auth.generation, action: 'readMarks' })),
    h.OnFocus(Message.AgentPanel({ generation: model.auth.generation, action: 'readMarks' })),
    h.Class('inline-flex h-8 shrink-0 items-center rounded-full border border-accent px-3 text-xs font-medium text-accent hover:bg-accent-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'),
  ], [String(t('agentSurface.cue.chip'))]);
};
