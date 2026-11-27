import { ulid } from 'ulidx';
import type { Actor } from './authz/types.js';
import { indexNewTextPages } from './content/newTextPages.js';
import { admitIndexedTree, registerFolder } from './authorization/registration.js';

export async function seedStarterSpace(actor: Actor, space: string): Promise<void> {
  // The creator gives each title, as a create-page request does: the authorization node takes it as its name in this transaction.
  const seeds = [
    { relPath: 'index.md', title: 'Home', body: '# Home\n\nWelcome to your team workspace.\n' },
    { relPath: 'how-we-work.md', title: 'How we work', body: '# How we work\n\n## Working agreements\n\nWrite the practices your team follows.\n' },
    { relPath: '_templates/meeting-notes.md', title: 'Meeting notes', body: '# Meeting notes\n\n## Attendees\n\n## Discussion\n\n## Decisions\n\n## Next actions\n' },
  ].map(({ relPath, title, body }) => { const id = ulid(); return { id, relPath, title, text: `---\nid: ${id}\n---\n${body}` }; });
  await indexNewTextPages(space, seeds);
  await admitIndexedTree(actor, space);
  await registerFolder(actor, space, space, 'Runbooks');
}
