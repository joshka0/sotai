-- ADR 0007: canvas pages and canvas link syntax are removed in the greenfield store.
ALTER TABLE pages_index DROP CONSTRAINT pages_index_kind_check;
ALTER TABLE pages_index ADD CONSTRAINT pages_index_kind_check
  CHECK (kind IN ('doc','board','table','pdf','office','form','base'));
ALTER TABLE trash_items DROP CONSTRAINT trash_items_kind_check;
ALTER TABLE trash_items ADD CONSTRAINT trash_items_kind_check
  CHECK (kind IN ('doc','board','table','pdf','office','form','base','folder','space'));
ALTER TABLE page_links DROP CONSTRAINT page_links_syntax_check;
ALTER TABLE page_links ADD CONSTRAINT page_links_syntax_check
  CHECK (syntax IN ('md','wikilink','embed','image','html','reference'));
