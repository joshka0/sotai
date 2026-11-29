-- ADR 0007: binary pages share the content row lock and revision sequence.
ALTER TABLE page_content ADD COLUMN blob_sha256 text REFERENCES assets(sha256);
ALTER TABLE page_versions ADD COLUMN blob_sha256 text REFERENCES assets(sha256);
ALTER TABLE page_versions ADD COLUMN path text;
ALTER TABLE page_content ADD COLUMN properties text NOT NULL DEFAULT '';
ALTER TABLE page_versions ADD COLUMN properties text NOT NULL DEFAULT '';
ALTER TABLE space_files ADD COLUMN deleted boolean NOT NULL DEFAULT false;
CREATE TABLE space_settings (
  space_slug text NOT NULL REFERENCES spaces(slug) ON DELETE CASCADE,
  name text NOT NULL,
  content text NOT NULL,
  PRIMARY KEY (space_slug, name)
);
ALTER TABLE page_content ADD COLUMN trash_id uuid REFERENCES trash_items(id) ON DELETE CASCADE;
CREATE TABLE trash_files (
  trash_id uuid NOT NULL REFERENCES trash_items(id) ON DELETE CASCADE,
  path text NOT NULL,
  size bigint NOT NULL,
  mtime timestamptz NOT NULL,
  sha256 text NOT NULL REFERENCES assets(sha256),
  PRIMARY KEY (trash_id, path)
);
