import { Kbd as HeroKbd } from '@heroui/react';

export interface KbdProps {
  /** The key pressed with the platform's command key: `K` shows ⌘K on macOS and iOS, Ctrl K elsewhere. */
  mod: string;
  className?: string;
}

const IS_APPLE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** A keyboard shortcut hint: HeroUI's Kbd with the command key written for the reader's platform. */
export function Kbd({ mod, className }: KbdProps) {
  return <HeroKbd className={`kit-kbd ${className ?? ''}`}>{IS_APPLE ? `⌘${mod}` : `Ctrl ${mod}`}</HeroKbd>;
}
