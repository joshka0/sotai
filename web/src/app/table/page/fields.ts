import { type Html } from 'foldkit/html';
import { type H } from './viewTypes';
import type { Message } from './message';

export type Choice = Readonly<{ value: string; label: string; isDisabled?: boolean }>;

/** A native select with no caption: its accessible name is the label. For panels, where rows repeat the same control. */
export const compactSelect = (h: H, config: Readonly<{ label: string; value: string; choices: ReadonlyArray<Choice>; onChange: (value: string) => Message; className?: string }>): Html =>
  h.span([h.Class(`kit-select kit-select--sm ${config.className ?? ''}`)], [
    h.select([h.AriaLabel(config.label), h.Class('kit-select__control'), h.OnChange(config.onChange)], config.choices.map(choice =>
      h.option([h.Key(choice.value), h.Value(choice.value), h.Selected(choice.value === config.value), ...(choice.isDisabled ? [h.Disabled(true)] : [])], [choice.label]))),
    h.svg([h.AriaHidden(true), h.Class('kit-select__indicator'), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round'), h.StrokeLinejoin('round')], [
      h.path([h.D('m6 9 6 6 6-6')], []),
    ]),
  ]);

export const INPUT_CLASS = 'kit-well h-8 min-w-0 px-2 text-xs';
