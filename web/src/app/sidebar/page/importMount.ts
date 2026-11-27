import { Effect, Queue, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';
import { type ImportInput } from './model';

type Emitted = typeof Message.DroppedInput.Type | typeof Message.InputDragged.Type;

type Entry = FileSystemEntry;

const readEntries = (reader: FileSystemDirectoryReader): Promise<Entry[]> => new Promise((resolve, reject) => reader.readEntries(resolve, reject));

const fileOf = (entry: FileSystemFileEntry): Promise<File> => new Promise((resolve, reject) => entry.file(resolve, reject));

/** Every file under a dropped folder, with its path inside it. A directory reader gives its entries in pages until one is empty. */
const walk = async (directory: FileSystemDirectoryEntry, prefix: string): Promise<Array<{ path: string; file: File }>> => {
  const reader = directory.createReader();
  const files: Array<{ path: string; file: File }> = [];

  for (let page = await readEntries(reader); page.length > 0; page = await readEntries(reader)) {
    for (const entry of page) {
      if (entry.isFile) files.push({ path: prefix + entry.name, file: await fileOf(entry as FileSystemFileEntry) });
      else if (entry.isDirectory) files.push(...await walk(entry as FileSystemDirectoryEntry, `${prefix}${entry.name}/`));
    }
  }

  return files;
};

/** One folder, or one zip file. Anything else is refused: the answer is `null` and the earlier choice stays. */
export const readDrop = async (items: DataTransferItemList): Promise<ImportInput | null> => {
  const entries = Array.from(items).filter(item => item.kind === 'file').map(item => item.webkitGetAsEntry());
  const [entry] = entries;

  if (entries.length !== 1 || !entry) return null;

  if (entry.isDirectory) {
    const files = await walk(entry as FileSystemDirectoryEntry, '');

    return files.length === 0 ? null : { kind: 'folder', name: entry.name, size: files.reduce((sum, item) => sum + item.file.size, 0), files };
  }

  if (entry.isFile && /\.zip$/i.test(entry.name)) {
    const file = await fileOf(entry as FileSystemFileEntry);

    return { kind: 'zip', name: file.name.replace(/\.zip$/i, '') || 'Import', size: file.size, files: [{ path: file.name, file }] };
  }

  return null;
};

/**
 * The drop area of a Markdown import, built on the browser's own drag and drop and file system entry API. It marks the
 * area while something is dragged over it, and reads a dropped folder or zip. The listeners live and die with the area.
 */
export const ImportDrop = Mount.defineStream('SidebarImportDrop', {
  messages: [Message.DroppedInput, Message.InputDragged],
  execute: ({ element }) => Stream.callback<Emitted>(queue => Effect.acquireRelease(Effect.sync(() => {
    const send = (message: Emitted) => Queue.offerUnsafe(queue, message);
    const over = (event: Event) => { event.preventDefault(); send(Message.InputDragged({ over: true })); };

    const leave = (event: Event) => {
      if (event instanceof DragEvent && event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
      send(Message.InputDragged({ over: false }));
    };

    const drop = (event: Event) => {
      if (!(event instanceof DragEvent) || !event.dataTransfer) return;
      event.preventDefault();
      send(Message.InputDragged({ over: false }));
      // The items are only readable during the event: take the entries first, read them after.
      const items = event.dataTransfer.items;
      void readDrop(items).then(input => send(Message.DroppedInput({ input })), () => send(Message.DroppedInput({ input: null })));
    };

    const listeners: ReadonlyArray<readonly [string, (event: Event) => void]> = [['dragenter', over], ['dragover', over], ['dragleave', leave], ['drop', drop]];

    for (const [type, listener] of listeners) element.addEventListener(type, listener);

    return () => { for (const [type, listener] of listeners) element.removeEventListener(type, listener); };
  }), stop => Effect.sync(stop)).pipe(Effect.flatMap(() => Effect.never))),
});
