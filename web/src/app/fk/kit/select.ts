import * as FoldkitSelect from '@foldkit/ui/select';
import { type Html, type HtmlBuilder } from 'foldkit/html';

export type SelectOption = Readonly<{ value: string; label: string }>;

export type SelectConfig<Message> = Readonly<{
  id: string;
  label: string;
  value: string;
  options: ReadonlyArray<SelectOption>;
  onChange: (value: string) => Message;
  size?: 'sm' | 'md';
  /** Sizes the control: `min-w-32`, `w-full`. */
  className?: string;
  isDisabled?: boolean;
}>;

const chevron = <Message>(h: HtmlBuilder<Message>): Html =>
  h.svg([h.AriaHidden(true), h.Class('kit-select__indicator'), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round'), h.StrokeLinejoin('round')], [
    h.path([h.D('m6 9 6 6 6-6')], []),
  ]);

/** The kit select: a native select (keyboard, type-ahead, the phone's picker) with a caption above it. */
export const select = <Message>(h: HtmlBuilder<Message>, config: SelectConfig<Message>): Html =>
  FoldkitSelect.view<Message>({
    id: config.id,
    value: config.value,
    onChange: config.onChange,
    isDisabled: config.isDisabled ?? false,
    toView: ({ select: selectAttributes, label }) => h.label([...label, h.Class('kit-field')], [
      config.label,
      h.span([h.Class(`kit-select kit-select--${config.size ?? 'md'}`)], [
        h.select([...selectAttributes, h.Class(`kit-select__control ${config.className ?? ''}`)], config.options.map(option =>
          h.option([h.Key(option.value), h.Value(option.value), h.Selected(option.value === config.value)], [option.label]))),
        chevron(h),
      ]),
    ]),
  }, h);
