-- When the last run with outcome `ok` finished (ADR 0028). It lives apart from
-- entra_sync_runs, which keeps only the last 20 runs: 20 failed or held runs
-- must not make the sync forget a good run. One row; the CHECK keeps it so.
CREATE TABLE entra_sync_last_ok (
  only_row    boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  finished_at timestamptz NOT NULL
);
INSERT INTO entra_sync_last_ok (finished_at)
  SELECT max(finished_at) FROM entra_sync_runs WHERE outcome = 'ok' HAVING count(*) > 0;
