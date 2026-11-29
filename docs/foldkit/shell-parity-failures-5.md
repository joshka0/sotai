# Foldkit shell: failure list for the native dialogs and header

Contract for the native sidebar dialogs in `web/src/app/sidebar/page` and the native header in `web/src/app/header/native`. An independent author turns this list into tests. The implementer does not write them. `shell-parity-failures-1.md` to `-4.md` state the wanted behaviour. This list names how it can fail.

## Placement

- FD-01: A popup panel of the sidebar or header is absolutely placed. Opening one does not move the app (SP-256).
- FD-02: A sidebar dialog with an autofocus field opens with the focus in that field, not on **Close**.
- FD-03: A dialog opens while the sidebar is collapsed or the phone drawer is closed.
- FD-04: Two modals never stack. A switcher action closes the switcher in the same update, then opens one dialog, and leaves no shell overlay.
- FD-05: A click on a folder or a page with children that is not current opens its page and opens it in the tree. A click on the current one toggles it, does not navigate and adds no history entry. A page with no children only navigates (SP-35).

## Settings

- FD-10: An empty or blank name shows the toast and restores the saved name. An unchanged trimmed name sends nothing. Enter then blur sends once.
- FD-11: A failed name save restores the previous value and shows the toast. A success asks the session to refresh, also if the dialog closed first.
- FD-12: Escape in the name or username field restores it, sends nothing and keeps the dialog. Escape elsewhere closes it, and focus returns to the menu trigger when it still exists.
- FD-13: `@Ivan.K` becomes `ivan.k` with the preview line. A cleared username sends `null`. A 409 gives the `taken` toast and restores.
- FD-14: Theme and width write the store, and the dialog follows a change made elsewhere. Language calls `setUiLanguage`. An invalid stored value reads as the default.
- FD-15: A session change of name or handle resets the drafts.

## Report a problem and help

- FD-20: A blank message keeps Send off. A second Send while one is pending does nothing.
- FD-21: An image over `MAX_IMAGE_BYTES` shows `tooLarge` and keeps the earlier screenshot. Pasting an image prevents the text paste.
- FD-22: The screenshot is cleared on open, on Remove and on close. The replay checkbox shows only where replay exists, and `attachReplay` is sent only when both hold.
- FD-23: Success closes with the thanks toast. Failure keeps the text and the screenshot.
- FD-24: The Help report link shows only with error reporting on.

## Secrets

- FD-30: Across all recorded Models, Messages and Command args, no API token, assistant key, space key, Confluence token, share URL or invite URL appears.
- FD-31: A new API token is in the DOM while the reveal is open. After dismiss, close or reopen it is gone, and the snippet shows the placeholder. A late `TokenCreated` after close clears it.
- FD-32: A saved assistant or space key leaves its input. A refused one stays in the input.

## API tokens and connected apps

- FD-40: A failed token list shows the quiet "not live" state, not an error. An empty list shows its hint.
- FD-41: Create is off for a blank name, for no scope and while busy. A failure shows a toast, keeps the form and enables it again.
- FD-42: Revoke asks inline and names the token. Cancel changes nothing. A refusal keeps the question. A success removes the row from the list.
- FD-43: Connected apps hides on a failed list. Disconnect has the same confirm cycle. Copy shows the check for 1.5 s, and a refused clipboard changes nothing.

## Assistant settings and Confluence

- FD-50: Off and Bedrock show the summary and no form. The source and key name show for each source.
- FD-51: A missing runtime or key encryption turns the key controls off. With personal keys off, the form is hidden, the shared-key note shows, and a stale personal key can still be forgotten.
- FD-52: The model select is off while loading or without a key. Changing it saves and reloads the settings.
- FD-53: A credential list shows kind, host, email and date, and never a token. Delete asks inline. A failed list shows "not live".
- FD-54: Import opens with the current space as the target. A saved credential that matches the host collapses the fields, and another host is ignored. **Enter another** brings the fields back.
- FD-55: An empty URL, a missing token or email, and a missing new space name each show their message and send nothing. A match sends only the credential id.
- FD-56: Polling starts at once and repeats 1 s after each answer. It stops on done, on error and on close. A result for an old job is ignored. A failed read repeats.
- FD-57: A job error with a code shows the human text with the raw text under it. A done job offers **Open space**.

## New page, new base and save as base

- FD-60: A blank name, or a name that clashes in the folder ignoring case, turns Create and Enter off. A clash shows **Open it**, which closes and navigates.
- FD-61: The task board dialog opens named "Task board" with the tasks folder fixed. Leaving the kind clears only the untouched name.
- FD-62: A double submit sends one request in all three dialogs. A failure keeps the dialog and enables Create again.
- FD-63: New base refuses `a/b`, an empty name and a trailing dot. The location filter has no indent while typing. On success the page opens in configure mode, with a toast and a reveal.
- FD-64: Save as base takes its draft from the query, trims folder slashes, and warns when nothing can be kept. A result for a closed dialog still navigates.
- FD-65: The demo banner shows only with the demo flag. The brand draws both logos with a dark logo and one without.

## Page row, star, form and file

- FD-70: The order is history, share, export or file actions, create form, access, star. Viewers see no share, replace or create form.
- FD-71: The star is optimistic, rolls back on failure, and follows a change made elsewhere.
- FD-72: Create form is off while it runs. A success navigates only if the page is still the same.
- FD-73: Replace is off and spins while it runs. An unchanged file toasts `files.replace.same`. A changed one toasts with **Undo**, which restores the previous revision.
- FD-74: On a phone, **More actions** and its sub panels stay inside the viewport. Escape closes the sub panel first, then the menu. Opening a dialog closes the menu. One tap outside closes the panel and the drawer.
- FD-75: The export button keeps the React size, so a breadcrumb ancestor stays clickable at 1440 px.

## Export, share and history

- FD-80: Export is absent on a file page. All items are off while one runs. A clean export closes the panel. A truncated one keeps it open with its text. A PDF with no browser uses `export.pdfUnavailable`. The view select shows only with more than one view and resets on open.
- FD-81: Share re-reads on open, and a failed read shows a line. The expiry is sent as UTC ISO. Create copies the new address. Revoke asks inline, and a failure keeps the question.
- FD-82: History selects the newest version. A late result for another row or page is ignored. Markdown goes to the island. Board, file and PDF versions render. **Restore** is for editors only and is off while loading. A success refreshes the page, tree and history, and closes. Closing clears the held text.

## Access and members

- FD-90: The button label follows the node. The dialog shows loading, and an alert if the node is unavailable. Non-managers see the hint line and no form.
- FD-91: Only an admin can search. It lists at most 8 and leaves out people who have a role.
- FD-92: Arrow keys, Home and End move the active match and keep focus in the field, with `aria-activedescendant` on a real option. Enter picks it. Escape closes the list first and the dialog on the next press.
- FD-93: An unmatched email opens the invite panel in the same dialog. Rows show 5 plus **Show N more**. A manager changes a role on every row but their own. Every change shows a server error in an alert.
- FD-94: The invite panel lists this space only. Create is off until the email and days (1 to 90) are valid. The link shows once and is cleared on dismiss or close.
- FD-95: A new page id closes any open dialog and resets each slice except stars. A route or session change drops late results. **Members** opens through the header, and the shell has no overlay.

## Sidebar popups

- FD-96: On a phone, every sidebar popup (user menu, space menu, new page menu, space switcher, row menus, tag menu, agent menu) sits above the drawer, and a tap on an item reaches the item and not a tree row.
