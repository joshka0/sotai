import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { select } from '../../fk/kit/select';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { formatSize, IMPORT_FOLDER_INPUT, IMPORT_ZIP_INPUT } from './updateImport';
import { ImportDrop } from './importMount';
import { type H, type T } from './viewTypes';


const folderPickerSupported = typeof HTMLInputElement !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype;

/** The body of the Markdown import dialog. */
export const importBody = (h: H, t: T, model: Model, dialog: Extract<Dialogs, { _tag: 'MarkdownImport' }>): ReadonlyArray<Html> => {
  const editable = (model.spaces ?? []).filter(space => space.myRole === 'editor' || space.myRole === 'admin');
  const spaces = editable.length === 0 ? [{ value: model.context.space, label: model.context.space }] : editable.map(space => ({ value: space.slug, label: space.name }));
  const folders = dialog.destinations._tag === 'Ready' ? dialog.destinations.value : [];
  const limits = t('ingest.markdown.limits', { returnObjects: true });
  const lines = Array.isArray(limits) ? limits.filter((line): line is string => typeof line === 'string') : [];
  const input = dialog.input;
  const error = dialog.error === 'drop' ? t('ingest.markdown.dropInvalid') : dialog.error;

  return [
    h.div([h.Class('mt-3 space-y-4')], [
      select(h, { id: 'markdown-import-destination', label: t('ingest.markdown.destination'), value: dialog.target, className: 'w-full', options: spaces, onChange: space => Message.PickedImportTarget({ space }) }),
      select(h, { id: 'markdown-import-folder', label: t('ingest.markdown.destinationFolder'), value: dialog.folder, className: 'w-full', isDisabled: dialog.destinations._tag !== 'Ready',
        options: folders.map(item => ({ value: item.path, label: item.path ? `${'  '.repeat(item.path.split('/').length - 1)}${item.name}` : t('ingest.markdown.spaceRoot') })), onChange: path => Message.PickedImportFolder({ path }) }),
      h.div([
        h.Key('drop'), h.OnMount(ImportDrop()), h.DataAttribute('drop-zone', ''),
        h.Class(`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm ${dialog.over ? 'border-accent bg-accent-muted' : 'border-border'}`),
      ], [
        h.p([h.Class('text-muted')], [t('ingest.markdown.dropHint')]),
        h.div([h.Class('flex flex-wrap justify-center gap-2')], [
          ...(folderPickerSupported ? [button(h, { onClick: Message.PickedItem({ item: 'import:folder' }) }, [t('ingest.markdown.chooseFolder')])] : []),
          button(h, { onClick: Message.PickedItem({ item: 'import:zip' }) }, [t('ingest.markdown.chooseZip')]),
        ]),
        h.input([h.Id(IMPORT_FOLDER_INPUT), h.Type('file'), h.Class('hidden'), h.Attribute('multiple', ''), h.Attribute('webkitdirectory', ''), h.Tabindex(-1), h.AriaHidden(true),
          h.OnFileChange(files => Message.PickedInput({ kind: 'folder', files }))]),
        h.input([h.Id(IMPORT_ZIP_INPUT), h.Type('file'), h.Class('hidden'), h.Attribute('accept', '.zip,application/zip'), h.Tabindex(-1), h.AriaHidden(true),
          h.OnFileChange(files => Message.PickedInput({ kind: 'zip', files }))]),
      ]),
      h.p([h.Role('status')], [input ? t('ingest.markdown.selected', { name: input.name, size: formatSize(input.size) }) : t('ingest.markdown.noInput')]),
      h.p([h.DataAttribute('testid', 'markdown-folder-mapping'), h.Class('text-muted')], [t('ingest.markdown.mapping')]),
      h.p([h.DataAttribute('testid', 'attachment-policy'), h.Class('text-muted')], [t('ingest.markdown.policy')]),
      h.div([h.DataAttribute('testid', 'markdown-import-limits')], [
        h.p([h.Class('font-medium')], [t('ingest.markdown.limitsTitle')]),
        h.ul([h.Class('list-disc pl-5 text-muted')], lines.map(line => h.li([h.Key(line)], [line]))),
      ]),
      ...(error ? [h.p([h.Role('alert'), h.Class('text-danger')], [error])] : []),
    ]),
  ];
};

