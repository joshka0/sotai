import type { ReactNode } from 'react';
import { Toolbar as HeroToolbar } from '@heroui/react';

export interface ToolbarProps {
  /** The toolbar's name, e.g. "Sticky note colors". */
  'aria-label': string;
  className?: string;
  children: ReactNode;
}

/**
 * A row of buttons that act (insert, apply, toggle) as one tab stop: HeroUI's Toolbar, so Tab enters it on the
 * last-focused button, the arrow keys move between buttons, and Tab leaves it. For buttons that only
 * exclude each other, use a ToggleButtonGroup.
 */
export function Toolbar({ children, className, 'aria-label': ariaLabel }: ToolbarProps) {
  return <HeroToolbar aria-label={ariaLabel} className={className}>{children}</HeroToolbar>;
}
