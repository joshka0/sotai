# Live viewer initials: failure list

The header shows who has a page open as coloured initials. Code: `web/src/app/header/presenceFaces.ts`, `PagePresence.tsx` (React), `fk/shell/presenceView.ts` (Foldkit).

Each item is a way this can fail.

## Initials

- F01: `Anna Maria Kovalenko` shows `AMK` or `A` instead of `AK`.
- F02: A single name `Anna` shows more than one letter.
- F03: A lowercase name shows lowercase initials.
- F04: A Cyrillic name such as `Олена Шевченко` shows wrong or broken letters (expected `ОШ`).
- F05: A name that starts with an emoji or a combined character is cut in half.
- F06: An empty name or a name of only spaces shows an empty circle or throws (expected `?`).
- F07: A name such as `@anna`, used when a person has no full name, shows `@` (expected `A`).
- F08: Extra spaces in a name give an empty initial.
- F09: A guest name such as `Gentle Lynx` shows something other than `GL`.

## Count

- F10: 2 or 3 people show a `+N`.
- F11: 4 people show `+1` with 3 faces. 5 people show `+2`.
- F12: More than 3 faces show.
- F13: One person (only you) shows anything. The header must show nothing.

## Header

- F14: The order differs from the hover list: you first, then the others by name.
- F15: A face does not use the person's colour.
- F16: Two people with the same initials collapse into one face.
- F17: The button's accessible name loses the full list of names, or a screen reader also reads the initials.
- F18: The hover and keyboard list stops opening, or stops listing people past the third.
- F19: A list change, such as a person leaving, does not update the faces.
