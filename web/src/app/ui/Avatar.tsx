import type { ReactNode } from 'react';
import { Avatar as HeroAvatar } from '@heroui/react';

export interface AvatarProps {
  /** The person's name. The avatar shows its initials. */
  name: string;
  /** Shown instead of the initials, e.g. a group icon. */
  icon?: ReactNode;
  /** 'sm' is 1.75rem, 'md' (default) 2rem. */
  size?: 'sm' | 'md';
  /** Fill from the instance theme: 'accent' (default), or one of the others to tell people apart. */
  color?: 'accent' | 'success' | 'warning' | 'muted';
}

/** Initials of the first and last word of a name; a single word gives its first two letters; no name gives `?`. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return '?';

  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();

  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/**
 * A person's circle: HeroUI's Avatar showing initials on a theme-colored fill. It is decorative (hidden from assistive
 * technology): the name always sits beside it as text.
 */
export function Avatar({ name, icon, size = 'md', color = 'accent' }: AvatarProps) {
  return (
    <HeroAvatar aria-hidden className={`kit-avatar kit-avatar--${size} kit-avatar--${color}`}>
      <HeroAvatar.Fallback>{icon ?? initials(name)}</HeroAvatar.Fallback>
    </HeroAvatar>
  );
}
