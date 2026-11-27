# Shell parity failure list, part 3: user menu, notifications, connectivity, timer, icon

Continues `shell-parity-failures-1.md` (rules and sizing are there). Ids continue from SP-119.

## User menu

`web/src/app/auth/UserMenu.tsx`, `web/src/app/auth/SettingsDialog.tsx`, `web/src/app/onboarding/tour.ts`

- SP-119: The trigger shows the person's avatar and name. The name truncates.
- SP-120: **Settings** leads the menu, outside every group.
- SP-121: A group titled **Tools** holds **API tokens**, **Confluence** and **Assistant settings**.
- SP-122: A space admin who is not an instance admin sees **Assistant analytics** in Tools, only when the access check for it succeeds. A refused check (403) hides it. An instance admin sees it in the admin group without that check.
- SP-123: A group titled **Administration** shows only for an instance admin. It holds **Users**, **Spaces**, **Assistant analytics** and **Trash** (instance trash). The Confluence **Import** item is in that group for an instance admin and in an untitled group for everyone else.
- SP-124: The last group holds **Tour**, **Help**, **Report a problem**, **Sign out** and a credit line that links to an outside site in a new tab. **Report a problem** shows only when error reporting is on. **Sign out** looks destructive and signs the person out.
- SP-125: Each item closes the menu before it opens its dialog or route. The **Users**, **Spaces**, **Assistant analytics** and **Trash** items go to their routes.
- SP-126: Closing **Settings** returns focus to the user menu trigger. If sign-out removed the trigger first, nothing receives focus.
- SP-127: **Help** closes and opens **Report a problem** from its own link when error reporting is on. The help dialog in the island has no such link; see Known React gaps.
- SP-128: **Tour** starts a guided tour of the page tree, search and the user menu. It skips a step whose element is not on screen and does nothing when no step is visible. The tour ends with focus on the user menu or the search.

## Settings dialog

- SP-129: The dialog has five controls: name, username, content width (narrow, wide), theme (light, dark, system) and language. The language names are shown in their own language, Ukrainian first.
- SP-130: A change of width, theme or language applies at once with no save step.
- SP-131: The name field trims the value, allows 80 characters, saves on Enter or on leaving the field, and sends nothing when the trimmed value is unchanged. An empty value shows a toast and the saved name returns. A refusal or failure shows a toast and restores the saved name.
- SP-132: After a name save the menu label and the avatar letters change without a reload.
- SP-133: The username field shows the handle without `@`, allows 40 characters and saves on Enter or on leaving the field. It lowercases and normalises the value, and shows a "will be saved as" line when that changes the text. A cleared field sends no username. A taken name (409) shows a localised toast and restores the old value. Another failure shows a general toast. A save asks the session to refresh.
- SP-134: Escape in the name or username field restores the saved value and does not close the dialog. Escape anywhere else closes it.

## API tokens and connected apps

`web/src/app/tokens/ApiTokensModal.tsx`

- SP-135: The dialog lists each token with its name, scopes, created time and last used time or "never used". Each has **Revoke**, which asks for confirmation that names the token. Cancel changes nothing.
- SP-136: **Create token** asks for a name (required) and **read** and **write** scopes, and is off until a name and a scope are set and while it runs. A failure shows a toast.
- SP-137: A new token shows once, with a copy control and a dismiss control. The token is not read again from the server.
- SP-138: Three connection tabs (Claude Code, Cursor, Other) show a ready snippet for this site's address. The snippet holds the new token only while the reveal is open, and a placeholder after that.
- SP-139: **Connected apps** lists the apps the person approved, each with a **Disconnect** that asks for confirmation. The section is hidden when the server has no such list.
- SP-140: If the token list is not there (404), the whole dialog shows a quiet "not live" hint, not an error.

## Assistant settings, Confluence and report dialogs

`web/src/app/assistant/AssistantSettingsModal.tsx`, `web/src/app/import/ConfluenceCredentialsSection.tsx`, `web/src/app/import/ConfluenceImportDialog.tsx`, `web/src/app/feedback/ReportProblemDialog.tsx`

- SP-141: **Assistant settings** names where the key in use comes from (own, space, instance, server or none) and, for a key, its name. It says when the assistant runtime or key encryption is not available and turns the key controls off then.
- SP-142: With personal keys switched off by the instance admin, the key form is hidden and the dialog says the shared key is in use. Only the model choice stays.
- SP-143: **Save key** is off for an empty value. **Check key** tests the key and shows a spinner. **Disconnect** asks for confirmation. A model select lists models, and is off while loading or without a key.
- SP-144: **Confluence** credentials show host, kind (token or Cloud with email) and date. Delete asks for confirmation. An empty list shows a hint. A missing list (404) shows a quiet "not live" hint. No token value is ever shown.
- SP-145: **Import from Confluence** starts with the current space chosen as an existing target. **New space** starts with an empty name. The parent picker starts at the space root, and a chosen page sends its own folder as the target.
- SP-146: A saved credential that matches the typed host is used and the authentication fields collapse into one summary line. A credential for another host is ignored. **Enter another** brings the fields back. A match sends only the credential id. A manual entry sends the credentials, and **Save for next time** is on by default. If the saved list is missing (404), manual entry still works.
- SP-147: An empty page URL shows a validation message and sends nothing. A failed job shows a human sentence, not a raw HTTP status (for example for 401). The job is polled every second until it is done or has failed, and the dialog shows its progress and result. A finished job offers **Open space**, which opens the target space and closes the dialog. A missing target space name, URL or credentials shows a validation message.
- SP-148: **Report a problem** needs a message. A screenshot is optional, picked or pasted into the message box, with a preview and a size limit message. A replay checkbox shows only where replay is available and is on by default. The report carries the current page path and kind and, from an error screen, the error event. Send shows a thank-you toast and closes. A failure shows a message and keeps the dialog.

## Notifications bell

`web/src/app/header/NotificationsBell.tsx`, `web/src/app/notifications/useNotifications.ts`

- SP-149: The bell shows a count badge for unread items, capped at 99+. The label says the count. Without unread items there is no badge and the label is the plain one.
- SP-150: Opening the panel reads the list again and marks every item read, so the badge goes at once.
- SP-151: Rows of three kinds show: access request, comment (mention or reply) and task assignment. Each shows a headline, the date and time in the interface locale and an unread dot.
- SP-152: A comment or task row shows only after the fresh read succeeded, so an old private row never shows from a stale list.
- SP-153: A comment row opens its page and the comment thread. A task row opens its page. Both close the panel.
- SP-154: A pending access request shows a role choice (starting at viewer), **Approve** and **Deny**. Approve sends the chosen role. The buttons are off while the decision runs. A decided request shows who decided and the outcome, and no buttons. A failure shows inline text.
- SP-155: A row delivered by the live connection shows in an open panel without a new read, and a duplicate does nothing.
- SP-156: **More** shows when a next page exists, loads the next page of older items, is off while it loads and shows a failure inline. A new read of the list resets the loaded pages.
- SP-157: An empty list shows an empty line.
- SP-158: The list reads again on window focus.
- SP-159: The panel sits next to the bell, inside the viewport, and closes on Escape, an outside click, scroll and resize. On a phone the bell is at least 40 px wide and tall.

## Connectivity indicator

`web/src/app/header/ConnectivityIndicator.tsx`

- SP-160: Nothing shows while the connection is good, nothing waits to sync and no sync runs.
- SP-161: Otherwise a pill shows one of four states: offline, poor connection, syncing or waiting (with a count). A tooltip explains offline and poor connection. On a narrow screen only the icon shows and the text stays for screen readers.
- SP-162: The pill opens a panel that reports the open state. The panel lists each local page with its title as a link to the page, and its state. A failed page shows its error and a **Retry** that tries that page again. A line counts pages with unsynced edits. With nothing waiting the panel says so.
- SP-163: **Sync now** shows when something waits. It is off while offline and while a sync runs, and starts a sync. Its text changes while syncing.
- SP-164: A click outside closes the panel. A click on a page link closes it too.

## Page timer

`web/src/app/header/PageTimer.tsx`, `web/src/app/timer/pageTimerStore.ts`, `web/src/app/timer/timerMath.ts`, `web/src/app/timer/chime.ts`

- SP-165: An editor with no timer running sees a timer icon that opens the start panel. A person who cannot control timers sees nothing until a timer runs, and then sees the countdown with no controls.
- SP-166: On a page the timer belongs to the page. On a listing without a page id it is the space timer, and the tooltip says so.
- SP-167: The start panel has presets of 1, 3, 5 and 10 minutes that send the length in milliseconds, and a custom form with minutes and seconds. The custom form accepts digits only. Zero, empty, and more than the server maximum (three hours) show a message and send nothing.
- SP-168: A running timer shows as a pill with a ticking clock, redrawn exactly when the second changes. The countdown uses the server's end time with the server clock offset, so a device clock that is 40 seconds off still shows the right time.
- SP-169: The last ten seconds look urgent. A paused timer shows the frozen time and does not tick. A finished timer shows as finished and clears itself after five minutes.
- SP-170: At zero a chime plays once on the device and a toast says time is up. The pill pulses for about eight seconds. If the browser blocks sound, the toast says how to turn sound on. A person who opens the page long after the end sees it finished and hears nothing.
- SP-171: A person who joins mid-run sees the time left, not the full length.
- SP-172: The control panel shows the clock, who started it and, for a person who can control it, **Pause** or **Resume**, **+1 min** and **Reset**. The buttons are off while a request runs. Reset closes the panel. A failed action shows a toast.
- SP-173: A sound checkbox mutes and unmutes the chime and is remembered on this device. While the browser holds audio locked, a warning and **Enable sound** show, and a locked state shows on the pill.
- SP-174: Live frames from the event connection start, change and clear the timer in step on every open device. A frame older than the one held is dropped. A frame about another page is ignored.
- SP-175: A change of page closes the panel and clears the invalid-time message and the pulse.
- SP-176: The panel closes on Escape, an outside click, scroll outside the panel and resize. It sits inside the viewport. The pill is at least 40 px tall on a phone.

## Page icon picker

`web/src/app/page-meta/PageIconPicker.tsx`, `web/src/emoji/EmojiPicker.tsx`

- SP-177: The header shows the page's emoji, or a smiley icon without one, as the trigger of a menu. It shows only for a page that exists on the server.
- SP-178: The picker has a search field, favourites (twelve defaults until the person changes them), localised categories, a free-text field for any emoji and a **Remove icon** action. Every cell has a favourite star. Escape closes the picker.
- SP-179: A pick or a clear shows at once, saves the icon, refreshes the page and the tree, and closes the menu.
- SP-180: A failed save restores the old icon and shows a toast. A failure to save favourites shows its own toast.
- SP-181: A save, its success and its failure end when the page route is left. No late result changes the icon, the tree or shows a toast on another page.
- SP-182: `EmojiPicker` is shared with the editor. The shell needs only its menu use; the editor use stays.
