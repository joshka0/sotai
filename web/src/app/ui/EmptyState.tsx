import { EmptyState as HeroEmptyState } from '@heroui/react';

export interface EmptyStateProps {
  /** What is missing, in one sentence: "The trash is empty." */
  title: string;
  className?: string;
  'data-testid'?: string;
}

/** Quiet, centered text for a list, panel or page with nothing in it. */
export function EmptyState({ title, className, 'data-testid': testId }: EmptyStateProps) {
  return (
    <HeroEmptyState className={`kit-empty-state ${className ?? ''}`} data-testid={testId}>
      <p>{title}</p>
    </HeroEmptyState>
  );
}
