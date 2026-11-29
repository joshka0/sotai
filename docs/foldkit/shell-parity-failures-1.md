# Shell parity failure list, part 1: sizing, sidebar frame and page tree

Contract for the stage that replaces the React components that `web/src/app/fk/shell/ReactIslands.tsx` still portals into the native shell. It lists what each React component does that a native version must keep. `docs/foldkit/stage3b-failures.md` already covers the shell frame, header layout, shortcuts, breadcrumbs and island lifetimes (S3B-01 to S3B-78) and is not repeated here. The page content (`children`), the editor, the table, the board and bases are out of scope. An independent author turns this list into tests. The implementer does not write them.

Parts: this file (sizing, sidebar frame, space switcher, space menu, page tree), `shell-parity-failures-2.md` (tree row, drag and drop, starred, tags, agent, recent changes, sidebar dialogs), `shell-parity-failures-3.md` (user menu and its dialogs, notifications, connectivity, timer, icon picker), `shell-parity-failures-4.md` (page actions, share and access, history, export, help, new page, new base, banner, offline runtime, known React gaps).

Rules for all parts:

- "Viewer" means a person who cannot edit content. "Editor" can edit pages. "Admin" can manage members of the space. An instance admin is a separate role.
- "Phone layout" means a viewport narrower than the `md` breakpoint (768 px).
- A confirmation can be a native dialog or a browser dialog. The behaviour is the same: Cancel changes nothing.
- A dialog that closes returns focus to the control that opened it, unless that control no longer exists.
- Each user-visible string comes from the English and Ukrainian bundles. SP items that say "in both languages" need a Ukrainian check.

## Sizing

Line counts are non-blank, non-test lines of the files listed in each row. Hook counts are call sites in those files. Every row also uses `lucide-react`, TanStack Query, React Router and react-i18next. The last column lists the other third-party React libraries. The Query hooks are the data layer that a native version must replace.

| Component group | Lines | useState | useEffect | useQuery | useMutation | Other libraries |
|---|---|---|---|---|---|---|
| Sidebar frame and space menu (Sidebar, SpaceSwitcher, NewPageMenu, GraphLink, AssistantButton, StarButton) | 855 | 7 | 0 | 5 | 4 | HeroUI via the kit |
| Page tree, rows, drag and drop (PageTree, TreeRow, helpers, live refresh) | 1926 | 8 | 4 | 1 | 8 | none: drag and drop is the browser's own |
| Starred, tags, agent, recent changes | 695 | 1 | 3 | 5 | 2 | none |
| Sidebar dialogs (move, copy, slug, space, tag, image storage, key, publish, Markdown import, shared key) | 1296 | 17 | 2 | 8 | 11 | HeroUI Pro drop zone and native select |
| User menu and its dialogs (settings, tokens, Confluence, assistant, report, tour) | 1955 | 30 | 5 | 9 | 10 | driver.js |
| HelpModal | 58 | 0 | 0 | 0 | 0 | HeroUI modal |
| DemoBanner and Brand | 31 | 0 | 0 | 0 | 0 | none |
| ConnectivityIndicator | 128 | 1 | 0 | 0 | 0 | none |
| NotificationsBell | 410 | 3 | 2 | 1 | 2 | HeroUI Badge, HeroUI Pro native select |
| PageTimer (with store, chime, math) | 663 | 7 | 7 | 1 | 1 | none: uses the Web Audio API |
| PageIconPicker and emoji picker | 348 | 2 | 1 | 1 | 2 | none |
| Page actions (HeaderActions, history, access button, form button, file replace, export) | 968 | 5 | 2 | 4 | 3 | HeroUI Pro Timeline, HeroUI Pro native select |
| Share and access (ShareButton, NodeAccessDialog, InviteDialog, access block) | 634 | 14 | 1 | 5 | 2 | HeroUI date picker, `@internationalized/date`, HeroUI Pro native select |
| NewBaseDialog, SaveAsBaseDialog | 403 | 7 | 0 | 1 | 2 | none |
| NewPageFlow, NewPageDialog, task board create | 174 | 4 | 0 | 1 | 0 | none |
| OfflineRuntime | 55 | 0 | 3 | 0 | 0 | none |
| HeaderProjection | 26 | 0 | 1 | 2 | 0 | none |
| Shared kit all of the above use (Menu, Modal, ConfirmDialog, Toast, Select, form fields) | 1004 | 2 | 1 | 0 | 0 | HeroUI, HeroUI Pro |
| Total | 11629 | 108 | 32 | 44 | 47 | |

HeroUI Pro components found in scope. The licence bars reuse, so each needs a Foldkit rebuild:

- Timeline (`@heroui-pro/react/timeline`): the version list of the history panel.
- Drop zone (`@heroui-pro/react/drop-zone`): the folder and zip drop area of Markdown import.
- Native select (`@heroui-pro/react/native-select`), through the shared `Select`: used by export, access, invite, copy, publish, Markdown and Confluence import, notifications, new page. Every one of those selects needs a native rebuild.

Plain HeroUI (not Pro) is also in the kit: Popover (menus), Modal, AlertDialog, Toast, Button, Badge, Checkbox, date picker, calendar and more. Check its licence terms before you reuse any of it.

Boundaries with page content. The kit, the toast host, `EmojiPicker` and `Markdown` (used by history preview) are shared with the editor and the page views. The native stage rebuilds the parts the shell needs. `ShareButton`, `ExportMenu` and `HistoryPanel` take no input from page content except the header information that the page publishes (page id, path, title, table views, file flag, icon).

## Sidebar frame

`web/src/app/sidebar/Sidebar.tsx`

- SP-01: The sidebar header shows the space switcher, a star for the current space and, for an editor or admin, a space menu and a new page menu. A viewer sees only the switcher and the star.
- SP-02: An editor or admin sees a primary **New page** button under the header. A viewer does not.
- SP-03: A **Space home** row links to the space root. It looks current when no page and no folder is open.
- SP-04: The starred section, the page tree, the agent section (admin only), the tags section and the graph link sit in one scrolling list named by the page tree label. The header, the account area and the buttons below it stay fixed.
- SP-05: An editor or admin sees the **Undo latest change** control below the list. A viewer does not.
- SP-06: The assistant button shows only when the assistant is enabled for the person. It shows a spinner while a run is going, also when the assistant panel is closed. It reports its expanded state.
- SP-07: The user menu is the last row of the sidebar.
- SP-08: A tap on a tag or on the graph link closes the phone drawer. A tag tap also opens the quick switcher with that tag as the query.
- SP-09: The graph link shows as the current page while the graph route is open. Its accessible name has the title and the hint.
- SP-10: A new space-level item that comes from the top **New page** button, the new page menu, the upload or a template goes to the current context: the folder that holds the open leaf page, inside an open folder, inside an index page (also one with no children yet), or the root when nothing or the space home is open.
- SP-11: The target folder comes from a fresh read of the tree, not the cache, merged with pages made on this device. If a dialog must open at once, it uses the cached tree and shows the folder from there.
- SP-12: A created page lands after the last sibling. If ordering fails, the page still exists and no error shows. A page made offline is last by construction.
- SP-13: After creation the person lands on the new page and the tree refreshes. A page made offline shows a toast that it exists only on this device.
- SP-14: A kind that cannot be made offline shows an "unsupported offline" toast. Any other failure shows the creation error text.
- SP-15: **Upload a file** opens a file picker for `.pdf`, `.docx`, `.xlsx` and `.pptx` only. The picked file goes to the target folder, the page opens and the tree refreshes. A failed upload shows an error toast. The same file can be picked twice in a row.
- SP-16: **From template** items appear only when the `_templates` folder has pages and the person can edit. A template creates a page in the target folder and opens it.

## Space menu

`web/src/app/sidebar/Sidebar.tsx`, `web/src/app/sidebar/MembersDialog.tsx`

- SP-17: An editor sees **Import Markdown** in the space menu. An admin also sees **Members**, **Site settings**, **Assistant key**, **Publish**, **Image storage** and **Trash**. A viewer has no menu.
- SP-18: **Site settings** opens the space settings route. **Trash** opens the trash route for this space.
- SP-19: **Members** opens the access dialog for the space itself (see the access section in part 4).
- SP-20: Each item closes the menu before it opens its dialog or route.
- SP-21: Dialogs that the menu opens (members, assistant key, publish, Markdown import, image storage, new base) each close on their own close action. The new base dialog opens at the target folder from SP-10.

## Space switcher

`web/src/app/sidebar/SpaceSwitcher.tsx`

- SP-22: The trigger shows a letter tile, the space name with a title tooltip and the page count. While spaces load it shows **Loading**. A long name truncates and does not push the buttons out.
- SP-23: The menu has a search field that has focus on open. It filters by name and slug without case. **No spaces** and **No matches** show for the two empty cases.
- SP-24: Starred spaces list first, then the rest, each with its page count. A click on a row opens that space root and closes the menu.
- SP-25: Each row has a star toggle with the pressed state and a label that names the action. Pressing it does not open the space and does not close the menu.
- SP-26: The space list refreshes on window focus and every 30 seconds, but not while the tab is hidden.
- SP-27: **New space** opens a dialog (part 2).

## Page tree

`web/src/app/sidebar/PageTree.tsx`, `web/src/app/sidebar/TreeRowIcon.tsx`, `web/src/app/sidebar/TreeRowPill.tsx`, `web/src/app/sidebar/treeUtils.ts`, `web/src/app/sidebar/treeReveal.ts`, `web/src/app/sidebar/treeLive.ts`, `web/src/app/sidebar/reorderPages.ts`

- SP-28: While the tree loads, a loading line shows. If it fails, an error line shows with **Retry**, and Retry reads again. An empty tree shows an empty state.
- SP-29: The tree hides the `_templates` folder and the agent folder at the top level. A same-named page deeper stays visible.
- SP-30: A tree that has a synthetic empty-path root (an imported repository) shows that root's children at the top level. A page named `index` stays a normal page.
- SP-31: A row shows an icon by kind: folder, page icon emoji (which wins over the kind), board, table, pdf, spreadsheet, presentation, document, form, base. A leaf row of a kind other than page shows its kind as a small label.
- SP-32: Two siblings with the same title show their file names to tell them apart. A row's tooltip shows the title and the path when they differ.
- SP-33: The row of the open page, or of the open folder, is marked current.
- SP-34: A node with children shows a pill with the child count and an expanded state. Its label names the node, the count and the word page or pages. The pill toggles the node without opening the page.
- SP-35: A click on a row opens a page at its page route and a folder at its folder route, unless the title is being renamed. A folder or a page with children also opens in the tree. A click on such a row that is already current toggles it in the tree and does not navigate. This differs from React on purpose: the operator asked for it on 2026-11-04.
- SP-36: The set of open nodes is stored per space in the browser and survives a reload.
- SP-37: When a page is created or opened with a reveal request for this space, the tree opens every ancestor and scrolls the row to the middle of the list. The request waits until the tree holds the page. A request for another space does nothing.
- SP-38: The tree reads again on window focus and every 30 seconds while the tab is visible, so a change made in another tab shows up.
- SP-39: A live tree signal for a space refetches only that space, after a short random delay. A burst of signals makes one refetch. A signal whose counter went down (server restart) still refreshes. Signals without a space or in an unknown shape do nothing. After a reconnect, each tree that is on screen refetches once.
- SP-40: A live refetch does not disturb a rename in progress, a drag in progress or the open state of nodes, and does not flicker when the tree is the same.
- SP-41: Level order follows the server order for pages with an explicit order. A page or folder without an order stays after the sibling that precedes it by title. Moving one page one slot never sends an untouched folder to the bottom.
- SP-42: A page made offline shows in the tree, merged with the server tree, with a cloud-off marker that has a text label.
- SP-43: Rows are taller on a phone than on a larger screen.
