import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectProps extends Omit<ComponentProps<'select'>, 'size'> {
  /** `sm` fits a dense row: a role in a member list, a table panel. */
  size?: 'md' | 'sm';
}

/**
 * The app's select: a native <select> (keyboard, type-ahead, the phone's own picker) with one chevron at a fixed
 * inset and the kit control height. `className` sizes the control (`w-full`, `max-w-56`); pass `<option>` children.
 * The control and the chevron share their classes with the Foldkit select (fk/kit).
 */
export function Select({ size = 'md', className, children, ...props }: SelectProps) {
  return (
    <span className={`kit-native-select kit-select--${size} ${className ?? ''}`}>
      <select {...props} className="kit-select__control">
        {children}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="kit-select__indicator" />
    </span>
  );
}
