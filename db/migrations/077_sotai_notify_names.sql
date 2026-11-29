-- The two notify functions and channels take the current product name. The triggers keep
-- their functions through the rename, and a function body names its channel.
ALTER FUNCTION folio_notify_tree_changed() RENAME TO sotai_notify_tree_changed;
ALTER FUNCTION folio_notify_page_properties() RENAME TO sotai_notify_page_properties;

CREATE OR REPLACE FUNCTION sotai_notify_tree_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  slug text;
  old_slug text;
  pid text;
BEGIN
  IF TG_TABLE_NAME = 'pages_index' THEN
    IF TG_OP = 'DELETE' THEN
      slug := OLD.space_slug;
    ELSE
      slug := NEW.space_slug;
      IF TG_OP = 'UPDATE' AND OLD.space_slug IS DISTINCT FROM NEW.space_slug THEN
        old_slug := OLD.space_slug;
      END IF;
    END IF;
  ELSE
    -- page_access and page_access_grants: both carry page_id.
    IF TG_OP = 'DELETE' THEN
      pid := OLD.page_id;
    ELSE
      pid := NEW.page_id;
    END IF;
    -- No row means the page itself is being deleted (the cascade got here
    -- second); its own pages_index trigger has already announced that.
    SELECT p.space_slug INTO slug FROM pages_index p WHERE p.id = pid;
  END IF;

  IF slug IS NOT NULL THEN
    PERFORM pg_notify('sotai_tree_changed', json_build_object('schema', current_schema(), 'space', slug)::text);
  END IF;
  IF old_slug IS NOT NULL THEN
    PERFORM pg_notify('sotai_tree_changed', json_build_object('schema', current_schema(), 'space', old_slug)::text);
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION sotai_notify_page_properties() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('sotai_page_properties', json_build_object('schema', current_schema(), 'space', NEW.space_slug, 'id', NEW.id)::text);
  RETURN NULL;
END;
$$;
