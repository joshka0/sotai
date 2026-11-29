# ADR 0005: Hide unreadable paired-table ids in form responses

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

A caller can edit a form without access to its paired table. The MCP
`update_form` output required a string `tableId`. Returning that id reveals
an unreadable node under INTENT rule 40. Resolving the id also healed the
table's current path into the form before the caller passed its read check.

## Options

1. Return a nullable table id and allow form-only edits.
2. Require paired-table read access for every form update.

## Choice

The operator chose option 1. The write output schema permits null.
`update_form` returns null when the caller cannot read the paired table.
It resolves the pair without healing its path. Field changes require paired
table read access. New columns also require paired-table editor access.
The read check retains the actual principal and agent ceiling.

## Consequences

Clients must accept null in the form write response. Form-only wording edits
remain available when the paired table is unreadable. The stored form fields
and table path remain form content. They grant no access to the paired table.

2026-11-14 Sotai rename: Current MCP tool names: `sotai_update_form`. Historical text above is unchanged.
