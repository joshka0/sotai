-- The kernel log is append-only. Domain ids are separate from kernel ids.
CREATE TABLE authorization_log (
  sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  record jsonb NOT NULL
);
CREATE FUNCTION authorization_log_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'authorization_log is append-only'; END;
$$;
CREATE TRIGGER authorization_log_immutable BEFORE UPDATE OR DELETE ON authorization_log
FOR EACH ROW EXECUTE FUNCTION authorization_log_immutable();
CREATE TABLE authorization_ids (
  kind text NOT NULL,
  id text NOT NULL,
  nat bigint NOT NULL CHECK (nat >= 0),
  metadata jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (kind, id),
  UNIQUE (kind, nat)
);
CREATE TABLE authorization_nodes (
  id text PRIMARY KEY,
  parent text REFERENCES authorization_nodes(id),
  type text NOT NULL CHECK (type IN ('instance', 'space', 'folder', 'page')),
  space text,
  path text NOT NULL,
  name text NOT NULL,
  deleted boolean NOT NULL DEFAULT false
);
CREATE TABLE authorization_retries (
  actor text NOT NULL,
  key text NOT NULL,
  answer jsonb NOT NULL,
  PRIMARY KEY (actor, key)
);
ALTER TABLE invites ADD COLUMN grants jsonb NOT NULL DEFAULT '[]';
