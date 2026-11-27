import type { KeyboardEvent, ReactNode } from 'react';
import { ToggleButton, ToggleButtonGroup as HeroToggleButtonGroup, Tooltip } from '@heroui/react';

export interface ToggleOption<V extends string> {
  value: V;
  label: ReactNode;
  /** Shown as a tooltip on hover and focus. */
  title?: string;
}

const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

export interface ToggleButtonGroupProps<V extends string> {
  'aria-label': string;
  value: V;
  onChange: (value: V) => void;
  options: readonly ToggleOption<V>[];
  /** Separate buttons with a gap instead of joining them in one strip; use it when the options wrap. */
  detached?: boolean;
  className?: string;
}

/**
 * A row of buttons of which exactly one is on: HeroUI's ToggleButtonGroup in single-choice mode, so it is a radio
 * group to assistive technology (arrow keys move and choose). Use it for modes and kinds, not for independent switches.
 */
export function ToggleButtonGroup<V extends string>({ value, onChange, options, detached, className, 'aria-label': ariaLabel }: ToggleButtonGroupProps<V>) {
  // HeroUI's arrow keys only move focus; choose the option they move to, as a radio group does. The key goes up on
  // the option that just received focus.
  const chooseOnArrow = (option: V) => (event: KeyboardEvent) => {
    if (MOVE_KEYS.includes(event.key) && option !== value) onChange(option);
  };

  return (
    <HeroToggleButtonGroup
      aria-label={ariaLabel}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={keys => {
        const [next] = keys;

        if (next !== undefined && next !== value) onChange(next as V);
      }}
      isDetached={detached}
      className={`kit-toggle-group ${className ?? ''}`}
    >
      {options.map(option => {
        const button = <ToggleButton key={option.value} id={option.value} onKeyUp={chooseOnArrow(option.value)}>{option.label}</ToggleButton>;

        if (option.title === undefined) return button;

        return (
          <Tooltip key={option.value}>
            {button}
            <Tooltip.Content>{option.title}</Tooltip.Content>
          </Tooltip>
        );
      })}
    </HeroToggleButtonGroup>
  );
}
