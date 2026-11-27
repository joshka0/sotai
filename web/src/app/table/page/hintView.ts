import { type Attribute, type Html } from 'foldkit/html';
import { Message } from './message';
import { type Model } from './model';
import { HintEvents } from './panelEvents';
import { type H } from './viewTypes';

export const hintId = (model: Pick<Model, 'key'>, hint: string): string => `native-table-${model.key}-hint-${hint}`;

/** Opens the tooltip on hover and on keyboard focus of the element or anything inside it. */
export const hintTrigger = (h: H, model: Model, hint: string): ReadonlyArray<Attribute<Message>> => [
  h.OnMouseEnter(Message.ShownHint({ hint })), h.OnMouseLeave(Message.HidHint()),
  h.OnFocusEnter(Message.ShownHint({ hint })), h.OnFocusLeave(Message.HidHint()),
  ...(model.hint === hint ? [h.AriaDescribedBy(hintId(model, hint))] : []),
];

export const tooltip = (h: H, model: Model, config: Readonly<{ hint: string; anchorId: string; wide?: boolean; content: ReadonlyArray<Html | string> }>): Html | null =>
  model.hint !== config.hint ? null : h.div([
    h.Key(`hint-${config.hint}`), h.Id(hintId(model, config.hint)), h.Role('tooltip'), h.Style({ visibility: 'hidden' }),
    h.Class(`pointer-events-none absolute z-[70] rounded-lg border border-border bg-surface px-3 py-2 text-xs leading-relaxed whitespace-pre-line text-foreground shadow-lg ${config.wide ? 'max-w-sm' : 'max-w-xs'}`),
    h.OnMount(HintEvents({ anchorId: config.anchorId })),
  ], config.content);
