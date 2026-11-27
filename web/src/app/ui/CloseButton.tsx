import { CloseButton as HeroCloseButton } from '@heroui/react';

export interface CloseButtonProps {
  /** The button's name, e.g. "Close comments": it has no visible text. */
  'aria-label': string;
  onPress: () => void;
  isDisabled?: boolean;
  /** Tooltip text, for the callers whose button already showed one. */
  title?: string;
  className?: string;
}

/** The X that closes or dismisses the panel, menu, banner or prompt it sits in. An X that removes an item or clears a field is not this: it names what it removes. */
export function CloseButton({ className, ...props }: CloseButtonProps) {
  return <HeroCloseButton className={`kit-close-button ${className ?? ''}`} {...props} />;
}
