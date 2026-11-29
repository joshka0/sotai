/**
 * The front matter keys a new document is created with (CreatePageBody.properties).
 * They go through the same rules as PUT /api/pages/:id/properties — key and value
 * checks, Sotai's reserved keys, the space's declared types — and are written into
 * the text of the page being created, so the page and its properties commit
 * together or not at all.
 */
import { readFrontmatterBlock, writeFrontmatterKeys } from './frontmatter.js';
import { planPropertyEdits } from './properties.js';
import { readDeclaredTypes } from './propertyTypes.js';
import { transactionDb } from './authorization/store.js';

/** `text` (a new document's file text) with `properties` written into its front matter block, in the create's authorization transaction. Throws a 400 for a refused key or value. */
export async function withInitialProperties(text: string, properties: Record<string, unknown>, space: string): Promise<string> {
  const edits = planPropertyEdits(readFrontmatterBlock(text).data, properties, (await readDeclaredTypes(transactionDb(), space)).types);

  return edits.size === 0 ? text : writeFrontmatterKeys(text, edits);
}
