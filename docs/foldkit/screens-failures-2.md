# Foldkit screens: failure list for the invite screen and the space settings page

Contract for the second screens batch of ADR 0030. An independent author turns this list into tests. The implementer does not write them. The React files in `web/src/app/invites` (`AcceptInviteView.tsx`) and `web/src/app/settings` state the wanted behaviour until they are removed. This list names how the native screens can fail.

Secrets stay out of the Model, Messages and Command args. The invite token in the route is not such a secret: the address bar shows it, and the route holds it. A password that the user types is one: it stays in its DOM input. The settings page holds no secret.

## Invite screen (`/invite/:token`)

The route is public. It reads the session phase of the root and needs no session to load.

### Loading and the invite

- IN-01: While the session is `Checking` or `Retiring`, or while the invite loads, the screen shows the loading text and no form. It makes no accept request.
- IN-02: A session in `Retiring` with the reason `Logout` shows the signing out text and nothing else.
- IN-03: The screen reads `GET /api/invite/:token` once per visit, with no session credentials and with no retry. The token in the request is the one in the route, URL-encoded.
- IN-04: A failed read (network error, 5xx, an answer that is not shaped as `InvitePublicInfo`) shows the load failed text. It shows no form and no Continue.
- IN-05: A 401 on the invite read does not sign the visitor out and does not start a session retirement: the route is public.
- IN-06: A 404 or 403 on the invite read shows the load failed text, not the not found screen.
- IN-07: An invite with `valid: false` shows the text of its reason: expired, revoked, exhausted. A missing or unknown reason shows the not found reason text. The screen shows no form.
- IN-08: A late invite answer for another token (the user moved to a second invite link) is dropped. A late answer after the user left the route changes nothing.
- IN-09: A language change redraws every text of the screen in the new language, with no reload and no new request.
- IN-10: The document title is the product name. The screen has one `h1` when it shows the form.

### Signed-out form

- IN-20: The heading names the person who invited. When the invite has spaces, the intro lists each as the space name in guillemets with the role label, in the invite's order. With no spaces the intro does not show.
- IN-21: Name, username, email and password are required. The submit button stays off while the name is blank after trimming, the email is blank after trimming, the password is shorter than 8 characters, or the username fails `usernameSchema`.
- IN-22: A username that starts with one or more `@` is valid when the rest is valid. A bare `@` and a single letter are invalid. `@ab` is valid.
- IN-23: The hint "will be saved as" shows only when the normalized username differs from the trimmed input.
- IN-24: The username field takes at most 40 characters. The request carries the normalized username, not the typed one.
- IN-25: An invite that pins an email shows that address in a field that is off, with the pinned hint as its title. The request carries the pinned address. An invite with `email: null` lets the user type one.
- IN-26: The name field takes the focus when the form appears.
- IN-27: The password never enters the Model, a Message, a Command argument or the document title. A typed password stays in its input across a failed submit, a redraw and a language change. The submit enabled state follows its length.
- IN-28: The password field is `type=password` with `autocomplete=new-password`. The email field is `type=email` with `autocomplete=email`. The name field has `autocomplete=name`.

### Accept

- IN-30: A press of the submit button, or Enter in a field, sends one `POST /api/invite/:token/accept` with name (trimmed), email (trimmed), password and the normalized username. It sends nothing while a form value is invalid.
- IN-31: A second submit while one is pending sends nothing. The button shows the accepting text and is off. Enter in a field sends nothing either.
- IN-32: A failed accept shows an alert with the error text (the server's own words for a known status, else the accept failed text). The form keeps every typed value, the button turns on again, and a new submit sends a new request.
- IN-33: A refused accept (400, 403, 409, 422) shows that status's text and leaves the visitor on the invite route.
- IN-34: A success whose body has no valid `user` does nothing: no navigation, no theme change. The form stays.
- IN-35: A success navigates with a history replace to `/s/<first space>` of the answer's memberships, or to `/` when the answer has none. Then the session refreshes. The user does not land on the invite route by Back.
- IN-36: The theme resets to `system` only when the navigation goes ahead. A late success after the user left the route, after a later invite visit or after a changed session identity does not navigate and does not change the theme.
- IN-37: A success that arrives after the session moved to the new user (generation plus one, same user id) still navigates once.

### Signed-in visitor

- IN-40: A signed-in visitor with a valid invite sees the signed-in text with their name, the new account text and a primary **Sign out**. It shows no form and no **Continue**: the server has no route for an existing account to accept an invite (operator decision, 2026-11-05).
- IN-44: **Sign out** asks the session logout once. It sends no accept request. While the sign out runs, the screen shows the signing out text.
- IN-45: A Guest phase (signed out) shows the form. An `Authenticated` phase that changes while the screen is open (a sign in in another tab, a sign out) redraws to the matching view with the typed values kept.
- IN-46: An invalid invite never shows **Sign out** to a signed-in visitor, only its reason.

### Layout and all

- IN-50: At phone width the card stays inside the frame with no horizontal scroll, and a long name, space name or error text wraps.
- IN-51: The screen renders with no React root in its subtree. Light and dark themes use the existing tokens.
- IN-52: A route change during a pending request drops the late result, including the error.

## Space settings page (`/s/:space/settings`)

### Access and roles

- SS-01: A viewer with a role below admin in the space sees the no access text and a link back to the space. The link navigates inside the app, with no document load. The screen makes no appearance, public settings or tree request.
- SS-02: The role is the session's membership role for the space, else the `myRole` of the space list. While the membership is unknown and the space list loads, the screen shows the loading text, not the no access text.
- SS-03: A viewer with no role in the space sees the no access text. A role of admin or above sees the page.
- SS-04: A change of role while the page is open (a refreshed session) redraws to the matching screen. A demotion removes the editors, and unsaved drafts are not sent.
- SS-05: A 401 on any settings request signs the visitor out through the session retirement, as every private screen does. A late result of the retired session changes nothing.
- SS-06: The page title (document) is the settings title. It follows a language change, and the next route replaces it.

### Loading and failure

- SS-10: While the appearance files load, the page shows the heading, the space name and the tabs, and a loading text. It shows no editor.
- SS-11: The heading names the space by its list name, else by its slug.
- SS-12: A failed appearance read shows its error text with a **Retry** that asks again. A second press while the request runs sends nothing.
- SS-13: A 403 on the appearance read shows the files forbidden text and no **Retry**. The Site tab then shows only the publication card, with no SEO form and no save bar. The other two tabs show no editor.
- SS-14: A 404 (a space that does not exist) shows the error text with **Retry**, not the not found screen.
- SS-15: The appearance, public settings and space list use the query keys `['space-appearance', space]`, `['space-public-settings', space]` and `['spaces']`. The space list and the tree are fresh for 30 s, so the sidebar and this page ask once.
- SS-16: A late result for another space (the user moved from one settings page to another) is dropped. A late result after the user left the route changes nothing.
- SS-17: A failed read never shows stale drafts as saved. Data that arrived stays on screen over a later failed refetch.

### Tabs

- SS-20: The tabs are **Site**, **Site appearance** and **PDF**, in that order. The address `?tab=site|appearance|pdf` selects one. A missing or unknown value selects Site.
- SS-21: Selecting a tab replaces the `tab` query in the address and keeps the other query keys. The selection follows Back and Forward.
- SS-22: Arrow keys move between the tabs. The selected tab has `aria-selected`.
- SS-23: A tab whose files have unsaved edits shows the dirty bullet after its label.
- SS-24: Drafts survive moving between tabs and a reload of the data that does not touch them.
- SS-25: A different space is a different editor: its drafts, conflict and outcome start empty.

### Site tab: publication

- SS-30: The publication card shows the visibility label, the addresses (path, and subdomain and domain when the response has them) and the needs-public hint when the space is not public.
- SS-31: When the space is public each address is a link that opens in a new tab with `rel="noopener noreferrer"`. When not, each is plain text.
- SS-32: The indexing switch and the primary address select are off while the space is not public and while a save runs. A subdomain or domain option is not offered when the response has no such address, unless it is the chosen one.
- SS-33: A change of indexing or of primary address sends one `PUT public-settings` with the loaded settings and that one change. A second change while one is pending sends nothing.
- SS-34: A saved change shows the saved toast, and the card shows the answer. A failed save shows the error toast and the card keeps the old value.
- SS-35: A failed public settings read shows the load failed text and no switches. **Change** is off until the settings load.
- SS-36: **Change** opens the native publish dialog of the sidebar. It opens no second copy, and no two dialogs stack: with a dialog open, or with no session, the request is dropped.
- SS-37: The card shows the answer the dialog saved, with no extra request while the data is fresh.

### Site tab: search and link cards (`site.json`)

- SS-40: The fields show the values of `site.json`: title (max 80), tagline (max 160), description (max 300), language, and the three images. The title placeholder is the space name.
- SS-41: An edit sets or removes that key of `site.json` and keeps every other key, including keys the page has no field for. Emptying the last key leaves an empty draft, which is no file.
- SS-42: A `site.json` that is not an object or not JSON turns every field off and shows the invalid JSON text. No edit rewrites it.
- SS-43: A field whose value fails the contract schema shows `aria-invalid` and one alert that names the fields. Save is off while any field is invalid.
- SS-44: The description counter shows the length and the soft limit, and turns to the warning colour above the limit.
- SS-45: The language select shows the known languages, the default and **Other**. A code outside the known list shows **Other** with the code in a text input. A custom code is trimmed and checked, and a bad one shows the invalid language text.
- SS-46: The three image fields offer the uploaded files, a missing file name as a "missing" option (so the select does not lie), **Upload** and **Remove**. All three are off while the file is locked.
- SS-47: The search result and link card previews show the title, description (tagline when empty), host, favicon and social image from the values being edited, truncated as before.
- SS-48: The robots.txt and sitemap.xml links show when public settings loaded, and open in a new tab.
- SS-49: The file's warnings from the server show under the SEO intro.

### Appearance tab

- SS-50: The stylesheet editor shows the draft or the stored `site.css`. It is a code editor with an accessible name, line numbers and no Tab trap.
- SS-51: Typing in the editor makes a draft of `site.css` and nothing else. A change of the stored text from outside (reload after a conflict) shows in the editor and does not send a draft back.
- SS-52: The warnings of the sanitizer for the draft show in a status list. The warnings of the server show under the intro.
- SS-53: The hooks list shows the six hooks.
- SS-54: With a public space the preview is the public site in a same-origin frame. The draft CSS goes in the frame head after 250 ms of quiet, last in head, and turns the saved stylesheet off. A navigation inside the frame is picked up again.
- SS-55: With a space that is not public the preview shows the needs-public text and no frame.
- SS-56: A frame that is not reachable (not loaded, other origin) does not throw.
- SS-57: The editor is not rebuilt when the page redraws for another reason, and the caret and undo history stay.

### PDF tab

- SS-60: Header, footer and print stylesheet each have their own editor and warnings. The header and footer are HTML editors with their placeholder text.
- SS-61: A placeholder chip inserts its text at the caret of its own editor (replacing a selection), puts the caret after it and leaves the other editor alone.
- SS-62: **Upload logo** uploads the file and inserts an `img` tag with the asset name at the caret of that editor.
- SS-63: **Test PDF** with unsaved PDF drafts saves first, then opens the PDF of the home page in a new tab. A refused or conflicting save opens nothing and closes the tab it opened. With no changes it opens the PDF without a save.
- SS-64: **Test PDF** with no page in the space shows the no pages toast and opens nothing. It is off while the tree loads and while a save runs.
- SS-65: A session that ended before the save finished opens nothing, and the opened tab closes.
- SS-66: The home page is the space root page, else the first document in the tree.

### Assets

- SS-70: **Upload** (appearance tab, image fields, logo) opens the file picker. A file with a bad name or over the size limit shows its toast and sends nothing. The name is normalized to the lowercase asset name.
- SS-71: An upload sends the file as the raw body with its content type, once. While it runs, its button shows the please wait text and is off. A second pick sends nothing.
- SS-72: A name that already exists asks **Replace** in a dialog before it uploads. A 409 on a name the page did not know asks the same. Cancel sends nothing. Replace uploads with `replace`.
- SS-73: A saved upload shows the uploaded toast and joins the asset list, sorted by name. An image field that started the upload takes the new name.
- SS-74: A refused upload (413, 415, 403) shows the error toast and the list is unchanged.
- SS-75: The assets list shows each name, its size and a delete button named for the file. An empty list shows the empty text.
- SS-76: Delete asks in a dialog that names the file. Confirm sends one `DELETE`, closes the dialog and removes the row. A failed delete shows the error toast, keeps the row and keeps the dialog open, so the user can try again or cancel.
- SS-77: A late upload or delete result for another space is dropped.
- SS-78: The asset dialogs never stack with a shell dialog, and Escape closes them with focus back on the button that opened them.

### Save, discard and conflict

- SS-80: The save bar shows one status: no unsaved changes, N unsaved changes with what changed (a `site.json` key by its field label, a file by its path), saving, saved at a time in the language's 24-hour or 12-hour clock, or not saved with the error.
- SS-81: **Discard** and **Save** are off with nothing to save. **Save** is off while a save runs and when the tab is invalid. **Discard** drops the tab's drafts and clears its outcome.
- SS-82: **Save** sends one `PUT appearance` with only the changed files of that tab, each with the etag the editor started from (null for a file that did not exist). It sends nothing when nothing changed.
- SS-83: A second **Save** while one runs sends nothing, from the button or from **Test PDF**.
- SS-84: On success the saved files take the server's state. A file typed into while the request ran keeps its newer draft. An answer that is not the full state (no `files` list) is followed by one read.
- SS-85: A failed save shows the error with the drafts kept, and the button reads **Try again**. A new save sends a new request.
- SS-86: A 409 shows the **Changed elsewhere** alert for the differing files, keeps every draft and names the repository paths. A 409 with no body files names all changed files.
- SS-87: **Show diff** toggles a diff of the repository text against the draft, unchanged runs folded, with `aria-expanded`. A file whose current text is unknown shows the no diff text.
- SS-88: **Reload** takes the repository's version of the conflicting files and keeps the drafts of other files. A failed reload shows the load failed toast and keeps the alert.
- SS-89: **Keep mine** makes the repository's etag the base of the drafts, so the next save overwrites. It sends no write. A failed read shows the load failed toast and keeps the alert.
- SS-90: Closing or reloading the tab with unsaved drafts asks first (`beforeunload`). With none it does not. Leaving the page inside the app does not ask, as before.
- SS-91: A save outcome belongs to its tab: the Site tab's saved time does not show on the PDF tab.

### All

- SS-95: Each text follows a language change with no reload and no new request. The save time follows the language's clock.
- SS-96: At phone width the page has no horizontal scroll, the save bar stays at the bottom, and the editors scroll inside their box.
- SS-97: Light and dark themes use the existing tokens, and the code editor follows them.
- SS-98: The screen renders with no React root in its subtree.
- SS-99: A route change during a pending request drops the late result.

### Interface language and General (after merging main, ADR 0033)

- SS-100: The settings language control lists all 12 languages by their own names, **Ukrainian** and **English** first, and wraps at phone width. Its choices come from `uiLanguageSchema`: a code added there is offered with no second list.
- SS-101: A language not yet downloaded switches only after its download. Native screens redraw once, in the new language. A later choice made during the download wins; the older one saves nothing.
- SS-102: A failed download shows the load-failed toast once, in the old language. The language, the device choice and the profile stay, no preference write is sent, and the next click tries again.
- SS-103: A profile read that started before a choice never undoes it. A choice of an ended session is never applied to the next one.
- SS-104: **General** shows in the user menu for an instance admin only, after Assistant analytics, and opens `/admin/general`. A non-admin at that address sees the no-access text.
- SS-105: Saving the default language reads the session state again. A person with no saved language follows the default; a person with one keeps it.
