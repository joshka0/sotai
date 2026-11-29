import { useEffect, useId, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Popover } from '@heroui/react';
import { buttonVariants } from '@heroui/styles';
import { Button } from './Button';

export interface MenuProps {
  /** Icon/content of the toggle button. */
  trigger: ReactNode;
  triggerLabel: string;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  align?: 'left' | 'right';
  className?: string;
  /** Replaces the default quiet icon-button look of the toggle, e.g. a filled, labelled Share. */
  triggerClassName?: string;
  /** Panel content; receives a `close()` callback to dismiss after an action. */
  children: (close: () => void) => ReactNode;
}

export interface MenuCoords {
  top: number;
  left: number;
}

const VIEWPORT_MARGIN = 8;

/**
 * Clamps the panel to stay fully inside the viewport: opens from the
 * trigger's `align` edge (left = extend rightward, right = extend
 * leftward), then clamps horizontally to the viewport edges and flips
 * above the trigger when it would overflow the bottom.
 */
export function positionMenu(triggerRect: DOMRect, panelRect: DOMRect, align: 'left' | 'right'): MenuCoords {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;

  let left = align === 'right' ? triggerRect.right - panelRect.width : triggerRect.left;
  left = Math.min(left, viewportWidth - panelRect.width - VIEWPORT_MARGIN);
  left = Math.max(left, VIEWPORT_MARGIN);

  let top = triggerRect.bottom + 4;

  if (top + panelRect.height > viewportHeight - VIEWPORT_MARGIN) {
    const above = triggerRect.top - 4 - panelRect.height;
    top = above >= VIEWPORT_MARGIN ? above : Math.max(VIEWPORT_MARGIN, viewportHeight - panelRect.height - VIEWPORT_MARGIN);
  }

  return { top, left };
}

/**
 * Small icon-button popover menu, used for the tree row "add"/"more"
 * actions and the space switcher. The panel holds any content (menu items,
 * the share panel, the emoji picker), so it is a HeroUI Popover, not a Dropdown.
 * The Popover portals to document.body and flips and clamps itself inside the
 * viewport, so the sidebar's `overflow` ancestors cannot clip it.
 */
export function Menu({ trigger, triggerLabel, triggerRef, align = 'left', className, triggerClassName, children }: MenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`relative ${className ?? ''}`}>
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Button
          ref={triggerRef}
          variant="ghost"
          aria-label={triggerLabel}
          // w-full + min-w-0 complete the min-w-0 chain of SpaceSwitcher's wrapper, so a long space name
          // truncates instead of pushing the toolbar buttons out. max-md:min-h/w-10: touch-target floor
          // for icon-only triggers.
          className={triggerClassName ?? 'h-auto min-h-0 w-full min-w-0 justify-center rounded p-1 text-muted max-md:min-h-10 max-md:min-w-10'}
        >
          <span title={triggerLabel} className="flex w-full min-w-0 items-center justify-center">
            {trigger}
          </span>
        </Button>
        {/* w-max: the panel is as wide as its widest item, capped so a long label truncates. The items stretch
            as flex children (w-auto), not with w-full: a percentage width inside a content-sized panel made
            the panel take the free width. data-[exiting=true]:animate-none: the panel leaves the DOM at once, so a caller that moves focus or
            starts something right after close() (the tour) does not race the exit animation. */}
        <Popover.Content placement={align === 'right' ? 'bottom end' : 'bottom start'} className="w-max min-w-[190px] max-w-[min(22rem,calc(100vw-1rem))] p-1 data-[exiting=true]:animate-none">
          <Popover.Dialog aria-label={triggerLabel} className="outline-none">
            <div role="menu" className="flex flex-col">{children(() => setOpen(false))}</div>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </div>
  );
}

export interface MenuItemProps {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Called when the item appears (the menu opened) and when it is pointed at: warm up what selecting it loads. */
  onPreload?: () => void;
}

export function MenuItem({ icon, children, onSelect, destructive, disabled, onPreload }: MenuItemProps) {
  useEffect(() => {
    onPreload?.(); // once, when the menu opens
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onPointerEnter={onPreload}
      onFocus={onPreload}
      onClick={(e) => {
        e.stopPropagation();

        if (!disabled) onSelect();
      }}
      // A native button: React Aria's Button drops `role`, and a menu item needs role="menuitem".
      className={`${buttonVariants({ variant: 'ghost' })} h-auto min-h-0 w-auto justify-start gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-normal ${destructive ? 'text-danger' : ''}`}
    >
      {icon}
      <span className="truncate">{children}</span>
    </button>
  );
}

export interface MenuSectionProps {
  /** A caption over the group. Without one the group is only set apart by a rule. */
  title?: string;
  children: ReactNode;
}

/**
 * A group of items in a menu. A rule sets it apart from what comes before it; the first group in a menu gets no
 * rule. Give it a `title` when the group needs a name.
 */
export function MenuSection({ title, children }: MenuSectionProps) {
  const titleId = useId();

  return (
    <div role="group" aria-labelledby={title === undefined ? undefined : titleId} className="kit-menu-section">
      {title !== undefined && <div id={titleId} className="kit-menu-section__title">{title}</div>}
      {children}
    </div>
  );
}
