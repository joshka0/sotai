-- ADR 0045: HTML is a binary page, never Markdown or an imported executable.
ALTER TABLE pages_index DROP CONSTRAINT pages_index_kind_check;
ALTER TABLE pages_index ADD CONSTRAINT pages_index_kind_check
  CHECK (kind IN ('doc','board','table','pdf','office','form','base','artifact'));
ALTER TABLE trash_items DROP CONSTRAINT trash_items_kind_check;
ALTER TABLE trash_items ADD CONSTRAINT trash_items_kind_check
  CHECK (kind IN ('doc','board','table','pdf','office','form','base','artifact','folder','space'));
ALTER TABLE instance_settings ADD COLUMN html_artifacts_enabled boolean NOT NULL DEFAULT false;
-- Old versions have no recorded author. Removing a person preserves the version.
ALTER TABLE page_versions ADD COLUMN author_id uuid REFERENCES users(id) ON DELETE SET NULL;

-- Public assets are capabilities by hash (ADR 0007). This store has no public lookup route.
CREATE TABLE html_artifact_blobs (
  sha256 text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bytes bytea NOT NULL CHECK (octet_length(bytes) <= 1048576),
  size integer GENERATED ALWAYS AS (octet_length(bytes)) STORED
);
ALTER TABLE page_content ADD COLUMN artifact_sha256 text REFERENCES html_artifact_blobs(sha256);
ALTER TABLE page_versions ADD COLUMN artifact_sha256 text REFERENCES html_artifact_blobs(sha256);
ALTER TABLE page_content ADD CONSTRAINT page_content_one_blob CHECK (blob_sha256 IS NULL OR artifact_sha256 IS NULL);
ALTER TABLE page_versions ADD CONSTRAINT page_versions_one_blob CHECK (blob_sha256 IS NULL OR artifact_sha256 IS NULL);

-- Deferred cleanup sees all reference changes in the transaction, including
-- copies/restores that insert a replacement reference before removing one.
CREATE FUNCTION collect_html_artifact_blob() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_sha text;
BEGIN
  IF TG_TABLE_NAME = 'html_artifact_blobs' THEN
    target_sha := NEW.sha256;
  ELSE
    target_sha := OLD.artifact_sha256;
  END IF;
  IF target_sha IS NULL THEN RETURN NULL; END IF;
  -- Writers hold this same lock from their blob upsert until reference commit.
  PERFORM 1 FROM html_artifact_blobs WHERE sha256=target_sha FOR UPDATE;
  DELETE FROM html_artifact_blobs b WHERE b.sha256=target_sha
    AND NOT EXISTS (SELECT 1 FROM page_content c WHERE c.artifact_sha256=b.sha256)
    AND NOT EXISTS (SELECT 1 FROM page_versions v WHERE v.artifact_sha256=b.sha256);
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER html_artifact_blob_created_gc
  AFTER INSERT ON html_artifact_blobs DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION collect_html_artifact_blob();
CREATE CONSTRAINT TRIGGER html_artifact_content_gc
  AFTER DELETE OR UPDATE ON page_content DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION collect_html_artifact_blob();
CREATE CONSTRAINT TRIGGER html_artifact_version_gc
  AFTER DELETE OR UPDATE ON page_versions DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION collect_html_artifact_blob();
CREATE INDEX page_content_artifact_blob ON page_content(artifact_sha256) WHERE artifact_sha256 IS NOT NULL;
CREATE INDEX page_versions_artifact_blob ON page_versions(artifact_sha256) WHERE artifact_sha256 IS NOT NULL;
