# Telemetry, workload and score: failure list

This list states every way the hill-climb telemetry can fail. An independent
author turns each item into a check. The author of the code does not write
those checks.

Scope:

- `server/telemetry.ts`: OpenTelemetry owns server spans and exports them over
  OTLP/HTTP.
- `server/sentry.ts`: Sentry keeps errors and attaches them to the active
  OpenTelemetry span. It sends no spans of its own.
- `e2e/workload/run.ts`: a fast scripted workload against a private stack. It
  writes one `run.json` per run.
- `scripts/score.ts`: prints the scorecard of one or two git SHAs as JSON.

## Telemetry

| Id | Failure |
|---|---|
| T1 | With no `OTEL_EXPORTER_OTLP_ENDPOINT` and no `SENTRY_DSN`, the server registers a tracer provider, opens a connection for telemetry, or patches a module. The public promise is that an ordinary instance contacts nobody. |
| T2 | With `OTEL_EXPORTER_OTLP_ENDPOINT` set, a served request produces no server span at that endpoint. |
| T3 | An exported span lacks the resource attributes `service.name`, `service.namespace`, `service.version` (= `SOTAI_RELEASE`) or `deployment.environment`, or `SOTAI_RUN_ID` is set but `sotai.run.id` is missing. |
| T4 | An exported span attribute or span name holds a query string, a token in a path (`/share/`, `/invite/`, `/api/share/`, `/api/invite/`, `/oauth/authorize/`, `/oauth/token/`), a cookie, an `Authorization` or other request header value, or a request body. |
| T5 | An exported database span holds a bound parameter value (a page title, a body, an e-mail address) instead of only the statement with placeholders. |
| T6 | A request to `/api/health`, `/assets/*`, `/a/*`, `/files/*`, `/favicon*`, `/robots*` or `/og/*` is exported. |
| T7 | An outgoing request (git host, object store, AI provider) carries a `traceparent` or `baggage` header. |
| T8 | An incoming `traceparent` header makes the server sample, join or continue a caller's trace. |
| T9 | One OTLP export request holds more than 200 spans. Maple Local rejects it. |
| T10 | An unreachable or slow OTLP endpoint makes a request fail, slows a request by more than the export timeout, crashes the process, or grows memory without bound. |
| T11 | `SENTRY_TRACES_SAMPLE_RATE` is not the share of root requests exported: `0` still exports, `1` drops some, or a child span is sampled apart from its root. |
| T12 | With `SENTRY_DSN` set, spans do not reach the Sentry OTLP endpoint with the auth headers that `getOtlpTracesEndpoint` gives, or a captured server error does not carry the trace id of the request span. |
| T13 | On `SIGTERM`, spans that ended before the signal are lost instead of flushed within the shutdown timeout. |
| T14 | `SENTRY_PROFILES=1` no longer produces CPU profiles in Sentry, or crashes when `@sentry/profiling-node` is absent. |

## Workload run

| Id | Failure |
|---|---|
| W1 | A run writes no `run.json`, or writes it only on success. A setup failure or an interrupt must still write one with the failure. |
| W2 | `run.json` lacks `sha`, `dirty`, `runId`, `started`, `elapsedMs`, `iterations`, the per-operation counts, errors and latency percentiles, or the command that reproduces the run. |
| W3 | The server of the run exports spans whose `service.version` or `sotai.run.id` differ from the `sha` and `runId` in `run.json`. |
| W4 | A run leaves a container, a volume, a server process or a data folder behind. |
| W5 | A run touches `data/`, reads `.env`, or reuses the development database. |
| W6 | Two runs of the same SHA give operation counts that differ: the workload is not deterministic. |

## Score

| Id | Failure |
|---|---|
| S1 | `npm run score -- <sha>` prints anything but one JSON document on stdout, or exits 0 when it found no data for the SHA. |
| S2 | `npm run score -- <a> <b>` mixes spans of other runs, other services or other SHAs into a metric. |
| S3 | A metric reports a percentile from fewer samples than the minimum it names, without marking it as not comparable. |
| S4 | An unreachable Maple gives a stack trace instead of one line that names `MAPLE_URL`. |
| S5 | A gate `results.json` of the SHA is ignored, or one of another SHA is counted. |

## Background units, log correlation and crash flush

Scope: `withUnitSpan` and `logTraceFields` in `server/telemetry.ts`, the six
scheduled jobs that call `withUnitSpan`, and the `uncaughtException` handler in
`server/index.ts`.

| ID | Failure |
| --- | --- |
| U1 | With tracing off, `withUnitSpan` changes the result, the rejection, or the timing of `work`, or registers a tracer. |
| U2 | With tracing on, a unit span is not a root: it joins the trace of a request or of another unit. |
| U3 | A `pg` or `ioredis` call inside a unit makes no child span (`requireParentSpan` drops it). |
| U4 | A unit that rejects resolves, or the caller gets a different error than `work` threw. |
| U5 | A unit span holds error text, an exception event, a page id, a path or any attribute other than `sotai.unit.outcome`. |
| U6 | A unit span does not end when `work` rejects, so it never exports. |
| U7 | `sotai.unit.outcome` is missing, or is `ok` for a rejected unit or `error` for a resolved one. |
| U8 | One of these jobs runs outside its span: OCR recovery (`sotai.ocr.recover`), OCR job (`sotai.ocr.job`), Entra scheduled sync (`sotai.entra.sync`), index sweep of one page (`sotai.index.page`), task reminder scan and worker (`sotai.task_reminders.scan`, `sotai.task_reminders.worker`), audit retention (`sotai.audit.retention`), asset transfer cleanup (`sotai.asset_transfer.cleanup`). |
| U9 | An idle OCR tick (no job claimed) or an idle sweeper poll makes a span. |
| L1 | A request log line inside a sampled span lacks `trace_id` and `span_id`, or carries ids of another span. |
| L2 | With tracing off, or outside a sampled span, a log line carries `trace_id` or `span_id` (for example all-zero ids). |
| C1 | After an uncaught exception, the process exits before ended spans are flushed, or waits longer than about 2 s for an unreachable receiver. |
| C2 | After an uncaught exception, a telemetry flush failure stops the Sentry flush or the exit with code 1. |
