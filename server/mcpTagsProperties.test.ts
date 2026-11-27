

/**
 * MCP sotai_list_tags, sotai_rename_tag, sotai_set_page_properties, sotai_list_properties and sotai_save_base (16.10.2026), real PG + real files + git,
 * through the SDK's in-memory transport (so the tool registration, the zod input schema and the outputSchema are all
 * exercised: the client and the server each validate every successful answer against the tool's outputSchema).
 *
 * What is proven here is the wiring: role and scope gates, the page ACL (a closed page never shows in a count, a sample or
 * a preview; a page the caller cannot edit is skipped, never written), the 409 answers, and that each tool reaches the
 * same code as the web app's route. The rules themselves (tag rewriting, property write rules, the base parser) have
 * their own suites: tags.test.ts, properties*.test.ts, bases/bases.test.ts.
 */
import { describe } from 'vitest';
import { registerMcpTagsPropertiesFixture } from './mcpTagsProperties/fixture.js';
import { registerTags } from './mcpTagsProperties/tags.js';
import { registerPropertyKeys } from './mcpTagsProperties/propertyKeys.js';
import { registerPropertyWrites } from './mcpTagsProperties/propertyWrites.js';
import { registerBases } from './mcpTagsProperties/bases.js';
import { registerRenames } from './mcpTagsProperties/renames.js';

describe('MCP tags, properties and bases (real PG + git)', () => {
  registerMcpTagsPropertiesFixture();
  registerTags();
  registerPropertyKeys();
  registerPropertyWrites();
  registerBases();
  registerRenames();
});
