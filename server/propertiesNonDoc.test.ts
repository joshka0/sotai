

/**
 * Properties of non-document pages (15.10.2026): data tables and forms keep
 * them in their own front matter next to the reserved keys (never shown,
 * never edited, never lost — not by a properties save, not by a table or
 * form save); boards, PDFs and Office files keep them in a sidecar
 * `.sotai/<path>.props.yaml` (one commit per save, created by the first
 * property, deleted with the last, moved / trashed / restored with the page,
 * picked up from git on a scan). All of them feed the page index: tags,
 * `prop:` / `tag:` search, sotai_get_page_metadata, the space's known keys.
 */
import { describe } from 'vitest';
import { registerPropertiesNonDocFixture } from './propertiesNonDoc/fixture.js';
import { registerTablesForms } from './propertiesNonDoc/tablesForms.js';
import { registerSidecars } from './propertiesNonDoc/sidecars.js';
import { registerPure } from './propertiesNonDoc/pure.js';

registerPure();

describe('properties of tables, forms, boards and files (real PG + git)', () => {
  registerPropertiesNonDocFixture();
  registerTablesForms();
  registerSidecars();
});
