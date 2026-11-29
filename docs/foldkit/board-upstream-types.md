# Draft: standalone renderer declarations depend on the React package

Status: draft for the operator. Do not file this issue yet.

## Summary

The standalone `@excalidraw/element` renderer has a React-free runtime, but
its public TypeScript declarations import renderer types from
`@excalidraw/excalidraw`. A consumer that uses only the element package
cannot resolve those types without installing the React editor package.

## Reproduction

Install `@excalidraw/element@0.18.0-7f66e1f` and its declared dependencies
in a TypeScript project. Do not install `@excalidraw/excalidraw`. Import
`renderElement` and check its last two parameters:

```ts
import { renderElement } from '@excalidraw/element';

const config: Parameters<typeof renderElement>[5] = 42;
const state: Parameters<typeof renderElement>[6] = 42;
```

With library checking enabled, the declaration imports cannot be resolved.
With `skipLibCheck`, the assignments can pass because the unresolved types
become unchecked. With `@excalidraw/excalidraw@0.18.1` installed, both
assignments fail as expected.

`dist/types/element/src/renderElement.d.ts` imports `StaticCanvasAppState`
and other state types from `@excalidraw/excalidraw/types`. It imports
`StaticCanvasRenderConfig`, `RenderableElementsMap`, and other configuration
types from `@excalidraw/excalidraw/scene/types`. Those paths are not part of
the standalone element package or its declared dependencies. The same import
pattern was observed in `@excalidraw/element@0.18.0-17d8904`.

## Proposed fix

Publish the renderer's public state, configuration, and map types from the
standalone element package or another declared React-free package. Update
the renderer declarations to import those types there. Add a package test
that installs the standalone package without `@excalidraw/excalidraw`,
checks its declarations, and rejects invalid `renderElement` arguments.
The standalone consumer should retain the same type safety without a React
editor dependency or a local unchecked alias.
