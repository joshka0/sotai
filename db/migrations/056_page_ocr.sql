CREATE TABLE page_ocr (
  page_id text NOT NULL REFERENCES page_content(page_id) ON DELETE CASCADE,
  blob_sha256 text NOT NULL REFERENCES assets(sha256),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'done', 'failed')),
  engine text NOT NULL DEFAULT 'tesseract-eng',
  text text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  PRIMARY KEY (page_id, blob_sha256),
  CHECK ((status = 'done') = (text IS NOT NULL)),
  CHECK ((status = 'failed') = (error IS NOT NULL))
);
CREATE INDEX page_ocr_pending ON page_ocr(created_at) WHERE status = 'pending';
