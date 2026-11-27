# Shell parity failure list, part 2: tree rows, drag and drop, sections and sidebar dialogs

Continues `shell-parity-failures-1.md` (rules and sizing are there). Ids continue from SP-44.

## Tree row actions

`web/src/app/sidebar/TreeRow.tsx`, `web/src/app/sidebar/slugUtils.ts`, `web/src/app/files/useReplaceFilePage.ts`

- SP-44: A folder row has no **+** menu, no row menu, no drag and no context menu. Its click opens the folder route. Only page rows have actions, and only for an editor or admin.
- SP-45: A page row shows its actions on hover and when focus is inside the row.
- SP-46: The **+** menu of a row offers page, whiteboard, table, form, base, upload and each template. Each creates inside the row's own folder (a leaf page gets a same-named folder next to it).
- SP-47: A page created from a row opens, the tree reads again and the row's folder opens so that the new row shows. A page made offline shows the "only on this device" toast, opens the row and opens the page.
- SP-48: The row menu has two groups. The first has **Move up** and **Move down**. The second has **Copy link**, **Rename**, the file-name or slug item, **Replace file**, **Move**, **Duplicate**, **Copy to** and **Delete**.
- SP-49: **Move up** is off for the first orderable sibling, **Move down** for the last, and both for a lone sibling. Folders do not count as siblings. Both are off while a reorder runs. A failed reorder shows an error toast.
- SP-50: **Copy link** puts the absolute page URL on the clipboard and shows a toast. If the clipboard is not available, the toast shows the URL itself.
- SP-51: **Rename** is not offered for pdf, office or base pages. A whiteboard, base or other free-name kind uses the file-name dialog as its **Rename**. Other kinds have a separate **Change slug** item.
- SP-52: **Rename** edits the title in the row with focus in the field. Enter or leaving the field saves. Escape cancels. An empty or unchanged value cancels with no request. Clicks and keys in the field do not open the page or trigger row shortcuts. A failed save shows a toast and restores the old title.
- SP-53: A page that exists only on this device cannot be renamed, dragged or moved. Its row menu has only **Discard**.
- SP-54: **Discard** asks for confirmation that names the page. On confirm it removes the local page and its cached data. If that page is open, the person goes to the space home. Cancel changes nothing.
- SP-55: **Replace file** shows only on pdf and office pages. It opens a file picker for `.pdf`, `.docx`, `.xlsx`, `.pptx`, is off while a replace runs, and works for repeated picks of the same file.
- SP-56: A replace refreshes the page, the tree and the open history. A toast offers **Undo** for about nine seconds. **Undo** restores the replaced version and refreshes. If the file is the same, a "same file" toast shows. Failures show error toasts, including a failed undo.
- SP-57: **Duplicate** makes a copy beside the page with a localised "copy of" title, opens the copy and refreshes the tree. It is off while it runs. A failure shows a toast.
- SP-58: **Delete** asks for confirmation. The text names the page and says that its children go too when it has children. It says the page goes to the trash folder. On confirm the tree refreshes. If the page or its folder was open, the person goes to the space home. A failure shows a toast and keeps the page.
- SP-59: A right click on a page row opens the row menu. If the menu is not there, it copies the link. A right click on a folder row or on a row in rename mode keeps the browser menu.
- SP-60: **Copy to** and **Move** open the dialogs in the dialogs section. **Copy to** opens the copy and refreshes the target space's tree and the space list.
- SP-61: On a phone the row menu triggers have touch-size targets (at least 40 px).

## Drag and drop

`web/src/app/sidebar/TreeRow.tsx`, `web/src/app/sidebar/reorderPages.ts`

- SP-62: An editor or admin can drag a page row that is not a folder, not in rename mode and not a local page. A viewer cannot drag anything.
- SP-63: A dragged row looks faded until the drag ends or is cancelled.
- SP-64: Over a folder row the whole row is the drop target for "into". Over a page row that can hold children, the top quarter means before, the middle means into and the bottom quarter means after. Over a pdf or office row the halves mean before and after. A zero-height row gives no error.
- SP-65: A drop target shows a line above or below the row for before and after, and a highlight for into. A target that is not allowed shows nothing, and the drop is not accepted.
- SP-66: A drop on the dragged row itself, into its own subtree, or into the folder it already lives in sends no request. A drop before or after a folder sends no request. A drop that would change nothing sends no request. A pdf or office page cannot take children.
- SP-67: A drop before or after a sibling in the same folder changes only order. It sends no move request.
- SP-68: A drop into a folder or an index page moves the page there and puts it last. A drop into an ordinary page moves the page into a new same-named folder of that page. A drop between rows at another level moves the page and gives it that position.
- SP-69: Order writes touch only siblings whose value changes. If order values tie or include the "no order" value, the whole group gets new values, and no page gets the "no order" value afterwards. A page lifted from above the target is counted correctly.
- SP-70: Holding a drag over a closed row with children for 0.6 seconds opens it. Leaving the row or dropping cancels the wait.
- SP-71: After a drop into a row, that row opens so the page shows where it landed. The tree reads again after every drop, also after a failure. A failed drop shows an error toast and the tree shows the server's order.
- SP-72: Drag state is per list. A drag inside the agent section does not light up targets in the page tree.
- SP-73: Moving works without a mouse: **Move up**, **Move down** and **Move** stay in the row menu.

## Starred section

`web/src/app/sidebar/StarredSection.tsx`, `web/src/app/stars.ts`

- SP-74: The section does not show when no page is starred. Otherwise it lists starred pages in the stored order under a heading.
- SP-75: A row shows the page title. A click opens the page in its own space, also when that is another space.
- SP-76: A starred page that is not in the current tree is fetched. Until it loads the row says **Loading**.
- SP-77: A starred page that was deleted shows an italic "deleted" row. A page that the person cannot open shows an italic "no access" row. Both have a remove button that shows on hover and on focus and unstars the page.
- SP-78: The star toggle in the header, in the space switcher and here all show the same state and use the "add to" or "remove from" wording with the right noun (page, space). A toggle reports its pressed state.

## Tags section

`web/src/app/sidebar/TagsSection.tsx`, `web/src/app/sidebar/tagTree.ts`, `web/src/app/sidebar/RenameTagDialog.tsx`

- SP-79: The section does not show when the space has no tags or when the tag list fails to load. It does not retry on failure.
- SP-80: The section starts closed. Its open state and the open tags are stored per space.
- SP-81: The header shows the tag icon, the title and the tag count, and reports its expanded state.
- SP-82: Tags with a slash form a tree. A row shows the short name and, when known, the page count. A parent has an expand toggle whose label names the tag.
- SP-83: A click on a tag closes the phone drawer and opens the quick switcher with a query for that tag. The row's tooltip says it searches the tag.
- SP-84: An editor or admin sees a row menu with **Rename tag**. It shows on hover and focus, and always on a phone. A viewer sees no menu.
- SP-85: The rename dialog starts with the current tag. The input is normalised. The action is off when the value is not valid or has not changed. Enter submits. Cancel and the close button leave tags unchanged.
- SP-86: A rename refreshes tags, tree, search, page and page properties data. It shows a toast with the changed count, and with the skipped count when some pages were skipped. A failure shows an error toast and keeps the dialog.

## Agent section

`web/src/app/sidebar/AgentSection.tsx`

- SP-87: The `.agent` section shows only to an admin. It is not drawn for anyone else.
- SP-88: It starts closed. Its open state and open nodes are stored per space.
- SP-89: The toggle has a hint as tooltip and as part of its accessible name.
- SP-90: A **+** menu offers page, whiteboard and table, created inside `.agent`. After creation the section opens, the tree refreshes and the page opens. A failure shows an error toast.
- SP-91: An open section shows an explanation, the demo note when the instance is a demo, and either its pages or an empty line.
- SP-92: Its rows have the full row actions of the page tree and always allow editing.

## Recent changes

`web/src/app/sidebar/RecentChangesButton.tsx`

- SP-93: **Undo latest change** shows for editors and admins. It says it is off, with the disabled state reported, when there is no change or an undo runs. It shows the number of changes. While an undo runs it says **Undoing**.
- SP-94: A click undoes the latest change at once, with no confirmation.
- SP-95: Hover or focus on the button opens a list. It closes about 0.18 seconds after the pointer leaves the button and the list, on Escape, on an outside click, on resize and on scroll. The list opens to the right of the button, flips to the left when it does not fit, and stays inside the viewport.
- SP-96: The list shows a loading line, then either an empty line or the changes. Each change has an icon by action (create, rename, move, slug, copy, delete), the page title, a description, the time in the interface locale and a running number.
- SP-97: The descriptions name the before and after values for rename, move (the space root has a name) and slug, and the title for delete. Create and copy have fixed text.
- SP-98: A click on a change undoes that change. All changes are off while an undo runs.
- SP-99: After an undo the change list, tree, space list and page data read again, a toast confirms, and, if the page that was undone is open and no longer exists, the person goes to the space home.
- SP-100: After a failed undo the list reads again and an error toast shows.
- SP-101: The list reads again on window focus and when the app reports that a page change happened.

## Sidebar dialogs

`web/src/app/sidebar/MoveDialog.tsx`, `CopyDialog.tsx`, `ChangeSlugDialog.tsx`, `CreateSpaceDialog.tsx`, `ImageStorageDialog.tsx`, `SpaceAssistantKeyDialog.tsx`, `PublishSpaceDialog.tsx`, `web/src/app/import/MarkdownImportDialog.tsx`, `web/src/app/assistant/SharedKeyPanel.tsx`

- SP-102: Every dialog here has a title, a close button with a label, Escape to close and **Cancel** or **Close** at the bottom. Focus returns to the opener.
- SP-103: **Move** lists every folder with indent by depth and the space root. The current folder is chosen at first. The action is off until another folder is chosen and while it runs. The label changes while it runs. On success the tree refreshes and the dialog closes. On failure the error shows in a toast.
- SP-104: **Copy to** lists only the spaces where the person can edit and starts at the current space. A change of space resets the target to the root and loads that space's tree. The `_templates` folder is not a target. A checkbox **Include children** is on by default. The action is off while the tree loads or a copy runs.
- SP-105: The **Change slug** dialog starts with the page's slug: the file name without the extension, or the folder name for an index page. It shows a preview of the new path. A slug accepts lowercase letters, digits and hyphens and starts with a letter or digit. The action is off for an invalid or unchanged value. Enter submits.
- SP-106: For a whiteboard or base, the dialog is **Rename** and accepts any valid file name, including spaces and Cyrillic letters. It refuses forbidden characters, an empty name and an unchanged name. The hint shows the extension.
- SP-107: A name conflict (409) shows a clear sentence. A missing page (404) shows a "not live" sentence. Other errors show the standard error text. All appear as toasts and the dialog stays open.
- SP-108: **New space** asks for a name, with focus in the field. On success it refreshes the space list and the session, closes and opens the new space. A result that arrives after the session changed is dropped.
- SP-109: **Image storage** has one switch between the store and the repository. The current value shows at first. The save is off until the value changes and while it runs. On success the space list refreshes and the dialog closes. A failure shows inline.
- SP-110: **Assistant key** (space admin) shows who set the shared key and when, never the key. An admin can replace it and remove it, and removal asks for confirmation. Failures show a message.
- SP-111: **Publish** shows the space visibility (private, instance, public). Publishing and unpublishing each ask for confirmation, and the confirmation says that anyone on the internet can read a published space. On success a toast shows and the space data refreshes.
- SP-112: When the space is public, the dialog shows the path address with **Copy**. It shows a subdomain field only when the instance has a sites domain, and a custom domain field with a hint that names the main host. A pasted URL keeps only its host. An invalid subdomain or domain shows a message and blocks save. The site options are off until the space is public.
- SP-113: The options are **Allow download**, **Allow assistant**, **Allow indexing** and a primary address choice. The primary address offers only addresses that are filled in. **Automatic** takes the custom domain first, then the subdomain. **Save** is off until something changes and while it runs. It sends one request. A conflict (409) becomes a sentence. A link opens the site appearance settings.
- SP-114: The publish dialog shows a loading line, and on failure a message with **Retry**. A save error stays inline.
- SP-115: **Import Markdown** asks for a destination space (editable spaces only, starting with the current one) and a folder in that space (the root and every folder with indent), then takes a folder or one zip file, by drop or by two buttons. The folder button shows only where the browser can pick a folder.
- SP-116: A drop of anything other than one folder or one zip shows a message and keeps the earlier choice. A chosen input shows its name and size. Before anything is sent, the dialog states the folder mapping, the attachment policy and the fixed limits.
- SP-117: **Import** is off without input, destination or while it runs. It sends the files and a retry key that changes with the input. On success the dialog closes and the person goes to the import report. The server's reason code picks a message. An unknown code gives a generic message.
- SP-118: A Markdown import ends cleanly when the dialog closes, the session changes or the person signs out: no later navigation, no later message. A sign-in failure (401) reaches the session once.
