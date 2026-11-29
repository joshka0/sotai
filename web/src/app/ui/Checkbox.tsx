import type { ReactNode } from 'react';
import { Checkbox as HeroCheckbox, Description } from '@heroui/react';

/** A checkbox is named by its visible `label`, or by a `label` that is hidden (a row or select-all box). */
type CheckboxName = { label: ReactNode; hideLabel?: false } | { label: string; hideLabel: true };

export type CheckboxProps = CheckboxName & {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Shows the dash of "some selected"; the box reads as unchecked for `onChange` while it shows. */
  indeterminate?: boolean;
  /** A second line under the label. */
  hint?: ReactNode;
  disabled?: boolean;
  autoFocus?: boolean;
  /** The field name and value sent when the box sits in a form. */
  name?: string;
  value?: string;
  className?: string;
};

/** The app's checkbox: HeroUI's Checkbox with its label (or a hidden `aria-label`) and an optional hint. */
export function Checkbox({ checked, onChange, indeterminate, hint, disabled, autoFocus, name, value, className, label, hideLabel }: CheckboxProps) {
  return (
    <HeroCheckbox
      isSelected={checked}
      onChange={onChange}
      isIndeterminate={indeterminate}
      isDisabled={disabled}
      autoFocus={autoFocus}
      name={name}
      value={value}
      aria-label={hideLabel ? label : undefined}
      className={`kit-checkbox ${className ?? ''}`}
    >
      <HeroCheckbox.Content>
        <HeroCheckbox.Control><HeroCheckbox.Indicator /></HeroCheckbox.Control>
        {!hideLabel && label}
      </HeroCheckbox.Content>
      {hint !== undefined && <Description>{hint}</Description>}
    </HeroCheckbox>
  );
}
