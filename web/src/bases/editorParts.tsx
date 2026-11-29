/** Small pieces the view editor and the filter editor share. */
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded-md border border-border bg-surface px-2 py-1 text-sm dark:border-border dark:bg-surface focus:border-accent focus:outline-none';

export const smallButton =
  'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-surface-muted dark:border-border dark:hover:bg-surface-muted disabled:opacity-40';

export const iconButton = 'rounded p-1 text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-30 dark:hover:bg-surface-muted dark:hover:text-foreground';

/** A labelled control. The hint sits beside the label, not in it: the control's accessible name is the label alone. */
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-muted dark:text-muted">{label}</span>
        {children}
      </label>
      {hint && <span className="block text-xs text-muted dark:text-muted">{hint}</span>}
    </div>
  );
}

/** Friendly name of a property id for the lists of the editor (the base's displayName, else the table header's name). */
export const PropertyLabels = createContext<(id: string) => string>((id) => id);

/**
 * A property id as a combobox: at rest it shows the friendly name with the raw key as a muted hint (and a tooltip);
 * focused, it is the raw key you can type or pick from the list.
 */
export function PropertyInput({ value, onChange, listId, label }: { value: string; onChange: (v: string) => void; listId: string; label: string }) {
  const labelOf = useContext(PropertyLabels);
  const [focused, setFocused] = useState(false);
  const friendly = value ? labelOf(value) : '';
  const differs = !!value && friendly !== value;
  const resting = differs && !focused;

  return (
    <div className="relative min-w-0 flex-1">
      <input
        list={listId}
        value={resting ? friendly : value}
        aria-label={label}
        title={differs ? value : undefined}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={`${inputClass} ${resting ? 'pr-28 text-ellipsis' : ''}`}
        spellCheck={false}
      />
      {resting && <span className="pointer-events-none absolute inset-y-0 right-2 flex max-w-[45%] items-center truncate font-mono text-[10px] text-muted dark:text-muted">{value}</span>}
    </div>
  );
}

/** A property in a list of rows (summaries, display names): the friendly name, the raw key under it, muted. */
export function PropertyName({ id, widthClass }: { id: string; widthClass: string }) {
  const labelOf = useContext(PropertyLabels);
  const friendly = labelOf(id);

  return (
    <span className={`flex ${widthClass} shrink-0 flex-col leading-tight`} title={id}>
      <span className="truncate text-sm">{friendly}</span>
      {friendly !== id && <span className="truncate font-mono text-[10px] text-muted dark:text-muted">{id}</span>}
    </span>
  );
}
