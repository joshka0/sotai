# ADR 0020: Automatic request retries for reads only

Date: 2026-10-29

Topic: [[effect-folio-request-retry]]

## Context

The browser request core retries GET, PUT and DELETE after transport failures
and selected HTTP errors. A write can commit before its response is lost.
Replaying that write can create a version, remove a recreated target, or
reverse another person's change. The HTTP method does not prove replay safety.

## Options

- Keep GET, PUT and DELETE retries. This can repeat a committed write.
- Add route exceptions. Each exception needs a separate replay-safety contract.
- Retry GET only. Report lost write responses as unknown outcomes.

## Choice

The operator selects GET-only automatic retry on 2026-10-29.
The shared request core sends each write once. `WriteOutcomeUnknownError`
identifies a lost write response. The existing error display translates its
message and explains that the server may have applied the change.
An HTTP error response remains `ApiError`. The request core does not reload
pages. GET keeps its retry delays and its existing offline rule.

## Consequences

An online page create with a lost response no longer creates a local twin.
The transport cannot prove that the server never received that request.
Creation while already offline keeps its local path.
The offline sync queue keeps its explicit retry key and its own retry loop.
Collaborative editing keeps websocket acknowledgements.
These application protocols remain separate from automatic HTTP retry.
