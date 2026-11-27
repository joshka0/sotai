import type { ComponentProps } from 'react';
import { Label, NumberField as HeroNumberField } from '@heroui/react';
import type { GroupName } from './RadioGroup';

type FieldEvents = Pick<ComponentProps<typeof HeroNumberField>, 'onFocus' | 'onBlur' | 'onKeyDown'>;

export type NumberFieldProps = GroupName & FieldEvents & {
  /** The number, or `null` for an empty field. */
  value: number | null;
  /** Called when the entry is committed (Enter, leaving the field, a stepper or an arrow key), not on every keystroke. */
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Whole numbers only: the field rounds a typed fraction and steps by 1. */
  integer?: boolean;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  /** The id of the element that describes the field (a help line, an error). */
  describedBy?: string;
  className?: string;
};

/** A typed number is never rounded for display (up to 20 decimals) and has no thousands separator, so a stored value reads back as stored. */
const FORMAT = { useGrouping: false, maximumFractionDigits: 20 } as const;

/**
 * The app's number field: HeroUI's NumberField with step buttons, at the kit control height. An empty field is
 * `null`. A value outside `min`..`max` is moved to the nearest bound when it is committed. `className` sizes it (`w-32`).
 */
export function NumberField({ value, onChange, min, max, integer, placeholder, disabled, required, autoFocus, invalid, describedBy, className, label, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, ...events }: NumberFieldProps) {
  return (
    <HeroNumberField
      value={value ?? Number.NaN}
      // An integer field still parses a typed fraction (2.7), then rounds it when it commits.
      onChange={next => onChange(Number.isNaN(next) ? null : integer ? Math.round(next) : next)}
      minValue={min}
      maxValue={max}
      step={integer ? 1 : undefined}
      formatOptions={FORMAT}
      isDisabled={disabled}
      isRequired={required}
      isInvalid={invalid}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={`kit-number-field ${className ?? ''}`}
      {...events}
    >
      {label !== undefined && <Label>{label}</Label>}
      <HeroNumberField.Group>
        <HeroNumberField.DecrementButton />
        <HeroNumberField.Input placeholder={placeholder} />
        <HeroNumberField.IncrementButton />
      </HeroNumberField.Group>
    </HeroNumberField>
  );
}
