import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as fixture from './fixture.js';
import * as storage from './storage.js';
import * as collab from './collab.js';
import { readPageContentRow, writePageContent } from './content/pageContent.js';
import { renameFormDirect } from './content/rename.js';

const pause = vi.hoisted(() => ({ id: '', reached: () => {}, resume: Promise.resolve() }));

vi.mock('./content/pageContent.js', async (original) => {
  const actual = await original<typeof import('./content/pageContent.js')>();

  return {
    ...actual,
    writePageContent: async (...args: Parameters<typeof actual.writePageContent>) => {
      if (args[1] === pause.id) {
        pause.id = '';
        pause.reached();
        await pause.resume;
      }

      return actual.writePageContent(...args);
    },
  };
});

let cleanup: () => Promise<void>;

const spaces: string[] = [];

beforeAll(async () => {
  cleanup = await setUpTestSchema();
});

afterEach(async () => {
  pause.id = '';

  for (const s of spaces.splice(0)) await deleteTestSpace(s);
});

afterAll(async () => {
  await cleanup();
});

async function setup() {
  const space = await fixture.createSpace(`Review ${Date.now()} ${Math.random()}`, null);
  spaces.push(space.slug);

  return space.slug;
}

it.each(['rename', 'move'] as const)('FR-A: a committed %s continues relinking after a source is deleted', async (operation) => {
  const space = await setup();
  const target = await fixture.createPage({ space, parentPath: '', kind: 'doc', title: 'Target' });
  const first = await fixture.createPage({ space, parentPath: '', kind: 'doc', title: 'First' });
  const second = await fixture.createPage({ space, parentPath: '', kind: 'doc', title: 'Second' });
  await storage.writeDocBody(first.id, '# First\n\n[link](target.md)\n');
  await storage.writeDocBody(second.id, '# Second\n\n[link](target.md)\n');
  let release!: () => void, reached!: () => void;

  const waiting = new Promise<void>((r) => {
    reached = r;
  });

  pause.resume = new Promise<void>((r) => {
    release = r;
  });
  pause.reached = reached;
  pause.id = first.id;
  const author = { name: 'Editor', email: 'editor@example.com' };

  const result = (operation === 'rename' ? collab.renamePageSlug(target.id, 'renamed') : collab.movePage(target.id, 'archive', author)).then(
    (meta) => ({ meta, error: undefined }),
    (error) => ({ meta: undefined, error }),
  );

  await waiting;
  await storage.deletePage(first.id);
  const deleted = await readPageContentRow(first.id);
  release();
  const answer = await result;
  expect(answer.error).toBeUndefined();
  expect(answer.meta?.path).toBe(operation === 'rename' ? 'renamed.md' : 'archive/target.md');
  expect(await storage.readFreshDocBody(second.id)).toContain(operation === 'rename' ? '[link](renamed.md)' : '[link](archive/target.md)');
  expect(await readPageContentRow(first.id)).toEqual(deleted);
});

it('FR-B: form title rename preserves own YAML values, comments and quoting', async () => {
  const space = await setup();
  const form = await fixture.createPage({ space, parentPath: '', kind: 'form', title: 'Original' });
  const row = (await readPageContentRow(form.id))!;
  const own = 'due: 2024-05-01\nlabel: "001" # keep this spelling\n';
  const body = row.body.replace(/^---\n/, `---\n${own}`);
  await writePageContent('own', form.id, () => ({ body, version: true }));
  await renameFormDirect(form.id, 'Renamed');
  const after = (await readPageContentRow(form.id))!;
  expect(after.body).toContain(own);
  expect(after.body).toContain('title: Renamed');
});
