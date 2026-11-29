import { type TreeNode } from '@shared/contracts';
import { type ChildAttribute, type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { select } from '../../fk/kit/select';
import { childDirOf, excludeAgentFolder, excludeTemplatesFolder, getTopLevelNodes, treeNodeDisplayTitle } from '../treeUtils';
import { type ImportJobValue } from './accountSchemas';
import { CONFLUENCE_TOKEN_INPUT } from './confluenceCommand';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { matchedCredential, running, usingSaved } from './updateConfluence';
import { type H, type T } from './viewTypes';

type Import = Extract<Dialogs, { _tag: 'ConfluenceImport' }>;

const FIELD = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted';

const CHOICE = 'flex-1 rounded-md border px-3 py-1.5 text-sm';

const ROW = 'flex w-full items-center gap-2 border-b border-border px-2.5 py-1.5 text-left last:border-b-0 hover:bg-surface-muted';

/** The failed call of a Confluence job, in a human sentence: the job's own text stays as a smaller line under it. */
const ERROR_KEYS = {
  unauthorized: 'import.errors.confluence.unauthorized', forbidden: 'import.errors.confluence.forbidden', notFound: 'import.errors.confluence.notFound',
  rateLimited: 'import.errors.confluence.rateLimited', unavailable: 'import.errors.confluence.unavailable',
} as const;

type Pickable = Readonly<{ key: string; depth: number; label: string; dir: string; folder: boolean }>;

/** Every page and folder is a place to import under, not only the folders already in use. */
const pickables = (nodes: TreeNode[], depth = 0): Pickable[] => nodes.flatMap(node => [
  { key: node.path, depth, label: treeNodeDisplayTitle(node, nodes), dir: childDirOf(node), folder: node.kind === 'folder' },
  ...pickables(node.children, depth + 1),
]);

const field = (h: H, key: string, label: string, content: Html): Html => h.label([h.Key(key), h.Class('flex flex-col gap-1 text-sm')], [h.span([h.Class('text-muted')], [label]), content]);

const text = (h: H, config: { value: string; type?: string; placeholder?: string; onInput: (value: string) => Message }): Html =>
  h.input([h.Type(config.type ?? 'text'), h.Value(config.value), ...(config.placeholder ? [h.Placeholder(config.placeholder)] : []), h.OnInput(config.onInput), h.Class(FIELD)]);

const choices = <V extends string>(h: H, label: string, current: V, options: ReadonlyArray<{ value: V; label: string }>, pick: (value: V) => Message): Html => h.div([h.Class('flex flex-col gap-1 text-sm')], [
  h.span([h.Class('text-muted')], [label]),
  h.div([h.Class('flex gap-2')], options.map(option => h.button([
    h.Key(option.value), h.Type('button'), h.AriaPressed(String(current === option.value)), h.OnClick(pick(option.value)),
    h.Class(`${CHOICE} ${current === option.value ? 'border-border bg-accent text-accent-foreground' : 'border-border text-foreground'}`),
  ], [option.label]))),
]);

const checkbox = (h: H, key: string, label: string, checked: boolean, flag: 'saveForNextTime' | 'includeChildren'): Html => h.label([h.Key(key), h.Class('flex items-center gap-2 text-sm')], [
  h.input([h.Type('checkbox'), h.Checked(checked), h.OnChange(() => Message.ToggledConfluenceFlag({ flag }))]), label,
]);

/** The page link, then either one line for the saved credential that matches its host or the fields for a typed one. */
const authFields = (h: H, t: T, dialog: Import): ReadonlyArray<Html> => {
  const saved = usingSaved(dialog) ? matchedCredential(dialog) : undefined;

  if (saved) return [h.div([h.Key('saved'), h.Class('flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted')], [
    h.span([h.Class('min-w-0 truncate')], [t('import.savedCredential.using', { label: saved.label })]),
    h.button([h.Type('button'), h.OnClick(Message.UsedManualCredential()), h.Class('shrink-0 text-xs text-muted underline underline-offset-2 hover:text-foreground')], [t('import.savedCredential.useManual')]),
  ])];

  return [
    h.div([h.Key('kind')], [choices(h, t('import.authKind.label'), dialog.authKind, [{ value: 'pat', label: t('import.authKind.pat') }, { value: 'basic', label: t('import.authKind.basic') }], kind => Message.PickedAuthKind({ kind }))]),
    ...(dialog.authKind === 'basic' ? [field(h, 'email', t('import.email'), text(h, { value: dialog.email, type: 'email', onInput: value => Message.EditedConfluenceField({ field: 'email', value }) }))] : []),
    // The token has no value of its own: it stays in the input and goes to the server from there. The key keeps this input alive when the email field comes and goes.
    field(h, 'token', dialog.authKind === 'pat' ? t('import.pat') : t('import.apiToken'), h.input([
      h.Id(CONFLUENCE_TOKEN_INPUT), h.Type('password'), h.OnInput(value => Message.TypedConfluenceToken({ filled: value.trim() !== '' })), h.Class(FIELD),
    ])),
    checkbox(h, 'save', t('import.saveForNextTime'), dialog.saveForNextTime, 'saveForNextTime'),
  ];
};

const pathPicker = (h: H, t: T, dialog: Import): Html => {
  const places = dialog.tree._tag === 'Ready' ? pickables(excludeAgentFolder(excludeTemplatesFolder(getTopLevelNodes(dialog.tree.value)))) : [];

  const row = (key: string, selected: boolean, depthPx: number, path: string, label: string, glyph: 'folder' | 'fileText'): Html => h.button([
    h.Key(key), h.Type('button'), h.AriaPressed(String(selected)), h.OnClick(Message.PickedConfluencePath({ path })), h.Title(label), h.Style({ paddingLeft: `${depthPx}px` }),
    h.Class(`${ROW} ${selected ? 'bg-surface-muted font-medium' : ''}`),
  ], [icon(h, glyph, 'size-3.5 shrink-0 opacity-60'), h.span([h.Class('truncate')], [label])]);

  return h.div([h.Class('flex flex-col gap-1 text-sm')], [
    h.span([h.Class('text-muted')], [t('import.targetPath')]),
    h.div([h.Class('max-h-48 overflow-y-auto rounded-md border border-border')], [
      row('root', dialog.targetPath === '', 10, '', t('sidebar.move.spaceRoot'), 'folder'),
      ...(dialog.tree._tag === 'Loading' && dialog.existingSpace ? [h.p([h.Key('loading'), h.Class('flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-muted')], [icon(h, 'spinner', 'size-3.5 animate-spin'), t('ui.loading')])] : []),
      ...places.map(place => row(place.key, dialog.targetPath === place.dir, 10 + (place.depth + 1) * 14, place.dir, place.label, place.folder ? 'folder' : 'fileText')),
    ]),
  ]);
};

const form = (h: H, t: T, model: Model, dialog: Import): Html => h.div([h.Class('flex flex-col gap-3')], [
  field(h, 'url', t('import.pageUrl'), text(h, { value: dialog.pageUrl, placeholder: 'https://tracker.example.com/wiki/spaces/DOCS/pages/123/…', onInput: value => Message.EditedConfluenceField({ field: 'pageUrl', value }) })),
  ...authFields(h, t, dialog),
  h.div([h.Key('target')], [choices(h, t('import.target.label'), dialog.target, [{ value: 'new', label: t('import.target.new') }, { value: 'existing', label: t('import.target.existing') }], target => Message.PickedConfluenceTarget({ target }))]),
  ...(dialog.target === 'new'
    ? [field(h, 'name', t('import.newSpaceName'), text(h, { value: dialog.newSpaceName, onInput: value => Message.EditedConfluenceField({ field: 'newSpaceName', value }) }))]
    : [
      h.div([h.Key('space')], [select(h, {
        id: 'sidebar-confluence-space', label: t('import.existingSpace'), value: dialog.existingSpace, className: 'w-full', onChange: space => Message.PickedConfluenceSpace({ space }),
        options: [{ value: '', label: '—' }, ...(model.spaces ?? []).map(space => ({ value: space.slug, label: space.name }))],
      })]),
      h.div([h.Key('path')], [pathPicker(h, t, dialog)]),
    ]),
  checkbox(h, 'children', t('import.includeChildren'), dialog.includeChildren, 'includeChildren'),
  ...(dialog.error ? [h.p([h.Key('error'), h.Role('alert'), h.Class('text-sm text-danger')], [dialog.error])] : []),
]);

const progress = (h: H, t: T, dialog: Import, job: ImportJobValue | null): Html => {
  const pct = job && job.total > 0 ? Math.round((job.done / job.total) * 100) : running(dialog) ? 5 : 0;

  if (job?.status === 'error') return h.div([h.Class('flex flex-col gap-1')], [
    h.p([h.Role('alert'), h.Class('text-sm text-danger')], [job.errorCode ? t(ERROR_KEYS[job.errorCode]) : job.error || t('import.errors.generic')]),
    ...(job.errorCode && job.error ? [h.p([h.Class('text-xs text-muted')], [job.error])] : []),
  ]);

  return h.div([h.Class('flex flex-col gap-3')], [
    h.div([h.Class('h-2 overflow-hidden rounded-full bg-surface-muted')], [h.div([h.Class('h-full bg-success transition-all'), h.Style({ width: `${pct}%` })], [])]),
    h.p([h.Role('status'), h.Class('text-sm text-muted')], [`${job?.status === 'done' ? t('import.doneCount', { count: job.done }) : t('import.progress', { done: job?.done ?? 0, total: job?.total ?? 0 })}${job?.currentTitle && job.status !== 'done' ? ` · ${job.currentTitle}` : ''}`]),
  ]);
};

/** The import form until the job exists, and its progress and result after. */
export const importBody = (h: H, t: T, model: Model, dialog: Import): ReadonlyArray<Html> => [
  dialog.jobId ? progress(h, t, dialog, dialog.job) : form(h, t, model, dialog),
];

/** Once the job exists the footer is the way out: Open space for a finished job, else Close or Run in the background. */
export const importFooter = (h: H, t: T, dialog: Import, closeButton: ReadonlyArray<ChildAttribute>): ReadonlyArray<Html> => {
  const done = dialog.job?.status === 'done' && dialog.job.targetSpace;

  return done
    ? [button(h, { variant: 'primary', onClick: Message.OpenedImportedSpace() }, [t('import.openSpace')])]
    : [button(h, { variant: 'ghost', attributes: closeButton }, [running(dialog) ? t('import.runInBackground') : t('ui.close')])];
};
