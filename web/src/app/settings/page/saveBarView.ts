import { Match } from 'effect';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { failureText } from '../../fk/failure';
import { dateLocale } from '../../formatDate';
import { icon } from '../../sidebar/page/icons';
import { collapseUnchanged, diffLines } from '../lineDiff';
import { type SettingsTab } from '../appearanceLogic';
import { Message } from './message';
import { type FileInfo, type Model } from './model';
import { canSave, changesOf, tabDirty, tabInvalid, valueOf } from './rules';
import { fileOf, glyph } from './viewParts';
import { type H, type Translate } from './viewTypes';

const WARNING_BUTTON = 'rounded-md border border-warning px-2.5 py-1 text-xs text-warning hover:bg-warning-muted dark:border-warning dark:text-warning dark:hover:bg-warning-muted';

/** The repository's text (`-`) against the draft (`+`), unchanged runs folded. */
const fileDiff = (h: H, model: Model, file: FileInfo['file'], t: Translate): Html => {
  const theirs = model.conflict?.theirs.find(item => item.file === file)?.content;

  if (theirs === undefined) return h.p([h.Key(file), h.Class('text-xs')], [t('spaceSettings.conflict.noDiff')]);
  const rows = collapseUnchanged(diffLines(theirs, valueOf(model, file)));

  return h.div([h.Key(file)], [
    h.p([h.Class('mb-1 font-mono text-xs')], [fileOf(model, file)?.path ?? `.folio/${file}`]),
    h.pre([h.AriaLabel(t('spaceSettings.conflict.diffLabel')), h.Class('max-h-64 overflow-auto rounded border border-warning bg-surface p-2 text-[11px] leading-snug text-foreground dark:border-warning dark:bg-background dark:text-foreground')], [
      h.span([h.Class('mb-1 block text-muted')], [t('spaceSettings.conflict.legend')]),
      ...rows.map((row, index) => row.kind === 'skip'
        ? h.span([h.Key(String(index)), h.Class('block text-muted')], [t('spaceSettings.conflict.unchanged', { count: row.count })])
        : h.span([h.Key(String(index)), h.Class(`block whitespace-pre-wrap break-all ${Match.value(row.kind).pipe(
          Match.when('del', () => 'bg-danger-muted text-danger dark:bg-danger-muted dark:text-danger'),
          Match.when('add', () => 'bg-success-muted text-success dark:bg-success-muted dark:text-success'),
          Match.orElse(() => ''),
        )}`)],
          [`${Match.value(row.kind).pipe(
            Match.when('del', () => '- '),
            Match.when('add', () => '+ '),
            Match.orElse(() => '  '),
          )}${row.text}`])),
    ]),
  ]);
};

/** "Changed elsewhere": a save lost the race with a commit in the repository. Nothing was written. */
const conflictPanel = (h: H, model: Model, files: ReadonlyArray<FileInfo['file']>, t: Translate): Html => {
  const open = model.conflict?.diffOpen ?? false;

  return h.div([h.Role('alert'), h.Class('mb-3 rounded-md border border-warning bg-warning-muted p-3 text-sm text-warning dark:border-warning dark:bg-warning-muted dark:text-warning')], [
    h.p([h.Class('font-medium')], [t('spaceSettings.conflict.title')]),
    h.p([h.Class('mt-1 text-xs')], [t('spaceSettings.conflict.body', { files: files.map(file => fileOf(model, file)?.path ?? `.folio/${file}`).join(', ') })]),
    h.div([h.Class('mt-2 flex flex-wrap gap-2')], [
      h.button([h.Type('button'), h.OnClick(Message.PressedReload()), h.Class(WARNING_BUTTON)], [t('spaceSettings.conflict.reload')]),
      h.button([h.Type('button'), h.AriaExpanded(open), h.OnClick(Message.ToggledDiff()), h.Class(WARNING_BUTTON)], [t(open ? 'spaceSettings.conflict.hideDiff' : 'spaceSettings.conflict.showDiff')]),
      h.button([h.Type('button'), h.OnClick(Message.PressedKeepMine()), h.Class(WARNING_BUTTON)], [t('spaceSettings.conflict.keepMine')]),
    ]),
    open ? h.div([h.Class('mt-3 space-y-3')], files.map(file => fileDiff(h, model, file, t))) : null,
  ]);
};

/**
 * The tab's save bar: the status on the left (clean, unsaved with what changed, saving, saved, failed), Discard and Save on
 * the right in every state, so nothing moves. Save is filled only when there is something to save.
 */
export const saveBar = (h: H, model: Model, tab: SettingsTab, t: Translate, extra: Html | null = null): Html => {
  const dirty = tabDirty(model, tab);
  const saving = model.saving === tab;
  const conflict = model.conflict?.tab === tab ? model.conflict : null;
  const outcome = model.outcome?.tab === tab ? model.outcome : null;
  // A site.json key is named by its field's label on the Site tab; a file is named by its path.
  const changes = (dirty ? changesOf(model, tab) : []).map(part => part.includes('.') ? part : t(`spaceSettings.seo.${part === 'title' ? 'siteTitle' : part}`, { defaultValue: part }));
  const count = t('spaceSettings.bar.unsaved', { count: changes.length });
  const failure = outcome?.failure ?? null;

  const status: ReadonlyArray<Html | string> = saving
    ? [icon(h, 'spinner', 'size-3.5 animate-spin text-muted'), t('spaceSettings.bar.saving', { count: changes.length })]
    : failure && dirty
      ? [h.span([h.Class('flex items-center gap-2 text-danger')], [glyph(h, 'triangleAlert', 'size-3.5'), t('spaceSettings.bar.notSaved', { reason: failureText(t, failure, 'spaceSettings.saveFailed') })])]
      : dirty
        ? [h.span([h.Class('flex min-w-0 items-center gap-2 text-warning')], [h.span([h.AriaHidden(true), h.Class('size-2 shrink-0 rounded-full bg-warning')], []),
          h.span([h.Class('truncate')], [h.strong([], [count]), `: ${changes.join(', ')}`])])]
        : outcome?.savedAt != null
          ? [h.span([h.Class('flex items-center gap-2 text-success')], [icon(h, 'check', 'size-3.5'),
            t('spaceSettings.bar.savedAt', { time: new Date(outcome.savedAt).toLocaleTimeString(dateLocale(model.locale), { hour: '2-digit', minute: '2-digit' }) })])]
          : [h.span([h.Class('flex items-center gap-2 text-muted')], [icon(h, 'check', 'size-3.5'), t('spaceSettings.bar.clean')])];

  return h.div([h.Class('sticky bottom-0 z-10 mt-6')], [
    conflict ? conflictPanel(h, model, conflict.files, t) : null,
    h.div([h.Class('flex flex-wrap items-center gap-3 rounded-xl border border-edge bg-panel px-4 py-2.5 shadow-panel')], [
      h.span([h.AriaLive('polite'), h.Class('mr-auto flex min-w-0 items-center gap-2 text-body')], status),
      ...(extra ? [extra] : []),
      button(h, { isDisabled: !dirty || saving, onClick: Message.PressedDiscard({ tab }) }, [t('spaceSettings.bar.discard')]),
      button(h, { variant: 'primary', isDisabled: !canSave(model, tab) || tabInvalid(model, tab), onClick: Message.PressedSave({ tab }) },
        [saving ? t('spaceSettings.bar.savingButton') : failure && dirty ? t('spaceSettings.bar.tryAgain') : t('spaceSettings.save')]),
    ]),
  ]);
};
