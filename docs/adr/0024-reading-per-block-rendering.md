# ADR 0024: Per-block rendering in Reading mode

Date: 2026-10-31. Status: accepted. Topic: `effect-folio-reading-render`.

## Context

Reading mode renders a page through `Markdown` (`web/src/markdown/index.tsx`).
Each HTML segment was one `dangerouslySetInnerHTML` string. When the string
changed, React set `innerHTML` again and replaced every node of the segment.

A peer who types in one paragraph therefore replaced the whole page for every
reader. A reader lost the text selection, the **Comment** button over it and
the focus. The page-comments gate failed intermittently for the same reason
(F43 to F45: the selected node was detached). `5f5b7002` keeps the DOM when
the HTML string is byte-equal. A real edit still replaces everything.

## Options

A. **Keyed DOM patch.** A last rehype step stamps a key and a content hash on
   each block element. The segment patches its old DOM to the new HTML by
   those keys. A block with an equal hash is skipped. A changed container is
   patched in place, and a changed leaf block is replaced. The pipeline still
   returns one string.

B. **Per-block React.** Split the Markdown tree into top-level blocks, render
   each to HTML, and give each a React key. Heading, table and note counters,
   link reference definitions, footnotes and collapsible sections span
   blocks, so the pipeline would need a new interface. React would also own
   the nodes that the math, embed and table-fit effects change directly.

## Choice

Option A. The operator approved it on 2026-10-31, with `morphdom` 2.7.8 as
the patch.

The patch is a small function in `web/src/markdown/HtmlSegment.tsx`, not
`morphdom`. When `morphdom` meets a new keyed block with no old match, it
appends the block at the end and then moves every later kept block with
`appendChild`. A moved node keeps its identity but loses the reader's
selection. The independent test for case 36 (`readingPerBlock.dom.test.tsx`,
an edit above a selection) failed for that reason. The in-house patch inserts
new blocks before the kept ones and never moves a kept block that is
already in order.

- `rehypeBlockKeys` runs after `rehypeSanitize`, only with the `blockKeys`
  option. Only `Markdown` passes it. `copy-html.ts` and `chatMarkdown.ts`
  output stays byte-identical.
- Identity comes from content: Reading has no source positions, and Yjs item
  ids do not reach the HTML.
- No module boundary changes. Inside `markdown/`, the HTML segment's DOM moves
  from React to the patch.

## Consequences

- A peer's edit replaces only the edited block and patches the containers
  above it. Selection, focus and effect-made DOM (math, embeds, collapse and
  table-fit state) in other blocks stay.
- Limits that the operator accepted:
  - The edited block itself is replaced, so a selection inside it is lost.
  - Counters run over the whole page. A table, heading or footnote inserted
    above shifts the later ones, and those blocks are replaced.
  - Adding or removing a mermaid fence shifts the segments after it, and
    React remounts them.
- The DOM effects in `Markdown` must stay idempotent: they run again over
  nodes they already processed.
- Comment anchors do not change. They use source search
  (`editor/reading-selection.ts`) and Yjs relative positions.
