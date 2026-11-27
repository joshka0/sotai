import type { ReactNode } from 'react';
import { DropZone as AriaDropZone, Text } from 'react-aria-components';
import type { DropItem as AriaDropItem } from 'react-aria-components';

/** One thing from a drop: a file, a folder (read with `getEntries()`), or text; tell them apart by `kind`. */
export type DropItem = AriaDropItem;

export interface DropZoneProps {
  /** What the zone asks for, e.g. "Drop a folder or a zip file here". Its accessible name. */
  label: string;
  /** Called with everything dropped on the zone. The zone accepts any drop; the caller refuses what it cannot use. */
  onDrop: (items: DropItem[]) => void;
  /** Controls inside the zone, e.g. the buttons that open a file picker. */
  children?: ReactNode;
  /** `cover` makes the zone fill its positioned parent, for a drop target laid over another view. */
  cover?: boolean;
  className?: string;
  'data-testid'?: string;
}

/**
 * A drop target for files and folders: React Aria's DropZone, which also takes a keyboard paste. It is dashed, and
 * fills with the accent while something is dragged over it (`data-drop-target`). Opening a file picker is the
 * caller's: put the buttons in `children`.
 */
export function DropZone({ label, onDrop, children, cover, className, 'data-testid': testId }: DropZoneProps) {
  return (
    <div className={`${cover ? 'absolute inset-0 z-20 flex' : 'flex flex-col'} ${className ?? ''}`}>
      <AriaDropZone
        className={cover ? 'kit-drop-zone kit-drop-zone--cover' : 'kit-drop-zone'}
        data-testid={testId}
        onDrop={(event) => onDrop(event.items)}
      >
        <Text slot="label" className="kit-drop-zone__label">{label}</Text>
        {children}
      </AriaDropZone>
    </div>
  );
}
