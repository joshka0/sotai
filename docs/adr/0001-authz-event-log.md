# ADR 0001: Store authorization as the kernel's event log

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

The Bend kernel in `authz/` proves all 83 authorization laws (tag
`kernel-proven-1`). The TypeScript port in `server/authz/` matches the kernel
on every case of `npm run gate:authz`.

The kernel state is not a set of tables. It is a `Genesis` record (first
admin, user directory, seed facts) followed by a chain of accepted `Event`
records. Each event holds an actor, a command and a time (`State` in
`server/authz/types.ts`). `apply` decides a command and returns either a new
state or a rejection reason.

The server still decides access with hand-written SQL in `server/access/` and
`server/accessSql.ts`. Layer 2 must replace that code with the port, and the
differential gate must keep covering every decision.

## Options

1. **Event log plus memory.** Store the genesis record and each accepted event
   in one append-only Postgres table. At start, load the table and rebuild the
   state. Answer every question with the port in memory.
2. **Relational tables plus SQL queries.** Map kernel facts to tables, and
   write SQL that answers `check` and `lookup`.
3. **Relational tables plus a load step.** Keep tables as the source, and
   convert them into kernel state at start.

## Choice

Option 1. The operator chose it on 2026-10-20.

- The stored rows are the kernel's own state. Loading the log rebuilds that
  state without a translation step, and the gate already checks the code
  that reads it.
- Option 2 is a second implementation of the kernel in SQL. The gate does not
  cover it, and it repeats the risk that `server/access/` has now.
- Option 3 needs a conversion in both directions, and that conversion is not
  proven.

## Consequences

- One table holds the log. Rows are never updated or deleted.
- A write calls `apply` first. If `apply` accepts the command, the server
  appends the event in the same transaction as the domain write. If `apply`
  rejects it, the server writes nothing.
- The server keeps the state in memory. This needs exactly one replica.
  The Helm chart sets `replicas: 1` in
  `deploy/chart/folio/templates/folio-deployment.yaml`.
- Kernel ids are `Nat`. A separate id table maps Better Auth users, Entra
  groups and personal access tokens to kernel subjects.
- Layer 2 removes `server/access/` and `server/accessSql.ts`. No compatibility
  path stays.
- Start time and memory grow with the length of the log.
- Future work: a second replica needs a reload signal between replicas. A long
  log may need a snapshot. Both need a new ADR.
