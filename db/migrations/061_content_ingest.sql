-- Content ingest (ADR 0019).

-- Replicas share one authorization kernel. Every authorization transaction that
-- changes kernel data advances this revision in its own commit, so another
-- replica can tell that its loaded state is stale.
CREATE TABLE authorization_revision (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL
);
INSERT INTO authorization_revision (singleton, revision) VALUES (true, 0);

-- MCP attachment transfer: private staging. Rows are temporary operational
-- data; a completed attachment lives in `assets` like any other upload.
CREATE TABLE asset_upload_sessions (
  upload_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_kind text NOT NULL CHECK (credential_kind IN ('personalToken', 'mcpOAuth')),
  credential_id text NOT NULL,
  retry_key text NOT NULL,
  space_slug text NOT NULL,
  page_id text NOT NULL,
  asset_mode text NOT NULL CHECK (asset_mode IN ('store', 'repo')),
  filename text NOT NULL,
  size bigint NOT NULL CHECK (size BETWEEN 0 AND 52428800),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  state text NOT NULL CHECK (state IN ('receiving', 'ready', 'complete', 'cancelled', 'expired', 'failed')),
  next_offset bigint NOT NULL DEFAULT 0 CHECK (next_offset BETWEEN 0 AND size),
  reason text,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  absolute_expires_at timestamptz NOT NULL,
  receipt_expires_at timestamptz,
  UNIQUE (user_id, credential_kind, credential_id, retry_key)
);
CREATE INDEX asset_upload_sessions_state ON asset_upload_sessions (state, user_id);

CREATE TABLE asset_upload_chunks (
  upload_id text NOT NULL REFERENCES asset_upload_sessions(upload_id) ON DELETE CASCADE,
  "offset" bigint NOT NULL CHECK ("offset" >= 0),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 524288),
  PRIMARY KEY (upload_id, "offset")
);

-- Capacity admission locks: the global row, then one row per user.
CREATE TABLE asset_upload_reservations (scope text PRIMARY KEY);
INSERT INTO asset_upload_reservations (scope) VALUES ('global');

-- Markdown import shares the import job model. `state` is operational data
-- (the source-path-to-page map) that the job API never returns.
ALTER TABLE import_jobs
  ADD COLUMN state jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN retry_actor text,
  ADD COLUMN retry_key text;
CREATE UNIQUE INDEX import_jobs_retry ON import_jobs (user_id, retry_actor, retry_key) WHERE retry_key IS NOT NULL;

-- Existing jobs are Confluence jobs. Their report entries get a reason code.
UPDATE import_jobs SET job = job || jsonb_build_object(
  'sourceKind', 'confluence',
  'reasonCode', CASE WHEN job->>'error' = 'Import interrupted by a server restart.' THEN 'interrupted' WHEN job->>'status' = 'error' THEN 'source_failed' END,
  'warnings', COALESCE(job->'warnings', '[]'::jsonb),
  'report', jsonb_build_object(
    'imported', COALESCE(job->'report'->'imported', '[]'::jsonb),
    'skipped', (SELECT COALESCE(jsonb_agg(e || '{"reasonCode": "unclassified"}'::jsonb), '[]'::jsonb) FROM jsonb_array_elements(COALESCE(job->'report'->'skipped', '[]'::jsonb)) e),
    'failed', (SELECT COALESCE(jsonb_agg(e || '{"reasonCode": "unclassified"}'::jsonb), '[]'::jsonb) FROM jsonb_array_elements(COALESCE(job->'report'->'failed', '[]'::jsonb)) e)))
WHERE NOT job ? 'sourceKind';
