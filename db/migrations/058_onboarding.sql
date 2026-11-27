ALTER TABLE users ADD COLUMN dismissed_hints text[] NOT NULL DEFAULT '{}';
ALTER TABLE users ADD CONSTRAINT users_dismissed_hints_known
  CHECK (dismissed_hints <@ ARRAY['ask-ai', 'graph', 'table']::text[]);

CREATE TABLE import_jobs (
  id text PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  job jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX import_jobs_space ON import_jobs ((job->>'targetSpace'), created_at DESC);
