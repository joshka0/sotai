ALTER TABLE accounts ADD COLUMN tenant_id text;
ALTER TABLE accounts ADD COLUMN email_binding_revision bigint NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN email_refresh_generation bigint NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD CONSTRAINT accounts_id_user_unique UNIQUE (id, user_id);

CREATE TABLE account_email_proofs (
  account_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('entra_graph', 'pinned_invite')),
  canonical_email text NOT NULL,
  binding_revision bigint NOT NULL,
  checked_at timestamptz NOT NULL,
  object_id text,
  tenant_id text,
  matched_attribute text CHECK (matched_attribute IN ('mail', 'userPrincipalName')),
  matched_value text,
  verified_domain text,
  invite_id uuid,
  inviter_id uuid,
  event_sequence bigint,
  FOREIGN KEY (account_id, user_id) REFERENCES accounts(id, user_id) ON DELETE CASCADE,
  CHECK (
    (source = 'entra_graph' AND object_id IS NOT NULL AND tenant_id IS NOT NULL
      AND matched_attribute IS NOT NULL AND matched_value IS NOT NULL AND verified_domain IS NOT NULL
      AND invite_id IS NULL AND inviter_id IS NULL)
    OR (source = 'pinned_invite' AND invite_id IS NOT NULL AND inviter_id IS NOT NULL
      AND object_id IS NULL AND tenant_id IS NULL AND matched_attribute IS NULL
      AND matched_value IS NULL AND verified_domain IS NULL)
  )
);
CREATE INDEX account_email_proofs_user_idx ON account_email_proofs(user_id);

CREATE FUNCTION invalidate_account_email_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.account_id, OLD.provider_id, OLD.user_id, OLD.tenant_id)
      IS DISTINCT FROM (NEW.account_id, NEW.provider_id, NEW.user_id, NEW.tenant_id) THEN
    DELETE FROM account_email_proofs WHERE account_id = OLD.id;
    NEW.email_binding_revision := OLD.email_binding_revision + 1;
    NEW.email_refresh_generation := OLD.email_refresh_generation + 1;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER invalidate_account_email_proof BEFORE UPDATE ON accounts
FOR EACH ROW EXECUTE FUNCTION invalidate_account_email_proof();

CREATE FUNCTION invalidate_user_email_proofs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.email, OLD.is_system) IS DISTINCT FROM (NEW.email, NEW.is_system) THEN
    DELETE FROM account_email_proofs WHERE user_id = OLD.id;
    UPDATE accounts SET email_binding_revision = email_binding_revision + 1,
      email_refresh_generation = email_refresh_generation + 1 WHERE user_id = OLD.id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER invalidate_user_email_proofs BEFORE UPDATE OF email, is_system ON users
FOR EACH ROW EXECUTE FUNCTION invalidate_user_email_proofs();
