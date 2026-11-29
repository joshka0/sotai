# ADR 0032: Formula columns and workbooks on data tables

- Date: 2026-11-05
- Status: accepted
- Topic: effect-folio-table-workbook

## Context

The owner wants a workbook feature with live collaboration. Data tables already
give typed columns and live editing. They have no calculation, no sheet grouping
and no way to read another table.

## Options

1. Linked tables: formula columns, folders as workbooks, references between tables.
2. A new page kind with free-form Excel-style cells.
3. A notebook page that mixes text and query blocks.

## Choice

The owner chose option 1, all three layers, with UI on `main` and on `foldkit`.
The UI on `main` is an owner-approved exception to the React freeze in `AGENTS.md`.

- A `formula` column stores an expression and optional `sheets` (alias to page id).
- The language is the Bases expression language. A bare name is a column id, so a
  column rename does not break a formula.
- Values are computed on read and never stored. The file cell stays empty.
- A table page in a non-root folder with at least two tables shows sheet tabs.
  There is no workbook flag and no new page kind.
- A reference to another table is checked for the reader on each read. A read with
  no reader gets `#NO_ACCESS`, so a new caller fails closed.
- The content read audit records each referenced page that a read uses.

## Consequences

- No write protocol changes: the Yjs and page-write models stay valid.
- A cell shows an error as text (`#REF`, `#CYCLE`, `#NO_ACCESS`), also to agents and in exports.
- Each read costs evaluation, with one node budget per read (`#BUDGET` when spent).
- A read loads at most 16 referenced tables (`#TOO_DEEP` beyond that).
- A column in another sheet that shows a read error makes every formula that reads
  that sheet show the same error, even when it reads a different column.
- An open sheet sees another sheet's changes within 30 seconds, not at once.
- A share-link guest computes same-table formulas only. Other readers use a sheet only if they can read it themselves.
- Excel formula syntax does not work.
