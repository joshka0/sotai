import { useRef } from 'react';
import type { Key, ReactNode, Ref } from 'react';
import { X } from 'lucide-react';
import { mergeRefs } from 'react-aria';
import { Autocomplete, Dialog, Header, Input, Menu, MenuItem, MenuSection, Modal, ModalOverlay, TextField } from 'react-aria-components';
import type { MenuItemProps } from 'react-aria-components';

export interface CommandPaletteProps {
  /** The dialog's name, e.g. "Quick switcher". */
  'aria-label': string;
  /** The search box's name: it has no visible label. */
  inputLabel: string;
  placeholder: string;
  /** The clear button's name; the button shows only while the box has text. */
  clearLabel: string;
  query: string;
  onQueryChange: (query: string) => void;
  /** Escape, a click on the backdrop and a close from inside the palette all call this. */
  onClose: () => void;
  /** An item was picked (Enter on the highlighted item, or a click). `key` is the item's `id`. */
  onAction: (key: Key) => void;
  /** Icon at the start of the search box. */
  icon: ReactNode;
  /** After the search box, before the clear button: a scope chip. */
  suffix?: ReactNode;
  /** A band between the search box and the list: hints the query understands. */
  hint?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  /** Shown in place of the list while it has no item. */
  emptyState: ReactNode;
  /** Dialogs that open over the palette; they close with it. */
  overlays?: ReactNode;
  /** `CommandGroup`s of `CommandItem`s. */
  children: ReactNode;
}

/** Every item the caller renders matches: the caller filters, the palette only shows and moves. */
const showEverything = () => true;

/**
 * A command palette: a search box over a list of grouped items, in a dialog. React Aria's Autocomplete over a Menu, so
 * Up and Down move through the items while focus stays in the search box, Enter picks the highlighted item, and
 * typing a character goes to the box. The caller owns the query and the filtering (pass it only the items that
 * match). The items are `menuitem`s in a `menu`, not `option`s in a `listbox`. The look is the Foldkit palette's
 * (`kit-command*` in theme/foldkit-kit.css).
 */
export function CommandPalette({
  'aria-label': ariaLabel,
  inputLabel,
  placeholder,
  clearLabel,
  query,
  onQueryChange,
  onClose,
  onAction,
  icon,
  suffix,
  hint,
  inputRef,
  emptyState,
  overlays,
  children,
}: CommandPaletteProps) {
  const input = useRef<HTMLInputElement | null>(null);

  return (
    <>
      <ModalOverlay
        isOpen
        isDismissable
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        className="kit-command-overlay"
      >
        <Modal className="kit-command-modal">
          <Dialog aria-label={ariaLabel} className="kit-command">
            <Autocomplete inputValue={query} onInputChange={onQueryChange} filter={showEverything}>
              <TextField aria-label={inputLabel} className="kit-command__box">
                <span className="kit-command__icon" aria-hidden="true">{icon}</span>
                {/* The list is always shown, so the search box is a combobox that is always expanded. */}
                <Input ref={mergeRefs(input, inputRef)} placeholder={placeholder} role="combobox" aria-expanded="true" className="kit-command__input" />
                {suffix}
                {query !== '' && (
                  <button
                    type="button"
                    aria-label={clearLabel}
                    className="kit-command__clear"
                    onClick={() => {
                      onQueryChange('');
                      input.current?.focus();
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </TextField>
              {hint}
              <Menu aria-label={ariaLabel} onAction={(key) => onAction(key)} renderEmptyState={() => <div className="kit-command__empty">{emptyState}</div>} className="kit-command__list ph-mask">
                {children}
              </Menu>
            </Autocomplete>
          </Dialog>
        </Modal>
      </ModalOverlay>
      {overlays}
    </>
  );
}

export interface CommandGroupProps {
  /** The group's caption, e.g. "Recent". Also its accessible name. */
  heading?: ReactNode;
  children: ReactNode;
}

/** A captioned group of `CommandItem`s. */
export function CommandGroup({ heading, children }: CommandGroupProps) {
  return (
    <MenuSection className="kit-command__group">
      {heading !== undefined && <Header className="kit-command__heading">{heading}</Header>}
      {children}
    </MenuSection>
  );
}

export interface CommandItemProps extends Omit<MenuItemProps, 'className'> {
  className?: string;
}

/** One row of the palette. `id` is what `onAction` receives; `textValue` names it for type-ahead and screen readers. */
export function CommandItem({ className, ...props }: CommandItemProps) {
  return <MenuItem {...props} className={`kit-command__item ${className ?? ''}`} />;
}
