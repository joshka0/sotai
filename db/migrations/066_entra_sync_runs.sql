-- The last 20 runs of the Entra directory sync (ADR 0028). One row per finished
-- run that held the sync lock; a run that found the lock taken is not stored.
-- Items hold ids only (Folio user id, Entra object id or group key): a removed
-- user's name must not outlive the removal (ADR 0012).
CREATE TABLE entra_sync_runs (
  id           bigserial PRIMARY KEY,
  started_at   timestamptz NOT NULL,
  finished_at  timestamptz NOT NULL,
  trigger      text NOT NULL CHECK (trigger IN ('schedule', 'manual')),
  outcome      text NOT NULL CHECK (outcome IN ('ok', 'held', 'failed')),
  -- Commands the run applied, and (for a held run) the ones it would apply, per kind.
  counts       jsonb NOT NULL DEFAULT '{}',
  planned      jsonb NOT NULL DEFAULT '{}',
  -- [{kind, target, reason}] items the kernel refused; they never abort a run.
  refused      jsonb NOT NULL DEFAULT '[]',
  -- [{kind, target}] disables and deletes that a held run waits to apply.
  held         jsonb NOT NULL DEFAULT '[]',
  hold_reason  text CHECK (hold_reason IN ('cap', 'empty_scope')),
  -- Digest of the planned (kind, target) pairs; "Apply held changes" applies only a plan with the same digest.
  plan_hash    text,
  applied_held boolean NOT NULL DEFAULT false,
  error        text
);
