# 0029: Folio integrates an external agent service

Date: 2026-11-03. Status: accepted. Topic: `effect-folio-teams`.

## Context

People ask questions and want reminders in team chat apps (Microsoft Teams
now, Slack later), not only in the wiki. The answers need more than wiki
pages: source control, document stores and other systems. Folio has an
assistant on Bedrock with the wiki's tools and the user's rights (ADR 0016),
Entra users keyed by object id (ADR 0028), tasks with `due` and `assignee`
(ADR 0018), and an authorization kernel with agent principals that act
within their owner's rights and a ceiling (`server/authz/agents.ts`).

## Options

1. Fold the chat apps and every data source into Folio. Rejected: the agent
   then serves only Folio, and Folio grows a public ingress, chat
   protocols and connectors to unrelated systems.
2. A separate agent service that calls Folio's MCP like any client.
   Rejected: Folio is the main data source and the main place people work;
   a plain client gets no panel, no tasks and no single sign-in.
3. A separate agent service with Folio as its first-class integration.
   Chosen.

## Choice

The operator chose option 3 on 2026-11-03.

- **The agent service is its own deployment.** It owns the chat apps, the
  agent loop, the tool registry and the connectors to data sources. It is a
  TypeScript service on the Vercel Chat SDK. Its decisions live in its own
  repository.
- **Runtime `agent`.** The instance assistant runtime becomes
  `off | cursor | bedrock | agent`. With `agent`, the assistant panel's runs
  stream from the agent service, as the signed-in user. Run history, stop,
  steps and the off switch stay in Folio's run manager, as for the other
  runtimes.
- **Entra on-behalf-of tokens.** The agent service calls Folio with an Entra
  access token issued for Folio's own API audience, obtained on behalf of
  the user. Folio accepts it on `/mcp` and on the agent run callback routes.
  Folio maps the token's object id to the user, and the call acts as an
  agent principal owned by that user, never with more rights than the user.
- **Due-task events.** When a task falls due, Folio sends a signed event to
  the agent service. The service delivers it to the assignee's chat. Folio
  writes each event to an outbox in the same transaction as the state that
  makes it due, and sends it at least once; the service drops duplicates by
  event id.

## Consequences

- The invariant "MCP accepts personal access tokens and OAuth access tokens,
  never a session cookie" gains a third kind: an Entra access token for
  Folio's API audience, from the agent service's app. `AGENTS.md` changes
  with the code.
- IT exposes an API on Folio's Entra app (an app id URI and one delegated
  scope) and grants the agent service's app permission to request it.
- The panel needs an Entra token for the agent service's audience for the
  signed-in user. Whether Better Auth keeps a usable Entra refresh token is
  an open check.
- The outbox and its delivery need a TLA+ model before code: they are a
  queue with retries.
- Work goes in layers. Folio's layers come after the service's first layer:
  1. Accept Entra on-behalf-of tokens on `/mcp`.
  2. Runtime `agent` for the panel.
  3. Due-task events and the outbox.
