# ADR 0006: strict share creation and agent revocation

Date: 2026-10-20. Status: accepted by the operator.
Topic: `effect-folio-auth`.

## Context

INTENT rule 39 caps anonymous access at viewer. Share creation accepted only
`expiresAt` but discarded unknown fields. A request with `mode: "edit"` could
therefore create a viewer link without telling its caller that edit was invalid.
The kernel permits an agent to revoke its owning user's link when its current
Share authority allows it. A viewer ceiling does not allow Share.

REST accepted session cookies and PATs. MCP OAuth connections used only the
MCP endpoint, which has no share-revoke tool.

## Options

- Discard unknown create fields, or reject them.
- Add an MCP revoke tool, or accept OAuth on the existing revoke endpoint.

## Choice

The operator chose strict create bodies. `POST /api/nodes/:id/share-links`
accepts an object with optional `expiresAt`. Unknown keys, including `mode`,
return 400 before any event or link binding. An absent body means an empty
object; a JSON null body is invalid.

An agent can revoke a link its own owner created, within its current kernel
ceiling. The request retains the Token actor for the kernel decision and log.
It does not run as the owning Person. A viewer-ceiling agent is refused.

The operator chose MCP OAuth bearer access specifically on
`DELETE /api/share-links/:id`. This route also accepts session cookies and
PATs. All other REST routes retain their credential rules. The same bearer
precedence and cookie CSRF checks still apply.

## Consequences

Clients must remove unknown fields from link-create bodies. No edit link is
created. A rejected request leaves the authorization log and bindings unchanged.
No new MCP tool or evaluator decision is required. The independent author owns
socket gate cases A5 and A6; they are pending integration.
