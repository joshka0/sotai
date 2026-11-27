# Foldkit screens: failure list for the small screens

Contract for the first screens batch of ADR 0030. An independent author turns this list into tests. The implementer does not write them. The React files in `web/src/app/routes` state the wanted behaviour until they are removed. This list names how the native screens can fail.

Secrets stay out of the Model, Messages and Command args. A value that the address bar already shows is not such a secret: the root Location holds the query, as the route holds a share or invite token.

## Not found

- SC-01: The screen shows 404, the given message or the generic message, and a **Go home** link to `/`. It offers no request for access.
- SC-02: The document title is the not found title. It follows a language change, and the next route replaces it.
- SC-03: The link navigates inside the app, with no document load. Keyboard activation works, and a modified click keeps the browser behaviour.

## No access

- SC-10: With a space and no role in it, the screen names the space and shows **Request access**.
- SC-11: With a role in the space and a 403 on a page, the screen shows the restricted page text and no request button.
- SC-12: With a role in the space and no page, or with no space, the screen shows the generic text and no request button.
- SC-13: While the memberships load, the screen does not show a request button that then disappears for a member.
- SC-14: The screen has one `h1`, the icon is hidden from assistive technology, and the document title is the no access title.
- SC-15: A second press of **Request access** while one is pending sends nothing. A refusal shows its error and lets the user try again.
- SC-16: A 404 never shows this screen, and a 403 never shows the not found screen.

## Page crashed

- SC-20: A page that throws while it renders shows this screen in the main area. The sidebar and the header stay usable.
- SC-21: **Retry** renders the page again. A page that still throws shows the screen again, with no loop.
- SC-22: A stale chunk error shows the chunk text, and **Retry** reloads the document.
- SC-23: A route change clears the crash, and the new page renders.
- SC-24: **Report** carries the event id when one exists. The crash text keeps the replay unmask class, and the page content does not.

## Root redirect

- SC-30: A remembered space that the list holds wins. A remembered space that the list does not hold falls to the first space.
- SC-31: The redirect replaces the history entry, so **Back** does not return to `/` and bounce again.
- SC-32: While the list loads, the screen shows loading and does not show onboarding.
- SC-33: A failed list shows the connection error. It does not show onboarding, `NoSpace` or a redirect.
- SC-34: An empty list with `firstRun` shows onboarding. An empty list without it shows `NoSpace`.
- SC-35: A late list result after the user left `/` does not navigate.
- SC-36: The screen shares its space list with the sidebar and makes no second request while a fresh list exists.

## OAuth consent

- SC-40: A missing `client_id` or `sig` shows the invalid text and sends no request.
- SC-41: A failed client read shows its error text and offers no **Allow**.
- SC-42: A blank client name shows the client id. A known scope shows its label, and an unknown scope shows as it is.
- SC-43: An empty scope list shows no blank list item.
- SC-44: **Allow** sends `accept: true`, and **Deny** sends `accept: false`. Both turn off while one is pending and stay off after success, until the browser leaves.
- SC-45: A double press sends one answer. No keyboard path sends a second one.
- SC-46: A failed answer shows an alert with the error text, and both buttons turn on again.
- SC-47: On success the browser opens the address in the response. An address that the auth client refuses does not open.
- SC-48: The screen shows the signed-in name and email from the session. The consent screen's own Messages and Command args do not carry the signed query, and the answer is not stored.
- SC-49: A long client name or a long scope list stays inside the frame at phone width, and the buttons stay reachable.
- SC-50: A signed-out visit to the consent address signs in and returns with the full query. A sign-in error query on the consent path shows its message, and removing the error keeps the signed query.

## All screens

- SC-90: Each screen renders with no React root in its subtree.
- SC-91: Each text follows a language change without a reload.
- SC-92: Light and dark themes both use the existing tokens, and a phone width has no horizontal scroll.
- SC-93: A route change during a pending request drops the late result.
