# Foldkit kit: failure list

Contract for `web/src/app/fk/kit` (button, select, modal, menu, tabs). An independent author turns each item into a test. Each kit component keeps the HeroUI classes of the React kit and takes behaviour from Foldkit or the native element.

## Button

- KB-01: A disabled button has the native `disabled` attribute and is not reachable with Tab.
- KB-02: Clicking a disabled button sends no message.
- KB-03: A click sends its message once. A click on a button that the model disabled but the view still shows enabled reaches the update, and the update decides.
- KB-05: Each variant has its HeroUI class and its kit class: primary, secondary, danger, ghost (no kit variant class).
- KB-06: The button never submits a form: its type is `button`.
- KB-07: Attributes from `attributes` reach the button, including the close attributes of a dialog.

## Select

- KS-01: The select has the role `combobox` and its accessible name is the label text.
- KS-02: The shown value follows the model, also when the model changes without user input.
- KS-03: A change sends `onChange` once, with the option value.
- KS-04: A disabled select takes no change.
- KS-05: The chevron is hidden from assistive technology and does not block a click on the control.
- KS-06: An option label that has no value (`''`) can be selected.

## Modal

- KM-01: The dialog has the role `dialog`. Its accessible name is the title and its description is the description text.
- KM-02: Nothing of the panel renders while the dialog is closed, or while `isOpen` is false.
- KM-03: Focus moves into the panel on open and Tab cannot leave the panel.
- KM-04: Escape closes the dialog and returns focus to the element that opened it.
- KM-05: A click on the backdrop closes the dialog. A click in the panel does not.
- KM-06: The close button and a footer button with the close attributes each close the dialog.
- KM-07: The panel is painted above the backdrop: an element at the panel's centre belongs to the panel (this failed once, in the browser only).
- KM-08: The page behind the dialog does not scroll while it is open.

## Menu

- KN-01: The trigger's accessible name is the trigger label, with icon-only content.
- KN-02: Enter, Space and a click open the menu. All items have the role `menuitem`.
- KN-03: ArrowDown and ArrowUp move the active item and wrap at the ends.
- KN-04: A typed letter moves to the first item that starts with it.
- KN-05: Enter or a click on an item selects it, once, and closes the menu.
- KN-06: Escape and an outside click close the menu without a selection. Escape returns focus to the trigger.
- KN-07: The active item has a visible state: `kit-menu-item--active`.
- KN-08: A destructive item has the danger text class.

## Tabs

- KT-01: The list has the role `tablist`, its name is `ariaLabel`, and each tab has the role `tab`.
- KT-02: Only the selected tab has `aria-selected=true` and `data-selected=true`. Only that tab holds `tabs__indicator`.
- KT-03: ArrowRight and ArrowLeft move focus and selection, and wrap at the ends.
- KT-04: Only one tab is in the Tab order.
- KT-05: A disabled tab cannot be selected by click or by keyboard, and has `data-disabled=true`.
- KT-06: A count is shown after the label and is part of the tab's accessible name. No count renders when it is undefined, and a count of `0` renders.
- KT-07: The selected tab follows the parent's value, not only the last click.

## Trash page on the kit

- KP-01: Every failure above holds on the Trash page where it uses that component.
- KP-02: Permanent delete keeps the danger look: its button has the danger variant. Existing test TR-18 asserts the old class `bg-danger`.
- KP-03: Dates follow main's day-first format. Existing tests TR-10 and TR-11 assert the old format `8/20/2026, 1:00:00 PM`.
- KP-04: Delete forever stays disabled until the typed text equals the item's shown name exactly. A restricted item's shown name is the restricted label, so its source title never appears.
- KP-05: `Confirm` with a text that does not match sends no purge, also when a stale click or Enter reaches the update.
- KP-06: Enter in the name field confirms only when the text matches and no purge is running.
- KP-07: Opening the dialog for another item starts with an empty field. A name typed for one item never confirms another.
- KP-08: The field has an accessible name and a description, and the description changes when the name matches.
- KP-09: Empty trash keeps its plain confirmation, with no typed field.

## Command palette

Rebuilds the use of HeroUI Pro `Command` in `app/ui/Command.tsx`, with no Pro code, CSS or class names. The caller owns the items and filters them. The list uses `listbox` and `option`, the correct roles for a combobox list.

- KC-01: The palette has the role `dialog` with the given name. The box has the role `combobox`, `aria-expanded=true`, an accessible name, and `aria-controls` that names the list.
- KC-02: Focus is in the box on open and stays there during arrow keys. Tab cannot leave the palette.
- KC-03: ArrowDown and ArrowUp move the active item through all groups and wrap at the ends. Home and End go to the first and last item.
- KC-04: `aria-activedescendant` names the active item, and only that item has `aria-selected=true`. With no items the attribute is absent.
- KC-05: Enter sends the active item once and closes nothing by itself: the caller decides. Enter with no items sends nothing.
- KC-06: A click on an item sends that item once. Moving the pointer over an item makes it active.
- KC-07: Changing the query sends the new query, and the first item becomes active. An active index past the end of a shorter list never names a missing item.
- KC-08: The clear button shows only while the box has text. It empties the box and returns focus to the box.
- KC-09: Escape and a backdrop click close the palette and return focus to the opener. A click in the palette does not close it.
- KC-10: The empty state shows only while there are no items, and the list keeps its role.
- KC-11: A group has the role `group` with its heading as its name. An empty group renders nothing.
- KC-12: The active item scrolls into view in a long list, and the page behind does not scroll.
- KC-13: Typing goes to the box in any language: an IME composition is not broken by the arrow-key handler.
- KC-14: The palette is painted above its backdrop and fits a 390px wide screen with no horizontal scroll.
- KP-10: During an IME composition, Enter in the name field neither confirms nor is prevented, as KC-13 requires for the palette.
