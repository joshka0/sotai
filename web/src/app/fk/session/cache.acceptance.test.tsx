// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { EmbedView } from '../../../markdown/EmbedView';
import * as markdownMentions from '../../../markdown/mentionIndex';
import * as editorMentions from '../../../editor/mention-index';
import { ensurePageIndex, pageIndex } from '../../../editor/page-index';
import { clearSessionCaches } from '../../../sessionCaches';

function response(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 });
}

function hold() {
  let release = (_: Response) => {};

  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });

  return { promise, release };
}

afterEach(() => {
  cleanup();
  clearSessionCaches();
  vi.unstubAllGlobals();
});

test('S3A2-108/110 new session refetches the same embedded page and rejects a late old body', async () => {
  const old = hold();
  let reads = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      if (!String(input).includes('/embed?')) return Promise.resolve(response({ links: [] }));
      reads++;

      return reads === 1
        ? old.promise
        : Promise.resolve(response({ id: 'same', space: 'docs', path: 'same.md', title: 'New title', markdown: 'New public body', kind: 'doc' }));
    }),
  );

  const embed = () => (
    <MemoryRouter>
      <EmbedView pageId="same" fragment={null} label="Same" depth={1} chain={[]} />
    </MemoryRouter>
  );

  const first = render(embed());
  await waitFor(() => expect(reads).toBe(1));
  first.unmount();
  clearSessionCaches();
  render(embed());
  await screen.findByText('New public body');
  old.release(response({ id: 'same', space: 'docs', path: 'same.md', title: 'Old private title', markdown: 'Old private body', kind: 'doc' }));
  await old.promise;
  await Promise.resolve();
  expect(screen.queryByText('Old private body')).toBeNull();
  expect(screen.queryByText('Old private title')).toBeNull();
  cleanup();
  render(embed());
  await screen.findByText('New public body');
  expect(reads).toBe(2);
});

for (const [name, index] of [
  ['markdown', markdownMentions],
  ['editor', editorMentions],
] as const) {
  test(`S3A2-109/110 ${name} mention cache cannot publish or notify from an old generation`, async () => {
    const old = hold();
    let reads = 0;
    const notified = vi.fn();
    const off = index.onMentionsLoaded(notified);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => (++reads === 1 ? old.promise : Promise.resolve(response({ users: [{ id: 'new', name: 'New Name', username: 'current' }] })))),
    );

    try {
      const first = index.ensureMentionIndex('docs');
      clearSessionCaches();
      await index.ensureMentionIndex('docs');
      expect(index.mentionName('docs', 'current')).toBe('New Name');
      expect(notified).toHaveBeenCalledTimes(1);
      old.release(response({ users: [{ id: 'old', name: 'Private Name', username: 'private' }] }));
      await first;
      expect(index.mentionName('docs', 'private')).toBeUndefined();
      expect(index.mentionName('docs', 'current')).toBe('New Name');
      expect(notified).toHaveBeenCalledTimes(1);
    } finally {
      off();
    }
  });
}

test('S3A2-109/110 page picker cannot accept old private titles for a replacement cache slot', async () => {
  const old = hold();
  let reads = 0;
  const node = (title: string) => ({ id: 'same', kind: 'doc', path: 'same.md', title, order: 0, status: 'published', updatedAt: '', children: [] });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => (++reads === 1 ? old.promise : Promise.resolve(response({ tree: [node('New title')] })))),
  );
  const first = ensurePageIndex('docs');
  clearSessionCaches();
  await ensurePageIndex('docs');
  old.release(response({ tree: [node('Private old title')] }));
  await first;
  expect(pageIndex('docs').map((page) => page.title)).toEqual(['New title']);
  expect(reads).toBe(2);
});
