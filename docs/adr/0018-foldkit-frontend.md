# ADR 0018: Foldkit frontend

Status: Accepted, 2026-10-29.
Topic: [[effect-folio-foldkit-frontend]]

## Context

Folio's frontend uses React, React Router and TanStack Query. The owner wants a
Foldkit frontend with explicit state transitions and testable views. The
migration must preserve the current server contracts, authorization, theme,
content formats and collaborative editing.

Foldkit and its Plus modules are pre-1.0. The published `@foldworks/ui`
release does not accept Foldkit 0.168.0. The migration needs a compatible
starting set and a way to verify one route before it owns the app shell.

## Options

1. Replace the shell first and embed React routes. This moves routing early,
   but also moves session and socket ownership before a feature is proven.
2. Embed one Foldkit route in React, then replace the shell. This keeps the
   current session and routing owners while the first route is verified.
3. Keep React and add a state library. This does not reach the requested
   Foldkit frontend.

## Choice

Start with `foldkit` and `@foldkit/ui` 0.168.0, `effect` 4.0.0, and
`@effect/platform-browser` 4.0.0. Pin each version exactly. Add an
age-eligible Plus module with a compatible Foldkit peer only when a stage
needs it. Defer Foldworks packages until a compatible release is available.

Stage 0 wires the packages into the build and maps Foldworks semantic token
names to Folio's existing theme values. `web/src/theme`, `themes/`, and the
instance theme contract remain authoritative. Token names do not establish
Foldworks component behavior or accessibility.

Stage 1 replaces the import report with a Foldkit program inside the existing
React route. A labelled host adapter uses `Runtime.embed`. React keeps session
and URL ownership. The report uses Commands backed by Effect services and
validates responses at the boundary. The server and `shared/contracts.ts`
remain authoritative.

Stage 2 replaces the trash route with a Foldkit program in a labelled React
host. SpaceHome and FolderView stay in React until stage 3. Their shared page
editor and access dialogs still need React providers, so a second nested
React root would lose the existing context.

Stage 3 moves SpaceHome, FolderView, the shell, routing, session and sockets
to Foldkit and removes the route host adapters. The stage 3 design must provide
one boundary for retained React children. Later stages replace the remaining
React views and then the embedded React engines, including Excalidraw and
Visimer. The end state has no React. Yjs remains the owner of collaborative
document state.

Story and Scene check state transitions, links and navigation Commands.
Playwright checks real browser URLs and behavior. Independent acceptance tests
are derived from a failure list before each implementation.

## Consequences

The first route has a temporary React host. Each migrated route has one
shipping implementation. Existing server APIs, access checks and durable data
stay in place. Stages 0 to 2 add no receipt, idempotency-key or optimistic
write protocol. Yielded Sync is later design input only.

Each stage needs its own type, build and behavior evidence. Scene tests do not
prove layout, browser navigation or server authorization. Foldworks components
need separate behavior, theme and accessibility acceptance before adoption.
