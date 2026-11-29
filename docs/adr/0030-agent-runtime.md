# 0030: The assistant runs on the external agent service

Date: 2026-11-03. Status: proposed. Topic: `effect-folio-teams`.
Amends [ADR 0029](0029-external-agent-service.md) and [ADR 0016](0016-assistant-runtime.md).

## Context

ADR 0029 added an external agent service with Folio as its first-class
integration, and planned a runtime `agent` beside Cursor and Bedrock. The
operator then chose full replacement on 2026-11-03: the agent service
serves every assistant run, it stays generic (not tied to Entra), and the
assistant keeps every behaviour it has today. Entra stays the identity of
an Entra-backed deployment for chat apps.

ADR 0016 already puts every runtime behind one boundary: `runtime.ts` takes
an authorized turn and three progress callbacks, and the adapters convert
schemas only. The in-process tools act as an `McpActor` with the user,
scopes from the run mode, `tokenId` `assistant` or `assistant-public`, and
`publicSpace` for a public-site run (`server/assistant/tools.ts`).

## Options

1. Keep Bedrock and Cursor and add `agent`. Rejected: three runtimes and
   parallel paths for the same behaviour.
2. Move runs, history and access checks into the agent service. Rejected:
   the service would need Folio's access model, and Folio's assistant
   behaviours (steps, feedback, analytics, unanswered list) would move with it.
3. Folio keeps admission, context, access, the run manager and history; the
   agent service runs the model and the tool loop. Chosen.

## Choice

These are the agent's recommendations; the operator answered "continue"
without choosing (2026-11-03), so they stand until the operator changes them.

- **Runtime `agent`.** `instance_assistant_settings.runtime` becomes
  `off | cursor | bedrock | agent` now, and `off | agent` at removal (below). The `agent` adapter sends the authorized turn to the agent
  service and maps its event stream to the three callbacks.
- **Run grant.** For each run Folio signs a short-lived JWT with a key only
  Folio holds. It names the run, the user (or the public visitor and
  `publicSpace`), the mode scopes (Ask: read; Agent: read and write; public:
  read) and expires at the run's total deadline. Folio publishes the public
  key at `/.well-known/jwks.json`. The grant authenticates Folio's call to
  the service, and the service passes it back to `/mcp`, where Folio builds
  the same `McpActor` the in-process tools use. Stopping or ending the run
  revokes the grant.
- **Same tools.** `/mcp` with a run grant lists exactly the tools
  `openAssistantTools` offers for that actor: Ask hides write tools, a
  public run hides the history and property tools, and the built-in
  `report_unanswered_question` and `read_skill` tools are offered to grant callers
  only.
- **Same behaviour.** The runtime-neutral rows of
  `docs/design/assistant-bedrock-FAILURE-LIST.md` (P, A, U, L) are the
  parity contract for `agent`. The AWS rows (C) move to the agent service.
- **Removal.** Cursor and Bedrock adapters, their settings, key routes and
  React screens are deleted once the parity gate passes and the React UI
  freeze ends (`AGENTS.md`, React UI freeze; operator decision 2026-11-03:
  server now, removal later). Until then an instance administrator selects
  `agent` through `PUT /api/admin/assistant/runtime`; the React settings
  screen does not offer it. One freeze exception (operator decision
  2026-11-03): `runtimeReady` in `web/` accepts `agent`, so the chat panel
  sends; nothing visible changes. Stored Cursor keys are not deleted by this
  work; deleting them needs the operator's confirmation.

## Consequences

- Every Folio tool call is an HTTP round trip from the agent service.
- A deployment needs the agent service; without it the assistant is off.
- The run grant is a fourth `/mcp` credential kind. `AGENTS.md` changes with
  the code.
- Personal and shared Cursor keys stop working and are removed. This needs a
  migration and the operator's confirmation before it runs on live data.
- Design: [docs/design/agent-runtime.md](../design/agent-runtime.md).
