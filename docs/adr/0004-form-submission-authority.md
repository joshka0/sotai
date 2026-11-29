# ADR 0004: Require editor access for form submissions

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

A form submission adds a row to its paired table. The old route allowed
viewers and anonymous share readers to submit. INTENT rules 14 and 39 limit
these readers to read access.

## Options

1. Keep anonymous and viewer submissions as a separate write permission.
2. Require editor access on both the form and its paired table.

## Choice

The operator chose option 2. The authenticated route checks both nodes and
the token write scope before it writes a row. Share links remain read-only.

## Consequences

Viewers and anonymous readers can see a form but cannot submit it. The form
page disables submission when the caller cannot edit the paired table.
The stored `public` flag does not grant submission rights.
