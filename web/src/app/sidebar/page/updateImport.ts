import { Predicate } from 'effect';
import { MIB } from '@shared/contracts';
import { OpenPicker, ResetPicker } from './command';
import { closeDialog, openDialog } from './dialogs';
import { LoadDestinations, MakeRetryKey, StartImport } from './importCommand';
import { type Message } from './message';
import { type ImportInput, type Model } from './model';
import { Out, type Result } from './types';

export const IMPORT_FOLDER_INPUT = 'sidebar-import-folder';

export const IMPORT_ZIP_INPUT = 'sidebar-import-zip';

export const formatSize = (bytes: number): string => bytes >= MIB ? `${(bytes / MIB).toFixed(1)} MiB` : `${Math.max(1, Math.round(bytes / 1024))} KiB`;

/** A folder the browser's picker returned: its files with their paths below the folder. */
export const fromFolder = (list: ReadonlyArray<File>): ImportInput | null => {
  const first = list[0];

  if (!first) return null;

  return {
    kind: 'folder', name: first.webkitRelativePath.split('/')[0] || 'Import', size: list.reduce((sum, file) => sum + file.size, 0),
    files: list.map(file => ({ path: file.webkitRelativePath.split('/').slice(1).join('/') || file.name, file })),
  };
};

export const fromZip = (file: File): ImportInput => ({ kind: 'zip', name: file.name.replace(/\.zip$/i, '') || 'Import', size: file.size, files: [{ path: file.name, file }] });

/** Opens the import dialog at the open space, with the folders of that space on their way. */
export const openImport = (model: Model): Result => openDialog({ ...model, popup: null }, {
  _tag: 'MarkdownImport', target: model.context.space, folder: '', input: null, retryKey: '', destinations: { _tag: 'Loading' }, over: false, error: null, pending: false,
}, [LoadDestinations({ space: model.context.space })]);

/** The action is off without input, a destination and a folder that is one of the destinations, and while a run goes. */
export const canImport = (model: Model): boolean => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'MarkdownImport')) return false;
  const known = Predicate.isTagged(dialog.destinations, 'Ready') && dialog.destinations.value.some(item => item.path === dialog.folder);

  return dialog.input !== null && !dialog.pending && dialog.target !== '' && known;
};

export const submitImport = (model: Model): Result => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'MarkdownImport') || !dialog.input || !canImport(model)) return { model };

  return { model: { ...model, dialog: { ...dialog, pending: true, error: null } },
    commands: [StartImport({ input: dialog.input, target: dialog.target, folder: dialog.folder, retryKey: dialog.retryKey, locale: model.context.locale })] };
};

const chosen = (model: Model, input: ImportInput | null): Result => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'MarkdownImport')) return { model };

  // A refused drop keeps the earlier choice and says why.
  if (!input) return { model: { ...model, dialog: { ...dialog, error: null } } };

  return { model: { ...model, dialog: { ...dialog, input, error: null } }, commands: [MakeRetryKey()] };
};

/** The Markdown import dialog: destination, input, and the run. Null for a message that is not its own. */
export const importUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'MarkdownImport')) return null;
  const set = (patch: Partial<typeof dialog>): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } } });

  switch (message._tag) {
    case 'PickedImportTarget': return { ...set({ target: message.space, folder: '', destinations: { _tag: 'Loading' } }), commands: [LoadDestinations({ space: message.space })] };
    case 'PickedImportFolder': return set({ folder: message.path });
    case 'LoadedDestinations': {
      if (message.space !== dialog.target) return { model };

      return set({ destinations: message.destinations ? { _tag: 'Ready', value: message.destinations } : { _tag: 'Failed' } });
    }

    case 'PickedInput': {
      const file = message.files[0];
      const input = message.kind === 'folder' ? fromFolder(message.files) : file ? fromZip(file) : null;
      const picked = chosen(model, input);

      return { ...picked, commands: [...(picked.commands ?? []), ResetPicker({ id: message.kind === 'folder' ? IMPORT_FOLDER_INPUT : IMPORT_ZIP_INPUT })] };
    }

    case 'DroppedInput': {
      const result = chosen(model, message.input);

      return message.input ? result : { model: { ...model, dialog: { ...dialog, error: 'drop' } }, commands: [] };
    }

    case 'InputDragged': return set({ over: message.over });
    case 'RetryKeyMade': return set({ retryKey: message.key });
    case 'ImportSettled': {
      if (!dialog.pending) return { model };

      if (message.id) return { ...closeDialog(model), outs: [Out.Navigate({ url: `/import/${encodeURIComponent(message.id)}` })] };

      return set({ pending: false, error: message.text });
    }

    default: return null;
  }
};

export const openFolderPicker = (): ReturnType<typeof OpenPicker> => OpenPicker({ id: IMPORT_FOLDER_INPUT });

export const openZipPicker = (): ReturnType<typeof OpenPicker> => OpenPicker({ id: IMPORT_ZIP_INPUT });
