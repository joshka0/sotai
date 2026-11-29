# ADR 0023: Derived colours in themed chrome

Date: 2026-10-30. Status: accepted. Topic: `effect-folio-web-ui`.
Amends the T1 and T5 rule of ADR 0013 and `e2e/theme/CONTRACT.md`.

## Context

ADR 0013 says every chrome colour equals one of the 21 `--theme-*` values.
The new UI kit (`web/src/theme/kit.css`) needs in-between shades: an edge
between `border` and `background`, a secondary button fill, hover fills, a deep
danger fill, shadow colours. It computes them with `color-mix()`,
`oklch(from ...)` and `light-dark()` from the theme variables only.
`web/src/theme/heroui.css` maps HeroUI variables to tokens or to those shades.

The gate then failed 52 cases (T1 and T5, receipt
`e2e/theme/artifacts/1793391820929-54856/results.json`). The offenders were
`kit-tray` borders, `kit-bar-button` fills and borders, secondary buttons, and
input borders. A derived shade is not a token, so the strict rule rejects it
even though the theme still decides the colour.

## Options

1. The contract allows derived colours from a closed list. The gate
   recomputes the list per theme and mode.
2. The kit uses only exact token colours. Every edge, hover and shadow becomes
   a token or a flat alias.
3. Add theme keys for each shade (edge, secondary, hover, and so on).

## Choice

Option 1 (operator, 2026-10-30).

A chrome colour passes if it equals a token or a colour computed only from the
active theme's tokens by a derivation on a fixed, named list. The list is the
custom properties that `kit.css` declares on `:root` (`--kit-*`; names in
`e2e/theme/derivations.ts`). The gate reads each declaration from the live
CSSOM, accepts it only if it reads `--theme-*` variables, listed `--kit-*`
names and constants, and resolves it on a probe element in the page. Alpha
must match exactly. The theme file keeps 21 keys.

Option 2 gives up the layered look the kit needs: with only 21 flat colours
the edge, the fills and the hover states collapse into each other. Option 3
turns every theme author's file into a design-system file and raises the
contrast-validation surface (V2) for each new key.

## Consequences

- A hard-coded colour, an unmapped HeroUI default, a derivation that reads any
  other variable or `currentcolor`, and a derivation outside the list still
  fail T1 and T5. The gate has controls for each.
- A theme author still changes only 21 keys. Derived shades follow them in
  both modes. Contrast for derived pairs is not validated by V2.
- A new derivation needs three edits: `kit.css`, `derivations.ts` and
  `CONTRACT.md`. Writing a `color-mix()` in another stylesheet or a Tailwind
  arbitrary value fails until it moves into a listed `--kit-*` property.
- The gate compares values. A hard-coded colour that equals a derived value
  passes, as it does for a token today.
- Open work in product code (outside this ADR): editor chrome
  (`editor-chrome.css`, `editor-toolbar.css`), HeroUI focus border and soft
  foregrounds, and Tailwind default shadows still produce unlisted colours.
