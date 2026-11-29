-- The fence of the Entra directory sync (ADR 0028). The run lock is a session
-- lock on one connection; if that connection dies while the process lives,
-- PostgreSQL frees the lock and a second run can start. Each run adds one to
-- `generation` under the authorization lock when it starts, and each item it
-- applies checks, inside its own authorization transaction, that the
-- generation is still the run's own. An older run then stops. One row.
CREATE TABLE entra_sync_generation (
  only_row   boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  generation bigint NOT NULL DEFAULT 0
);
INSERT INTO entra_sync_generation DEFAULT VALUES;
