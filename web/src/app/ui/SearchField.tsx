import type { KeyboardEvent, Ref } from 'react';
import { SearchField as HeroSearchField } from '@heroui/react';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** The field's name: it has no visible label. */
  'aria-label': string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Replaces the clear button's built-in name ("Clear search", in the interface language). */
  clearLabel?: string;
  /** Extra keys the caller owns (arrow keys into a result list). */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

/**
 * The app's search box: HeroUI's SearchField at the kit control height. Escape and the clear button empty the
 * field; the clear button shows only while there is text. With an empty field, Escape goes on to the caller
 * (a dialog that closes on Escape).
 */
export function SearchField({ value, onChange, placeholder, autoFocus, clearLabel, onKeyDown, inputRef, className, 'aria-label': ariaLabel }: SearchFieldProps) {
  return (
    <HeroSearchField
      fullWidth
      value={value}
      onChange={onChange}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      className={`kit-search-field ${className ?? ''}`}
    >
      <HeroSearchField.Group>
        <HeroSearchField.SearchIcon />
        <HeroSearchField.Input ref={inputRef} placeholder={placeholder} onKeyDown={onKeyDown} />
        {value !== '' && <HeroSearchField.ClearButton aria-label={clearLabel} />}
      </HeroSearchField.Group>
    </HeroSearchField>
  );
}
