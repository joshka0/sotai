# ADR 0025: Native board transition boundaries

Date: 2026-10-30. Status: chosen by the coordinator while the operator is away. Topic: `effect-folio-foldkit-frontend`. Refines ADR 0024.

## Context

Canvas input and toolbar actions currently reach the Foldkit model through
different queues. A later View request can overtake a completed gesture.
Session retirement also withdraws the board before queued input is applied.
The standalone Excalidraw renderer imports types from the React editor
package. Existing export fonts do not cover all Unicode text.

## Options

- Order canvas input and mode preparation together, and retain accepted writes
  in the retiring session; or add a synchronous dispatch API upstream.
- Retain the React package for its declarations until a typed standalone
  release; or maintain a fork. An unchecked local alias loses type safety.
- Embed fonts selected by coverage at export; or rely on system fallback.

## Decision

1. Order mode preparation with canvas input. Join accepted writes to the old
   session's retirement and retention gate. Never send an old-principal write
   under a changed cookie or apply it to a later session. Ask Astra to model
   the completed design at the end of the stage.
2. Keep `@excalidraw/excalidraw` installed as a type-declaration stopgap.
   Remove it when a typed standalone renderer release exists. Remove the
   React BoardCanvas island and its imports when the native route takes over.
   Draft the upstream issue without filing it.
3. Load vetted OFL Noto faces only for export. Select by glyph coverage and
   embed subsets with their shaping dependencies. Use monochrome Noto Emoji.
   Complete export when no approved face contains a glyph, and name the
   missing characters in a notice. Pin each font through Socket Firewall and
   record the version and publication date.

## Consequences

- The retirement gate must retain accepted work before admitting a new
  session, including offline and memory-only recovery cases.
- The React package remains a dependency temporarily, but the native board
  runtime must not import its React editor.
- Font selection, subsetting, notices, export transfer cost, and Unicode
  rendering need independent acceptance before the route switch.
