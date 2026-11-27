import type { ReactNode } from 'react';
import { Description, Label, Radio, RadioGroup as HeroRadioGroup } from '@heroui/react';

export interface ChoiceOption<V extends string = string> {
  value: V;
  label: ReactNode;
  /** A second line under the label. */
  hint?: ReactNode;
  disabled?: boolean;
}

/** A control is named by a visible `label`, or by an `aria-label` / `aria-labelledby` when the surrounding UI already names it. */
export type GroupName =
  | { label: string; 'aria-label'?: never; 'aria-labelledby'?: never }
  | { label?: never; 'aria-label': string; 'aria-labelledby'?: never }
  | { label?: never; 'aria-label'?: never; 'aria-labelledby': string };

/** `plain` is a column of radios; `card` gives each option an edged, full-width row. */
export type ChoiceVariant = 'plain' | 'card';

export type RadioGroupProps<V extends string> = GroupName & {
  /** The chosen option's `value`; `''` or `null` when none is chosen. */
  value: V | '' | null;
  onChange: (value: V) => void;
  options: readonly ChoiceOption<V>[];
  variant?: ChoiceVariant;
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
  invalid?: boolean;
  /** The id of the element that describes the group (a help line, an error). */
  describedBy?: string;
  className?: string;
};

/**
 * The app's radio group: HeroUI's RadioGroup, so arrow keys move and select, Tab enters and leaves the group,
 * and the whole row is clickable. Values are strings: map a boolean or a number at the call site.
 */
export function RadioGroup<V extends string>({ value, onChange, options, variant = 'plain', orientation, disabled, invalid, describedBy, className, label, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy }: RadioGroupProps<V>) {
  return (
    <HeroRadioGroup
      // An empty string or null chooses nothing; HeroUI needs null for that, or no radio is reachable with Tab.
      value={value || null}
      onChange={next => onChange(next as V)}
      orientation={orientation}
      isDisabled={disabled}
      isInvalid={invalid}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={`kit-choices kit-choices--${variant} ${className ?? ''}`}
    >
      {label !== undefined && <Label>{label}</Label>}
      {options.map(option => (
        <Radio key={option.value} value={option.value} isDisabled={option.disabled}>
          <Radio.Content>
            <Radio.Control><Radio.Indicator /></Radio.Control>
            {option.label}
          </Radio.Content>
          {option.hint !== undefined && <Description>{option.hint}</Description>}
        </Radio>
      ))}
    </HeroRadioGroup>
  );
}
