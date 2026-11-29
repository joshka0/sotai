// @vitest-environment jsdom
/**
 * The drop target built on the kit DropZone, driven with the events a browser sends for files dragged from the
 * desktop (dragenter, dragover, drop, with `dataTransfer.items` and directory entries): the overlay on an open file
 * page ("Replace with …?"). The Markdown import dialog is native now: app/sidebar/page/import.test.ts.
 */
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import { ToastProvider } from './Toast';
import { ReplaceFileDropZone } from '../files/ReplaceFileDropZone';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

beforeEach(() => localStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---- what a browser puts in a drag of files and folders ----

/** A folder from the desktop: its name and what is inside (files and folders). */
interface Folder {
  folder: string;
  children: (File | Folder)[];
}

const isFolder = (thing: File | Folder): thing is Folder => 'folder' in thing;

function fileEntry(file: File) {
  return { isFile: true, isDirectory: false, name: file.name, file: (ok: (f: File) => void) => ok(file) };
}

function entryOf(thing: File | Folder): unknown {
  if (!isFolder(thing)) return fileEntry(thing);

  return {
    isFile: false,
    isDirectory: true,
    name: thing.folder,
    createReader: () => {
      let read = false;

      return {
        // Like the browser: the entries come in one batch, then an empty one.
        readEntries: (ok: (entries: unknown[]) => void) => {
          ok(read ? [] : thing.children.map(entryOf));
          read = true;
        },
      };
    },
  };
}

function dataTransferOf(things: (File | Folder)[]) {
  const items = things.map((thing) => ({
    kind: 'file',
    type: isFolder(thing) ? '' : thing.type,
    getAsFile: () => (isFolder(thing) ? new File([], thing.folder) : thing),
    webkitGetAsEntry: () => entryOf(thing),
  }));

  return { types: ['Files'], items, files: things.filter((t): t is File => !isFolder(t)), effectAllowed: 'all', dropEffect: 'none', getData: () => '' };
}

function drag(type: 'dragenter' | 'dragover' | 'dragleave' | 'drop' | 'dragend', target: Element | Window, dataTransfer: unknown) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  fireEvent(target, event);
}

/** The drag a person makes: enter, move over, drop. */
async function dropOn(target: Element, things: (File | Folder)[]) {
  const dataTransfer = dataTransferOf(things);
  drag('dragenter', target, dataTransfer);
  drag('dragover', target, dataTransfer);
  drag('drop', target, dataTransfer);
}

const TEXT_DRAG = { types: ['text/plain'], items: [], files: [], effectAllowed: 'all', dropEffect: 'none', getData: () => 'hello' };

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>{children}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// ---- the open file page ----

describe('replace-file drop target', () => {
  function stubReplace() {
    const posts: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        const ok = (json: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(json) });

        if (init?.method === 'POST') posts.push(url);

        if (init?.method === 'POST' && url.endsWith('/file')) return ok({ id: 'deck1', path: 'deck.pptx', title: 'deck.pptx', kind: 'office', previousRev: 1 });

        return ok({});
      }),
    );

    return posts;
  }

  function renderZone(canEdit = true) {
    render(
      <Wrapper>
        <ReplaceFileDropZone space="sp" pageId="deck1" pagePath="deck.pptx" canEdit={canEdit}>
          <div>viewer</div>
        </ReplaceFileDropZone>
      </Wrapper>,
    );
  }

  async function dragFileOverWindow() {
    drag('dragenter', window, dataTransferOf([new File(['x'], 'any.pdf')]));

    return screen.findByTestId('replace-file-drop');
  }

  it('covers the viewer only while a file is dragged over the window, and not for text or after the drag ends', async () => {
    stubReplace();
    renderZone();
    expect(screen.queryByTestId('replace-file-drop')).toBeNull();

    drag('dragenter', window, TEXT_DRAG);
    expect(screen.queryByTestId('replace-file-drop')).toBeNull();

    await dragFileOverWindow();
    expect(screen.getByText('Drop to replace the file')).toBeTruthy();
    drag('dragend', window, dataTransferOf([]));
    await waitFor(() => expect(screen.queryByTestId('replace-file-drop')).toBeNull());
  });

  it('marks the overlay as a drop target while the file is over it, and clears the mark when it leaves', async () => {
    stubReplace();
    renderZone();
    const overlay = await dragFileOverWindow();
    const dataTransfer = dataTransferOf([new File(['x'], 'any.pdf')]);

    drag('dragenter', overlay, dataTransfer);
    drag('dragover', overlay, dataTransfer);
    await waitFor(() => expect(overlay.getAttribute('data-drop-target')).toBe('true'));

    drag('dragleave', overlay, dataTransfer);
    await waitFor(() => expect(overlay.getAttribute('data-drop-target')).toBeNull());
  });

  it('asks «Replace with …?» after a drop, uploads only on confirm, and mentions the extension change', async () => {
    const posts = stubReplace();
    renderZone();
    await dropOn(await dragFileOverWindow(), [new File(['%PDF-1.4'], 'deck export.pdf')]);

    expect(await screen.findByText('Replace with “deck export.pdf”?')).toBeTruthy();
    expect(screen.getByText(/file type changes from \.pptx to \.pdf/)).toBeTruthy();
    expect(posts).toEqual([]); // nothing uploaded yet

    fireEvent.click(screen.getByText('Replace'));
    await waitFor(() => expect(posts).toContain('/api/pages/deck1/file'));
  });

  it('does not upload when the confirmation is cancelled, and says nothing about the type when it is the same', async () => {
    const posts = stubReplace();
    renderZone();
    await dropOn(await dragFileOverWindow(), [new File(['PK'], 'other.pptx')]);
    await screen.findByText('Replace with “other.pptx”?');
    expect(screen.queryByText(/file type changes/)).toBeNull();

    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() => expect(screen.queryByText('Replace with “other.pptx”?')).toBeNull());
    expect(posts).toEqual([]);
  });

  it('refuses a file of an unsupported type with a message and no dialog', async () => {
    const posts = stubReplace();
    renderZone();
    await dropOn(await dragFileOverWindow(), [new File(['x'], 'notes.txt')]);

    await screen.findByText(/Only \.pdf, \.docx, \.xlsx and \.pptx files/);
    expect(screen.queryByText(/Replace with/)).toBeNull();
    expect(posts).toEqual([]);
  });

  it('refuses several files, and a folder, with "Drop a single file" and no dialog', async () => {
    const posts = stubReplace();
    renderZone();
    await dropOn(await dragFileOverWindow(), [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')]);
    await screen.findByText("Drop a single file to replace the page's file.");
    expect(screen.queryByText(/Replace with/)).toBeNull();
    cleanup();

    renderZone();
    await dropOn(await dragFileOverWindow(), [{ folder: 'decks', children: [new File(['a'], 'a.pdf')] }]);
    await screen.findByText("Drop a single file to replace the page's file.");
    expect(screen.queryByText(/Replace with/)).toBeNull();
    expect(posts).toEqual([]);
  });

  it('does nothing for a viewer', () => {
    stubReplace();
    renderZone(false);
    drag('dragenter', window, dataTransferOf([new File(['x'], 'any.pdf')]));
    expect(screen.queryByTestId('replace-file-drop')).toBeNull();
  });
});
