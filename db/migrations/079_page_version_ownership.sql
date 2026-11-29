-- Operator decision, 2026-11-14 (ADR 0045): restored pages keep all history.
-- Existing orphan history is live-data deletion: report first, then require
-- explicit session approval of the exact count and row-id fingerprint.
DO $$
DECLARE
  orphan_count bigint;
  orphan_fingerprint text;
  approval text;
  removed bigint;
BEGIN
  LOCK TABLE page_content, page_versions IN SHARE ROW EXCLUSIVE MODE;
  SELECT count(*), md5(COALESCE(string_agg(v.id::text, ',' ORDER BY v.id), ''))
    INTO orphan_count, orphan_fingerprint
    FROM page_versions v
    WHERE NOT EXISTS (SELECT 1 FROM page_content c WHERE c.page_id=v.page_id);
  approval := orphan_count::text || ':' || orphan_fingerprint;
  RAISE NOTICE '079 orphan page_versions: count=%, fingerprint=%, approval=%', orphan_count, orphan_fingerprint, approval;
  IF orphan_count > 0 AND current_setting('sotai.orphan_versions_approval', true) IS DISTINCT FROM approval THEN
    RAISE EXCEPTION '079 requires operator approval before deleting % orphan page_versions; no rows deleted. Rerun with PostgreSQL session setting sotai.orphan_versions_approval=% after approval.', orphan_count, approval;
  END IF;
  DELETE FROM page_versions v WHERE NOT EXISTS (SELECT 1 FROM page_content c WHERE c.page_id=v.page_id);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE '079 orphan page_versions removed: %', removed;
END;
$$;
-- Finish deferred blob cleanup before changing its referencing table.
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE page_versions ADD CONSTRAINT page_versions_content_owner
  FOREIGN KEY (page_id) REFERENCES page_content(page_id) ON DELETE CASCADE;
