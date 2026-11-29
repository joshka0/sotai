// @vitest-environment jsdom
/**
 * The Markdown import dialog of the native sidebar, driven with the events a browser sends for files dragged from the
 * desktop (dragenter, dragover, drop, with `dataTransfer.items` and directory entries): one folder or one zip, by drop
 * or by the two picker buttons. The retired React dialog had the same cases (app/ui/DropZone.test.tsx).
 */
import { Effect, Fiber, Stream } from 'effect';
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { liveViewStateChanges } from 'foldkit/mount';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { installSession } from '../../fk/session/unauthorized';
import { dialogMount, dialogScene, names, only, run, runCommand, start, text, useEnglish, type SceneSteps } from './dialogs.steps';
import { ImportDrop, readDrop } from './importMount';
import { IMPORT_FOLDER_INPUT, IMPORT_ZIP_INPUT } from './updateImport';
import { Message } from './message';
import { type Model } from './model';

// The dialog decides at import time whether the browser can pick a folder.
vi.hoisted(() => {
  Object.defineProperty(HTMLInputElement.prototype, 'webkitdirectory', { value: '', configurable: true, writable: true });
});

beforeAll(useEnglish);

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

// ---- what a browser puts in a drag of files and folders ----

/** A folder from the desktop: its name and what is inside (files and folders). */
interface Folder { folder: string; children: (File | Folder)[] }

const isFolder = (thing: File | Folder): thing is Folder => 'folder' in thing;

function entryOf(thing: File | Folder): unknown {
  if (!isFolder(thing)) return { isFile: true, isDirectory: false, name: thing.name, file: (ok: (f: File) => void) => ok(thing) };

  return {
    isFile: false, isDirectory: true, name: thing.folder,
    createReader: () => {
      let read = false;

      return {
        // Like the browser: the entries come in one batch, then an empty one.
        readEntries: (ok: (entries: unknown[]) => void) => { ok(read ? [] : thing.children.map(entryOf)); read = true; },
      };
    },
  };
}

function dataTransferOf(things: (File | Folder)[]) {
  const items = things.map(thing => ({ kind: 'file', type: isFolder(thing) ? '' : thing.type, getAsFile: () => (isFolder(thing) ? new File([], thing.folder) : thing), webkitGetAsEntry: () => entryOf(thing) }));

  return { types: ['Files'], items, files: things.filter((t): t is File => !isFolder(t)), effectAllowed: 'all', dropEffect: 'none', getData: () => '' };
}

const TEXT_DRAG = { types: ['text/plain'], items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null, webkitGetAsEntry: () => null }], files: [], effectAllowed: 'all', dropEffect: 'none', getData: () => 'hello' };

const md = (name: string, body = '# note') => new File([body], name, { type: 'text/markdown' });

const zip = (name: string) => new File(['PK\u0003\u0004'], name, { type: 'application/zip' });

const notes: Folder = { folder: 'notes', children: [md('index.md'), { folder: 'plan', children: [md('q4.md'), { folder: 'old', children: [md('q3.md')] }] }] };

const paths = (files: ReadonlyArray<{ path: string }> | undefined) => (files ?? []).map(file => file.path).sort();

/** The drop a person makes on the area: enter, move over, drop. The area is the real Mount, so its listeners read the events. */
async function dropOnArea(things: Parameters<typeof dataTransferOf>[0] | typeof TEXT_DRAG) {
  class FakeDragEvent extends Event { dataTransfer: unknown; relatedTarget: EventTarget | null = null; }

  vi.stubGlobal('DragEvent', FakeDragEvent);
  const area = document.createElement('div'); document.body.append(area);
  const dataTransfer = Array.isArray(things) ? dataTransferOf(things) : things;
  const seen = Effect.runFork(Stream.runCollect(Stream.take(ImportDrop().f(area, liveViewStateChanges), 4)));
  await new Promise(resolve => setTimeout(resolve, 0));

  for (const type of ['dragenter', 'dragover', 'drop']) {
    const event = new FakeDragEvent(type, { bubbles: true, cancelable: true }); event.dataTransfer = dataTransfer;
    area.dispatchEvent(event);
  }

  const messages = Array.from(await Effect.runPromise(Fiber.join(seen)));
  area.remove();

  return messages;
}

const dropped = (messages: ReadonlyArray<unknown>) => messages.filter((message): message is ReturnType<typeof Message.DroppedInput> => (message as { _tag: string })._tag === 'DroppedInput');

// ---- the dialog ----

const destinations = Message.LoadedDestinations({ space: 'one', destinations: [{ path: '', name: 'one' }] });

const opened = (): Model => run(start(), Message.PickedItem({ item: 'space:import' }), destinations).model;

const draws = (model: Model, ...steps: SceneSteps) => scene(dialogScene, given(model),
  Mount.resolveAll(dialogMount, [ImportDrop(), Message.InputDragged({ over: false })]), ...steps);

const importButton = role('button', { name: 'Import' });

const status = role('status');

describe('opening the dialog', () => {
  it('asks for the destinations of the open space, and waits for input before Import is on', () => {
    const open = run(start(), Message.PickedItem({ item: 'space:import' }));
    expect(names(open.commands)).toContain('SidebarLoadImportDestinations');
    draws(run(open.model, destinations).model, sceneExpect(importButton).toBeDisabled(), sceneExpect(status).toHaveText('Choose a folder or a zip file of Markdown notes.'));
  });
});

describe('a drop on the area', () => {
  it('reads a dropped folder with the paths below the folder, nested folders included', async () => {
    const [message] = dropped(await dropOnArea([notes]));
    expect(message?.input).toMatchObject({ kind: 'folder', name: 'notes' });
    expect(paths(message?.input?.files)).toEqual(['index.md', 'plan/old/q3.md', 'plan/q4.md']);
    expect(message?.input?.files.every(item => item.file instanceof File)).toBe(true);
  });

  it('marks the area while a file is over it and clears the mark at the drop', async () => {
    const messages = await dropOnArea([notes]);
    expect(messages.slice(0, 3)).toEqual([Message.InputDragged({ over: true }), Message.InputDragged({ over: true }), Message.InputDragged({ over: false })]);
  });

  it('reads a dropped zip under its name without ".zip", with the archive itself', async () => {
    const [message] = dropped(await dropOnArea([zip('team vault.zip')]));
    expect(message?.input).toMatchObject({ kind: 'zip', name: 'team vault', files: [{ path: 'team vault.zip' }] });
  });

  it('refuses a file that is not a zip, several things at once, and text', async () => {
    expect(dropped(await dropOnArea([md('readme.md')]))).toEqual([Message.DroppedInput({ input: null })]);
    expect(dropped(await dropOnArea([zip('a.zip'), zip('b.zip')]))).toEqual([Message.DroppedInput({ input: null })]);
    expect(dropped(await dropOnArea(TEXT_DRAG))).toEqual([Message.DroppedInput({ input: null })]);
  });

  it('refuses an empty folder', async () => {
    expect(await readDrop(dataTransferOf([{ folder: 'empty', children: [] }]).items as unknown as DataTransferItemList)).toBeNull();
  });
});

describe('what the dialog shows of the choice', () => {
  it('names the dropped folder and its size, and turns Import on', async () => {
    const [message] = dropped(await dropOnArea([notes]));
    const model = run(opened(), message!).model;
    draws(model, sceneExpect(status).toHaveText('notes, 1 KiB'), sceneExpect(importButton).toBeEnabled());
  });

  it('names the dropped zip, and a refused drop says so and keeps the earlier choice', async () => {
    const [message] = dropped(await dropOnArea([zip('vault.zip')]));
    const chosen = run(opened(), message!).model;
    const refused = run(chosen, Message.DroppedInput({ input: null })).model;
    draws(refused, sceneExpect(status).toHaveText('vault, 1 KiB'), sceneExpect(role('alert')).toHaveText('Drop one folder or one zip file.'), sceneExpect(importButton).toBeEnabled());
  });

  it('keeps Import off after a refused drop when nothing was chosen', () => {
    const refused = run(opened(), Message.DroppedInput({ input: null })).model;
    draws(refused, sceneExpect(role('alert')).toHaveText('Drop one folder or one zip file.'), sceneExpect(status).toHaveText('Choose a folder or a zip file of Markdown notes.'), sceneExpect(importButton).toBeDisabled());
  });

  it('keeps the picker buttons by name', () => {
    draws(opened(), sceneExpect(role('button', { name: 'Choose folder' })).toExist(), sceneExpect(role('button', { name: 'Choose zip' })).toExist());
  });
});

describe('the picker buttons', () => {
  it('has a zip input that takes zip files only', () => {
    draws(opened(), sceneExpect(selector(`#${IMPORT_ZIP_INPUT}`)).toHaveAttr('accept', '.zip,application/zip'));
  });

  it('open the folder picker and the zip picker', () => {
    expect(only(run(opened(), Message.PickedItem({ item: 'import:folder' })).commands, 'SidebarOpenPicker')[0]?.args).toEqual({ id: IMPORT_FOLDER_INPUT });
    expect(only(run(opened(), Message.PickedItem({ item: 'import:zip' })).commands, 'SidebarOpenPicker')[0]?.args).toEqual({ id: IMPORT_ZIP_INPUT });
  });

  it('select a picked zip like a drop', () => {
    const picked = run(opened(), Message.PickedInput({ kind: 'zip', files: [zip('picked.zip')] }));
    expect(picked.model.dialog).toMatchObject({ input: { kind: 'zip', name: 'picked' } });
    expect(names(picked.commands)).toEqual(['SidebarMakeRetryKey', 'SidebarResetPicker']);
    draws(picked.model, sceneExpect(status).toHaveText('picked, 1 KiB'), sceneExpect(importButton).toBeEnabled());
  });

  it('name a picked folder after itself and keep its files below it', () => {
    const files = [md('index.md'), md('q4.md')].map((file, i) => {
      Object.defineProperty(file, 'webkitRelativePath', { value: i === 0 ? 'wiki/index.md' : 'wiki/plan/q4.md' });

      return file;
    });

    const picked = run(opened(), Message.PickedInput({ kind: 'folder', files })).model;
    expect(picked.dialog).toMatchObject({ input: { kind: 'folder', name: 'wiki' } });
    expect(paths(picked.dialog?._tag === 'MarkdownImport' ? picked.dialog.input?.files : [])).toEqual(['index.md', 'plan/q4.md']);
  });
});

describe('Import', () => {
  /** What the server sees of one import: the manifest and the form it came in. */
  function stubServer() {
    const uploads: Array<{ manifest: { kind: string; name: string; targetSpace: string; targetPath: string; retryKey: string; files?: Array<{ path: string; field: string }> }; form: FormData }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/import/markdown') {
        const form = init?.body as FormData;
        uploads.push({ manifest: JSON.parse(String(form.get('manifest'))), form });

        return new Response(JSON.stringify({ id: 'job-1' }), { status: 201, headers: { 'content-type': 'application/json' } });
      }

      return new Response('{}', { status: 404 });
    }));

    return uploads;
  }

  const send = async (model: Model) => {
    const sending = run(model, Message.SubmittedDialog());
    const [command] = only(sending.commands, 'SidebarStartImport');
    const uninstall = installSession({ instance: 'import-test', generation: 1 }, () => {});

    try { return { sending, ...await runCommand(command!) }; } finally { uninstall(); }
  };

  it('sends a dropped folder with the paths below it, then closes the dialog and opens the report', async () => {
    const uploads = stubServer();
    const [message] = dropped(await dropOnArea([notes]));
    const { sending, message: settled } = await send(run(opened(), message!, Message.RetryKeyMade({ key: 'key-1' })).model);
    expect(uploads).toHaveLength(1);
    const { manifest, form } = uploads[0]!;
    expect(manifest).toMatchObject({ kind: 'folder', name: 'notes', targetSpace: 'one', targetPath: '', retryKey: 'key-1' });
    expect(paths(manifest.files)).toEqual(['index.md', 'plan/old/q3.md', 'plan/q4.md']);

    for (const item of manifest.files!) expect(form.get(item.field)).toBeInstanceOf(File);
    const done = run(sending.model, settled);
    expect(done.model.dialog).toBeNull();
    expect(done.outs).toEqual([{ _tag: 'Navigate', url: '/import/job-1' }]);
  });

  it('sends a dropped zip under its name without ".zip", with the archive itself', async () => {
    const uploads = stubServer();
    const [message] = dropped(await dropOnArea([zip('team vault.zip')]));
    await send(run(opened(), message!).model);
    expect(uploads[0]!.manifest).toMatchObject({ kind: 'zip', name: 'team vault' });
    expect((uploads[0]!.form.get('archive') as File).name).toBe('team vault.zip');
  });

  it('sends nothing without a choice', () => {
    expect(only(run(opened(), Message.SubmittedDialog()).commands, 'SidebarStartImport')).toEqual([]);
  });

  it('shows the text of the refusal and keeps the dialog', () => {
    const sending = run(opened(), Message.PickedInput({ kind: 'zip', files: [zip('a.zip')] }), Message.SubmittedDialog());
    const failed = run(sending.model, Message.ImportSettled({ id: null, text: text('ingest.markdown.errors.other') })).model;
    expect(failed.dialog).toMatchObject({ pending: false, error: text('ingest.markdown.errors.other') });
  });
});
