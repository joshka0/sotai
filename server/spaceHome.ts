/**
 * The template home page of a space: `index.md` at the space root.
 *
 * `seedSpaceHome` is the one writer. A new space (authorization/resources.ts createSpace) and the one-off backfill
 * (scripts/backfillSpaceHomes.ts) both call it, so both write the same page. It writes nothing when the space has
 * a home already: `index.md`, or a root `README.md` that the space resolves as its home (a git repository).
 */
import { ulid } from 'ulidx';
import type { Actor } from './authz/types.js';
import { indexNewTextPages } from './content/newTextPages.js';
import { admitIndexedTree } from './authorization/registration.js';
import { queryOne } from './db/pool.js';

export const SPACE_HOME_PATH = 'index.md';

/** A name as one line of inline markdown: whitespace runs collapse, markup characters lose their meaning. */
function inlineName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().replace(/([\\`*_[\]<>#|~&])/g, '\\$1');
}

/** The template home page for a space called `name`. The heading is the space name, so the page title is the space name. */
export function spaceHomeBody(name: string): string {
  const title = inlineName(name);

  return `# ${title}

Welcome to the ${title} space. This is its home page: everyone in the space sees it first. Edit it to say what the space is for.

## About this space

_Replace this with what the space covers, who looks after it, and where to ask questions._
`;
}

/** The space has a root page that serves as its home: `index.md`, or a root `README.md` (the web app's findSpaceRootPage). */
export async function spaceHasHome(space: string): Promise<boolean> {
  return Boolean(await queryOne(`SELECT 1 FROM pages_index WHERE space_slug = $1 AND path IN ('index.md', 'README.md') LIMIT 1`, [space]));
}

/**
 * Writes the template home page and admits it to the authorization tree. Call inside an authorization transaction:
 * its lock makes the check and the write one step, so two callers cannot both write a home.
 * Returns false, writing nothing, when the space has a home.
 */
export async function seedSpaceHome(actor: Actor, space: string, name: string): Promise<boolean> {
  if (await spaceHasHome(space)) return false;
  const id = ulid();
  // A space whose name is blank (old data) is titled with its slug.
  const title = name.replace(/\s+/g, ' ').trim() || space;
  // The creator gives the title, as a create-page request does: the authorization node takes it as its name now.
  await indexNewTextPages(space, [{ id, relPath: SPACE_HOME_PATH, title, text: `---\nid: ${id}\n---\n${spaceHomeBody(title)}` }]);
  await admitIndexedTree(actor, space, new Set([id]));

  return true;
}
