ALTER TABLE page_ocr
  ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  ADD COLUMN deadline_at timestamptz;
DROP INDEX page_ocr_pending;
CREATE INDEX page_ocr_pending ON page_ocr(updated_at, page_id) WHERE status = 'pending';
