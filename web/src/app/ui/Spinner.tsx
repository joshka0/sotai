import { Spinner as HeroSpinner } from '@heroui/react';

export interface SpinnerProps {
  /** 'sm' (0.875rem) sits beside text or in a button; 'md' (1.25rem, default) stands alone in a loading area. */
  size?: 'sm' | 'md';
  /** Colors and spacing, e.g. `text-muted`. The spinner takes the surrounding text color. */
  className?: string;
  /** Names a spinner that stands alone and announces itself as a status. Leave it out when visible text already says what loads. */
  label?: string;
}

/** The app's loading spinner: HeroUI's Spinner at two sizes. Without a `label` it is decorative (hidden from assistive technology). */
export function Spinner({ size = 'md', className, label }: SpinnerProps) {
  const classes = `kit-spinner kit-spinner--${size} ${className ?? ''}`;

  if (label !== undefined) return <HeroSpinner color="current" className={classes} aria-label={label} />;

  return <HeroSpinner color="current" className={classes} role={undefined} aria-label={undefined} aria-hidden />;
}
