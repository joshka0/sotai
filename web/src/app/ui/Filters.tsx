import type { ReactNode } from 'react';

/** A row of list filters: every control has the kit height, so the labels above them line up. */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
}

/** One filter: its label above its control. */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-small font-medium text-muted">
      {label}
      {children}
    </label>
  );
}
