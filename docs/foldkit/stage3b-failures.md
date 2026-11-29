# Foldkit stage 3B failure contract

Topic: `effect-folio-foldkit-frontend`

Status: failure contract before stage 3B product code and independent acceptance
checks. This document is not evidence that the implementation passes. The
source inventory was first recorded at `8392cc7`. It was rechecked against
merge commit `2c760cc`, which includes local main at `2f99917`.

Stage 3B transfers the space-shell frame, header frame, breadcrumbs, sidebar
frame, collapse and mobile drawer, resize, shortcuts, document title, and
presence projections to Foldkit. It retains the feature controls and page
renderers listed below as React islands. A separate author derives the checks.
The product author does not write or weaken the acceptance checks.

The [stage 3 design](stage3-design.md) is the contract for ownership and
lifetimes. The [stage 3A2 failure contract](stage3a2-failures.md) still applies
to session retirement, including preservation of unsynced work. Stage 3B must
not reopen that gate or add another session owner.

## Shell ownership and routes

| ID | Failure to detect |
|---|---|
| S3B-01 | A private space route mounts two shell frames, headers, sidebars, search listeners, or independently owned action sets. |
| S3B-02 | A home, page, folder, graph, or space-settings route loses its shell or mounts the wrong page. |
| S3B-03 | A public, share, invite, admin, trash, report, or other non-space route gains the private space shell or its listeners. |
| S3B-04 | A route transition leaves the former page's title, breadcrumb, actions, presence, dialog, or private text visible or interactive. |
| S3B-05 | A late publication, cleanup, command result, navigation, or toast from an old route or identity changes the current shell. |
| S3B-06 | Leaving and returning to the same path admits an old result because the route lifetime was reused. |
| S3B-07 | A query or hash change destroys a live editor, table, board, dialog, or its unsaved state when page identity is unchanged. |
| S3B-08 | A same-principal session refresh destroys the active editor or starts a second collaboration room. |
| S3B-09 | A private shell survives session retirement, admits another identity too early, or leaves a previous user's content in a slot. |
| S3B-10 | A ported shell responsibility still has both a React owner and a Foldkit owner, or a runtime flag selects between them. |
| S3B-11 | A retained island loses the shared auth, router, query client, settings, locale, toast, or assistant context, or creates another application React root. |
| S3B-12 | A shell change starts another notification socket, offline engine, assistant host, or page collaboration owner. |

## Layout and responsive frame

| ID | Failure to detect |
|---|---|
| S3B-13 | The header, sidebar, or main content overflows its viewport, creates a second outer scrollbar, or prevents the main area from scrolling. |
| S3B-14 | A narrow viewport hides the current page title, makes actions unreachable, or lets breadcrumbs overlap the properties control. |
| S3B-15 | At desktop or intermediate widths, long ancestors or titles push the current title and actions out of the header. |
| S3B-16 | A header menu, dialog, properties popover, or presence panel is clipped by the shell or appears below the editor toolbar. |
| S3B-17 | A phone drawer or its backdrop stays in front of desktop content after a breakpoint change. |
| S3B-18 | A transformed sidebar changes the viewport containing block for a fixed dialog or popover. |
| S3B-19 | Light or dark theme, zoom, or viewport resizing makes the frame or its controls unreadable or unusable. |
| S3B-20 | The properties target is missing, moves away from its place after the breadcrumbs, or loses the page's React context. |
| S3B-21 | An unready properties target renders a duplicate inline control, or a standalone page loses its existing inline fallback. |
| S3B-22 | Replacing or releasing a slot remounts a still-current editor or allows an old slot release to remove its replacement. |

## Collapse and mobile drawer

| ID | Failure to detect |
|---|---|
| S3B-23 | Desktop collapse does not persist in `sotai:sidebar-collapsed` or destroys retained sidebar state instead of hiding it. |
| S3B-24 | The phone drawer starts open after a load or persists its transient open state as a separate desktop preference. |
| S3B-25 | The header toggle or its shortcuts do not produce the existing desktop and mobile toggle behavior. |
| S3B-26 | A pathname navigation leaves the phone drawer open, including navigation from a tree row, star, search result, or another space. |
| S3B-27 | A query-only or hash-only change closes the drawer as if the pathname changed. |
| S3B-28 | The drawer backdrop does not close the drawer, blocks content while closed, or blocks the desktop view. |
| S3B-29 | Drawer and backdrop stacking, width, or scroll behavior prevents a user from reaching the sidebar or page controls on a phone. |
| S3B-30 | A collapse, drawer close, or route change leaves keyboard focus in a detached or hidden control with no usable destination. |
| S3B-31 | Reopening the frame loses the current tree, expanded navigation sections, or the active space. |
| S3B-32 | Blocked storage or an invalid stored collapse value crashes the shell or makes its controls unusable. |

The existing toggle changes both the saved desktop collapse value and the
transient phone drawer value. Each has a visible effect at its breakpoint.
Preserve that behavior unless the owner approves a change.

## Sidebar width and drag lifetime

| ID | Failure to detect |
|---|---|
| S3B-33 | The sidebar width is not saved to and restored from `sotai:sidebar-width`. |
| S3B-34 | A missing, invalid, or non-finite width fails to use 280 px, or a finite stored width is not clamped to 220–520 px. |
| S3B-35 | Dragging fails to update the sidebar and main area live, or allows a width outside 220–520 px. |
| S3B-36 | A pointer leaving the narrow handle interrupts an active drag before release. |
| S3B-37 | Left and right arrows do not change width by 16 px, Home and End do not select the bounds, or double-click does not reset to 280 px. |
| S3B-38 | An unrelated key is consumed, or the resize control lacks a localized name, keyboard focus, separator role, orientation, or current and bound values. |
| S3B-39 | The desktop resize handle is visible or intercepts input on the phone drawer or while the sidebar is collapsed. |
| S3B-40 | Drag listeners remain active outside a drag, or repeated drags install duplicate listeners. |
| S3B-41 | Mouse release, cancellation, collapse, route exit, breakpoint change, or session retirement leaves the resize cursor or selection effects behind. |
| S3B-42 | A late event from a finished drag changes a later shell's width or affects a replacement identity. |
| S3B-43 | A storage read or write failure prevents resizing or crashes the shell instead of retaining the usable in-memory state. |

## Shortcuts and search

| ID | Failure to detect |
|---|---|
| S3B-44 | Cmd/Ctrl+K fails in the shell, including in inputs and the editor, or lets the browser take the shortcut instead of opening search. |
| S3B-45 | Cmd/Ctrl+B toggles the sidebar after an editor or other handler has prevented the event, or while the target is an input, textarea, select, or editable content. |
| S3B-46 | Cmd/Ctrl+B with Shift or Alt toggles the sidebar, or a valid unmodified shortcut outside an editor fails to toggle it. |
| S3B-47 | Alt+T does not work inside the editor, uses the typed character instead of `KeyT`, or allows the character to enter the document. |
| S3B-48 | Alt+T with Meta, Ctrl, or Shift toggles the sidebar, or its capture handler fails to prevent and stop the valid event. |
| S3B-49 | A shortcut or search request is handled twice after a route change, shell remount, or identity change. |
| S3B-50 | Shell shortcuts or search listeners remain active on a public or other non-shell route, or after retirement. |
| S3B-51 | Header search and Cmd/Ctrl+K do not open the existing QuickSwitcher with an empty initial query. |
| S3B-52 | A tag or `sotai:search-request` loses its query, including nested or non-ASCII tags, or opens the wrong space. |
| S3B-53 | Opening search again retains an unrelated prior query, or a late request from an old shell opens private search in a new identity. |
| S3B-54 | Moving the trigger duplicates or removes QuickSwitcher search, saved-search, recents, keyboard, or close behavior. |
| S3B-55 | Search or a menu loses focus handling, traps keyboard users, or leaves focus on a removed trigger after close. |

## Breadcrumbs and page metadata

| ID | Failure to detect |
|---|---|
| S3B-56 | A real page, a home page resolved from `index.md`, a synthetic folder, or a graph publishes the wrong page ID, path, title, or icon. |
| S3B-57 | A home page uses the absent URL page parameter instead of its asynchronously resolved real page ID. |
| S3B-58 | A synthetic folder, unresolved page, or local-only page enables a server-only page action, rename, or icon mutation. |
| S3B-59 | Table view metadata or file-page action metadata remains from the previous page or is lost on the current page. |
| S3B-60 | Space and ancestor labels use the wrong tree, expose a different space, or show a folder name where the paired page title is required. |
| S3B-61 | The home crumb loses its accessible name or navigation, including when its visual label is truncated. |
| S3B-62 | An ancestor resolves to a page but navigates to a folder, or its 404 fallback fails to navigate to the synthetic folder. |
| S3B-63 | An ancestor resolve error other than 404 navigates anyway, hides the localized error, or changes the current route. |
| S3B-64 | A late ancestor lookup from a retired route or identity navigates the current user. |
| S3B-65 | Rename is available without the existing space editor permission, for a synthetic or local page, or for a file page. |
| S3B-66 | Rename loses focus, accepts an empty title, commits on Escape, or fails to commit a changed trimmed title on Enter or blur. |
| S3B-67 | A successful rename or icon change fails to update the header and shared page/tree data, or a failed change leaves the optimistic title without an error or rollback. |
| S3B-68 | An old rename or icon completion changes the current route's header, cache, toast, or document title after its lifetime ends. |

## Header actions and feature islands

| ID | Failure to detect |
|---|---|
| S3B-69 | Desktop and phone layouts expose duplicate visible page actions, retain stale buttons after navigation, or omit an action from the active layout. |
| S3B-70 | A no-page or local-only route enables history, page star, share, export, access, or another server-only page operation. |
| S3B-71 | A no-page route loses the existing space timer, or a local page exposes a server page timer. |
| S3B-72 | A viewer or editor gains or loses history, restore, share, export, access, star, or form creation contrary to the existing feature permissions. |
| S3B-73 | A file page exposes ordinary export or inline rename instead of its existing open/download actions and permission-gated replacement. |
| S3B-74 | A table page's export control receives another page's active view or saved views. |
| S3B-75 | A retained action loses its query invalidation, pending/error state, dialog, focus, or server authorization check. |
| S3B-76 | Moving the frame duplicates a notification bell, connectivity indicator, assistant control, user menu, or their existing hosts. |
| S3B-77 | A feature action or dialog remains open with the old page's data after a page or identity transition. |
| S3B-78 | A page-specific control is recreated on an unrelated shell update, discarding its active dialog or draft. |

## Presence projection

| ID | Failure to detect |
|---|---|
| S3B-79 | Document, board, or table presence is not projected from the active page, or another page's people remain visible. |
| S3B-80 | The indicator appears for fewer than two people, omits the local user, or shows duplicate signed-in users from multiple tabs. |
| S3B-81 | Anonymous clients collapse into one person, malformed awareness data crashes the view, or the existing self-first and name ordering changes. |
| S3B-82 | A presence change between initial read and subscription is missed, or a former page's publication or null cleanup clears the new page. |
| S3B-83 | Names, optional usernames, self label, count, or accessible summary do not match the current people. |
| S3B-84 | Hover, focus, click, Escape, or pointer travel between trigger and panel makes the presence list unusable. |
| S3B-85 | The presence panel is clipped, runs beyond the viewport, cannot scroll a long list, or remains positioned at stale coordinates after scroll or resize. |
| S3B-86 | A presence close timer, event listener, or panel survives its owning page or session, or affects a later panel. |
| S3B-87 | The native projection adds another awareness, Y.Doc, persistence, or socket owner instead of consuming the existing page publication. |

## Document title and remembered space

| ID | Failure to detect |
|---|---|
| S3B-88 | The current page or space title is missing, stale, or overwritten by a late result from the previous page. |
| S3B-89 | A rename or metadata update does not reach the document title, or two owners race to write it. |
| S3B-90 | Public, share, invite, admin, or other non-shell routes lose their existing title or public metadata policy when the private shell changes. |
| S3B-91 | A retired identity's title remains visible during the gate or replaces the next identity's title. |
| S3B-92 | The current space is not remembered on a space route, or a failed storage operation crashes navigation. |
| S3B-93 | Root navigation trusts a remembered space without validating current access, or exposes a previous identity's inaccessible space. |

## Retained navigation and editor behavior

| ID | Failure to detect |
|---|---|
| S3B-94 | Frame transfer loses the space switcher, stars, tags, recents, tree, creation/upload actions, settings, or their existing permissions and errors. |
| S3B-95 | A frame transition duplicates their state owners or loses shared cache invalidation, tree refresh, offline pages, or cross-space navigation. |
| S3B-96 | A sidebar or header change unmounts a current page renderer, resets selection or editing state, or duplicates an editor or collaboration connection. |
| S3B-97 | Existing editor-private CodeMirror widget roots or their teardown are removed or replaced as part of the application shell port. |
| S3B-98 | A feature dialog, menu, portal, or page renderer no longer receives the contexts, route inputs, or stable target it needs. |
| S3B-99 | The Markdown import action loses its editor permission gate, current-space input, destination choices, or report navigation. |
| S3B-100 | A frame update removes a reading-mode attachment prompt or sends its files to a different page. |
| S3B-101 | Switching from reading mode to attach files loses the current viewport or sends a read-only or shared-page attachment. |
| S3B-102 | Synchronous logout or identity retirement leaves the old native shell, page title, breadcrumbs, presence names, or other private header content visible or interactive, or a delayed old mount restores it. |
| S3B-103 | Startup or a route loads unrelated React island code eagerly, preventing the islands from remaining separate on-demand chunks. |
| S3B-104 | A deferred island loses the localized loading fallback or mounts after its route or identity retires. |
| S3B-105 | An admitted board or table stays loading or fails to open its collaboration connection after its page and session are ready. |
| S3B-106 | The dev server leaves the `/events` WebSocket upgrade pending and prevents another same-origin WebSocket from opening. |

## File inventory

The inventory is a plan, not a claim that these files have been changed. Recheck
paths and ownership before implementation. New native shell files have no fixed
names yet. Move one responsibility at a time
and remove its old owner in the same slice.

| Area | Files and planned work |
|---|---|
| Native shell | Add the Foldkit shell submodel, view, update, commands, and scoped subscriptions under `web/src/app/fk/`. Keep serializable model and port data free of DOM nodes, React nodes, callbacks, query clients, and Y.Docs. |
| Root integration | Adapt `web/src/app/fk/root/{model,message,update,view,commands,subscriptions,bridge,ReactIsland,islandRoute,program}.ts` or `.tsx` as applicable. Keep one application island mechanism and version route and identity publications. |
| Existing frame | Transfer frame and listeners from `web/src/app/Shell.tsx`; retain the page publication and properties-slot boundaries needed by islands. Transfer header grouping and breadcrumbs from `web/src/app/header/{Header,Breadcrumbs,SearchBox,PagePresence}.tsx`. |
| Sidebar frame | Transfer frame, collapse, drawer, and resize ownership from `web/src/app/sidebar/{Sidebar,SidebarResizeHandle}.tsx` and `sidebarWidth.ts`. Keep navigation features in their existing islands. Preserve the storage behavior in `web/src/app/hooks.ts` and `lastSpace.ts`. |
| Projections | Adapt `web/src/app/presence.ts`, `web/src/app/header/propertiesSlot.ts`, and the current publishers in `routes/{PageContent,FolderView,SpaceHome,TablePageView}.tsx`, `graph/GraphPage.tsx`, `web/src/editor/index.tsx`, and `web/src/diagrams/BoardCanvas.tsx` only as needed to pass current route-lifetime data. Keep collaboration ownership in the page islands. |
| Title | Preserve the existing root metadata owner in `web/src/app/fk/root/metadata.tsx` and its update/view integration. Do not add a competing title writer. |
| Search | Transfer the shell listener and trigger; preserve the `web/src/markdown/searchEvent.ts` request contract and `web/src/app/switcher/QuickSwitcher.tsx` dialog behavior. |
| Request boundary | Preserve GET-only retry and unknown write outcomes in `web/src/app/{api,api-transport}.ts`; the existing retry wait remains abortable. |
| Ingest boundary | Preserve the sidebar entry and retained `web/src/app/import/MarkdownImportDialog.tsx`. Keep `web/src/editor/{CodeMirrorHost,ReadingAttachments}.tsx`, `attachments.ts`, `uploads.ts`, and `viewport.ts` with the editor island. |
| Styling and text | Reuse `web/src/styles.css`, theme stores and styles, and `web/src/app/i18n/{en,uk}.json` with `register.ts` as needed. Keep both languages and existing accessibility names. |
| Independent checks | Retarget or replace relevant checks in `web/src/app/Shell.headerButtons.test.tsx`, `header/Breadcrumbs*.test.*`, `header/PagePresence.test.tsx`, `presence.test.ts`, `sidebar/sidebarWidth.test.ts`, `lastSpace.test.ts`, and root scene/runtime/story tests. Check retained feature tests and real-browser behavior as well. A separate author owns these checks. |

`web/src/app/sidebar/Sidebar.tsx` is already over the repository's staged-file
token limit after the main merge. If a growing edit needs a structural split,
obtain approval for that move; do not bypass the hook.

## React islands retained in 3B

In this table, abbreviated paths are relative to `web/src/app/`.

| Island or boundary | Responsibility retained |
|---|---|
| `web/src/app/switcher/QuickSwitcher.tsx` | Search dialog, saved searches, existing recents behavior, and its feature actions. The shell trigger and listener move in 3B; native navigation-section and recents state belong to 3C. |
| `web/src/app/sidebar/{SpaceSwitcher,StarredSection,TagsSection,RecentChangesButton,PageTree,TreeRow}.tsx`, sidebar dialogs, and `import/MarkdownImportDialog.tsx` | Space switcher, stars, tags, recents, page tree and rows, create/upload/template and Markdown import actions, and their dialogs. Navigation sections move in 3C and the tree in 3D. |
| `web/src/app/header/{HistoryButton,PageTimer,PageAccessButton,StarButton,CreateFormButton,NotificationsBell,ConnectivityIndicator}.tsx`, `share/ShareButton.tsx`, `export/ExportMenu.tsx`, `files/ReplaceFileButton.tsx`, and `page-meta/PageIconPicker.tsx` | Page-specific controls and their menus or dialogs. The native header owns grouping and lifetime. |
| `web/src/app/routes/{SpaceHome,PageView,PageContent,TablePageView,FolderView}.tsx`, `graph/GraphPage.tsx`, `settings/SpaceSettingsPage.tsx`, `web/src/editor/{index,CodeMirrorHost,ReadingAttachments}.tsx`, and `web/src/diagrams/BoardCanvas.tsx` | Page routes and their editor, reading-mode attachments, table, board, and file views. Home and folder listings move in 3E; page renderers remain islands. |
| `web/src/app/properties/PropertiesPanel.tsx` and `FolderActions.tsx` | The properties control and popover retain their React context through the shell's stable target. Folder actions and their dialogs remain with the folder island. |
| `web/src/app/auth/UserMenu.tsx`, `assistant/AssistantHost.tsx`, `DemoBanner.tsx`, and `offline/OfflineRuntime.tsx` | User menu, assistant, demo banner, notification and offline feature consumers, and utility hosts retain their established scopes. Foldkit remains the session and resource owner from 3A2. |
| `web/src/editor/react-host.ts` and editor widget modules | Existing CodeMirror widget roots and their private routing remain until stage 5. They are not new application island roots. |

The design's shipping-slice table assigns recents state to 3C. Its later
QuickSwitcher note also says the recents owner moves without naming a slice.
This inventory follows the slice table: 3B transfers the search trigger and
listener, and preserves the existing recents owner until 3C.

Feature islands share the existing application React tree and providers. A
stable logical island keeps its target and inputs across unrelated shell
updates. Page identity and session retirement still end the appropriate island.
Do not copy feature data into a second shell cache or add a second feature
owner while these islands remain.

## Independent verification

An independent author maps the failure IDs to checks before claiming 3B
acceptance. Scene and story checks cover state transitions, scoped subscriptions,
route and identity lifetimes, out-of-order publications, slot replacement, and
storage failures. They do not prove React context, layout, focus, or editor
behavior by themselves. Apply the repository's TLA+ source-binding rule to
concurrent lifecycle claims; the 3A2 teardown model alone does not prove the
new shell.

Run the relevant existing and independently authored checks with bounded
execution, plus product typecheck and build. In a real browser, exercise
representative phone, intermediate, and desktop widths; light and dark themes;
keyboard shortcuts in a real editor; drawer navigation; resize and reload;
menu and portal focus; page transitions; and presence from multiple clients.
Capture a repeatable trace, recording, or screenshots, the exact command, and
the tested commit. Check runtime-dependent behavior in the built container.
A passing component check does not replace this browser evidence.
