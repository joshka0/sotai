# ADR 0024: Native board canvas

Date: 2026-10-29. Status: accepted by the operator. Topic: `effect-folio-foldkit-frontend`. Refines ADR 0018 and ADR 0023.

## Context

- Boards use Excalidraw 0.18, a React component. ADR 0023 requires zero React and framework-free engines inside Foldkit Mounts.
- Boards are stored as Excalidraw scene elements in a Yjs document, with an exported SVG. Assistant board operations, imports, libraries and reactions depend on that format.
- Research (summary `2026-10-29-2245-effect-folio-board-canvas-options`) compared a native renderer of the Excalidraw schema, Konva, Fabric.js, Quickdraw, maxGraph, Leafer and BlockSuite. Konva and Fabric.js remove React but do not understand Excalidraw bindings or Folio persistence. Published Excalidraw element packages bundle without React.

## Decision

1. Keep the Excalidraw scene format in Yjs and the exported SVG. No board data migration.
2. Foldkit owns tools, selection and undo as Model and Messages. A Foldkit Mount owns a native canvas that draws the scene.
3. Reuse Excalidraw's React-free element packages (rendering, hit testing, text geometry, frames, arrow binding), pinned to exact, age-qualified versions with one upgrade owner. Avoid the large utilities entry (fonts and WASM) unless export fidelity requires it; decide that with a measured transfer budget.
4. Keep every current board feature before React is removed: shapes, text, arrows with binding, images, frames, libraries, SVG and PNG export, live cursors, and diagram-to-board.
5. Diagrams: keep Mermaid syntax, render it with pele (`pele`, already used by `server/export/pele.ts`), and remove the `mermaid` library dependency. Check pele's licence file before it becomes a direct frontend dependency (GitHub reports NOASSERTION).

## Consequences

- The board port is the ADR 0023 checkpoint feature.
- Open before the board stage: local undo during concurrent edits (text, moves, bound arrows), and target pen and touch devices with keyboard, IME, focus and screen-reader acceptance. These go to the operator with the board failure list.
- Mermaid blocks in pages also move to pele in their own stage.
