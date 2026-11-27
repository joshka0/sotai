import { Match } from 'effect';
// Spike (malleable UI): the layout messages. The rules live in `layout.pure.ts`; this file only applies them.
import { SaveLayout } from './layoutCommand';
import { arrangeSections, chooseDensity, defaultLayout, moveSection, normalizeLayout, sameLayout, showSection, type SidebarLayout } from './layout.pure';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './types';

const changed = (model: Model, layout: SidebarLayout): Result => sameLayout(layout, model.layout)
  ? { model }
  : { model: { ...model, layout }, commands: [SaveLayout({ subject: model.context.subject, json: JSON.stringify(layout) })] };

export const layoutUpdate = (model: Model, message: Message): Result | null => {
  return Match.value(message).pipe(
    Match.tag('LoadedLayout', (message) => message.subject === model.context.subject && message.layout !== null
      ? { model: { ...model, layout: normalizeLayout(message.layout) } } : { model }),
    Match.tag('ToggledLayoutEditor', (_message) => ({ model: { ...model, layoutEditor: !model.layoutEditor, popup: null } })),
    Match.tag('MovedSection', (message) => changed(model, moveSection(model.layout, message.section, message.direction))),
    Match.tag('ArrangedSections', (message) => changed(model, arrangeSections(model.layout, message.order))),
    Match.tag('ShowedSection', (message) => changed(model, showSection(model.layout, message.section, message.visible))),
    Match.tag('ChoseDensity', (message) => changed(model, chooseDensity(model.layout, message.density))),
    Match.tag('ResetLayout', (_message) => changed(model, defaultLayout())),
    Match.orElse((_message) => null),
  );
};
