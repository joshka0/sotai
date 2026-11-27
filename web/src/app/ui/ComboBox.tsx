import { useRef } from 'react';
import { ComboBox as HeroComboBox, Input, ListBox } from '@heroui/react';
import { Spinner } from './Spinner';

export interface ComboBoxOption {
  value: string;
  label: string;
  /** Optional secondary text shown after the label (e.g. a repo's description). */
  hint?: string;
}

export interface ComboBoxProps {
  value: string;
  onChange: (value: string) => void;
  /** Fires in addition to onChange when an option is picked (click or Enter) — vs. plain typing, which only calls onChange. */
  onSelect?: (option: ComboBoxOption) => void;
  /** Already filtered by the caller against `value` (see e.g. sidebar/gitBranches.ts's filterBranches, sidebar/gitRepos.ts's filterProviderRepos) — undefined means "no suggestion source at all yet", NOT "filtered down to nothing". */
  options: ComboBoxOption[] | undefined;
  loading?: boolean;
  placeholder?: string;
  /** Unique per instance — becomes the listbox's id and the input's aria-controls. */
  listboxId: string;
  ariaLabel?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  required?: boolean;
}

/**
 * Round 19 (#6-ux) generalization of the create-space git-branch combobox
 * (originally sidebar/BranchField.tsx, round 5 follow-up) — pulled out so
 * the repository field can use the exact same interaction ("the same
 * combobox pattern" per DEV-PLAN.md's Round 19 SHELL section) instead of a
 * second, parallel implementation: a plain, always-editable text input that
 * additionally becomes a filterable, keyboard-navigable dropdown once a
 * suggestion source exists. BranchField is now a thin wrapper around this.
 *
 * HeroUI's ComboBox portals the listbox, so a clipping ancestor cannot cut it.
 * The caller filters `options`, so the HeroUI filter is off (`defaultFilter` always true);
 * `allowsCustomValue` keeps free text, as before.
 */
export function ComboBox({
  value,
  onChange,
  onSelect,
  options,
  loading,
  placeholder,
  listboxId,
  ariaLabel,
  disabled,
  autoFocus,
  required,
}: ComboBoxProps) {
  // After a pick, HeroUI writes the option's text (its value) into the field as one more input change. The caller has
  // already set the field in onChange and onSelect, so that one change is not typing and must not reach onChange.
  const pickedText = useRef<string | null>(null);

  function pick(key: string | number | null) {
    const option = options?.find((candidate) => candidate.value === key);

    if (!option) return;
    pickedText.current = option.value;
    onChange(option.value);
    onSelect?.(option);
  }

  function typed(text: string) {
    const echo = pickedText.current === text;
    pickedText.current = null;

    if (!echo) onChange(text);
  }

  return (
    <HeroComboBox
      fullWidth
      allowsCustomValue
      inputValue={value}
      onInputChange={typed}
      onSelectionChange={pick}
      items={options ?? []}
      defaultFilter={() => true}
      isDisabled={disabled}
      isRequired={required}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
    >
      <HeroComboBox.InputGroup>
        <Input placeholder={placeholder} />
        {loading ? (
          <Spinner size="sm" className="pointer-events-none mr-2.5 text-muted" />
        ) : (
          <HeroComboBox.Trigger />
        )}
      </HeroComboBox.InputGroup>
      <HeroComboBox.Popover>
        <ListBox id={listboxId}>
          {(option: ComboBoxOption) => (
            <ListBox.Item id={option.value} textValue={option.value}>
              {option.label}
              {option.hint && <span className="ml-1.5 text-xs text-muted">{option.hint}</span>}
            </ListBox.Item>
          )}
        </ListBox>
      </HeroComboBox.Popover>
    </HeroComboBox>
  );
}
