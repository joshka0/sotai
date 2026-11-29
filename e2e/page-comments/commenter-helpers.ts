// Shared by the ADR 0021 gate cases (F26-F48).
import assert from 'node:assert/strict';
import { type World, type Thread } from './client.ts';

export const as = (p: { cookie: string }) => ({ cookie: p.cookie });

export const forbidden = (status: number, label: string) => assert.equal(status, 403, `${label}: expected 403, got ${status}`);

export const refused = (status: number, label: string) => assert.ok([401, 403, 404].includes(status), `${label}: expected a refusal (401, 403 or 404), got ${status}`);

export const gone = (status: number, label: string) => assert.ok([403, 404, 410].includes(status), `${label}: expected the page to be gone, got ${status}`);

export const quiet = () => new Promise((resolve) => setTimeout(resolve, 1500));

export const PAGE_TEXT = 'Q3 budget review.\n\nFinance needs the revised travel numbers before Friday.\n';

export const readingText = (tag: string) => `# Budget sign-off ${tag}\n\nFinance needs the revised travel numbers before Friday.\n\n| Item | Owner |\n|---|---|\n| Budget sign-off ${tag} | Dana |\n\nBudget sign-off ${tag} is due on Friday.\n`;

export const commentAction = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Comment', exact: true });

export function commenterHelpers(w: World) {
  const notes = (who: import('./client.ts').Person, page: string, kind?: string) => w.commentNotes(who, page).then((all) => all.filter((n) => !kind || n.kind === kind));

  const trashId = async (page: string) => {
    const items = w.ok(await w.http('/api/trash', 'GET', undefined, as(w.admin)), 'list trash').items as { id: string; pageId: string }[];
    const item = items.find((i) => i.pageId === page);
    assert.ok(item, `the page ${page} must be in the trash`);

    return item.id;
  };

  /** Every write a commenter would try on a page; all of them must be refused and store nothing. */
  const assertNoWrites = async (page: string, who: { cookie?: string; token?: string }, thread: Thread, own: { id: string } | undefined, tag: string, label: string) => {
    forbidden((await w.create(page, who, { body: `${label} anchored ${tag}` })).status, `${label} creates a thread`);
    forbidden((await w.createRaw(page, who, { body: `${label} page-level ${tag}` })).status, `${label} creates a page-level thread`);
    forbidden((await w.reply(page, thread.id, who, `${label} replies ${tag}`)).status, `${label} replies`);

    if (own) {
      forbidden((await w.edit(page, thread.id, own.id, who, `${label} edits ${tag}`)).status, `${label} edits`);
      forbidden((await w.remove(page, thread.id, own.id, who)).status, `${label} deletes`);
    }

    assert.equal(await w.rowsWith('page_comments', tag), 0, `${label}: no refused request stored a row`);
  };

  return { notes, trashId, assertNoWrites };
}
