import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { button } from '../../fk/kit/button';
import { emptyState } from '../../fk/kit/emptyState';
import { view as noAccessView } from '../../noAccess/page/view';
import { view as notFoundView } from '../../notFound/page/view';
import { icon } from '../../sidebar/page/icons';
import { dialogView } from './dialogView';
import { Message } from './message';
import { type Model, type Row } from './model';
import { type ViewInputs } from './viewTypes';

const rowView = (h: HtmlBuilder<Message>, row: Row): Html => h.li([h.Key(row.id)], [
  h.button([
    h.Type('button'), h.OnClick(Message.Open({ url: row.to })),
    h.Class('flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted dark:hover:bg-surface-muted'),
  ], [
    icon(h, row.icon, 'size-4 shrink-0 opacity-60'),
    h.span([h.Title(row.hint), h.Class('truncate text-foreground dark:text-foreground')], [row.label]),
  ]),
]);

// The React actions drew these words as fixed English, and the language bundles are over the file size limit: they have
// no keys yet. Add keys when the bundles are split.
const actionsView = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  const authz = model.authz;

  if (authz._tag !== 'Ready') return null;

  return h.div([h.Class('mb-4 flex flex-wrap items-center gap-2')], [
    ...(authz.create ? [
      button(h, { variant: 'primary', onClick: Message.OpenNewPage() }, ['New page']),
      button(h, { onClick: Message.OpenNewFolder() }, ['New folder']),
    ] : []),
    button(h, { onClick: Message.OpenAccess() }, ['Access']),
    ...(authz.folder && authz.move ? [button(h, { onClick: Message.OpenMove() }, ['Move folder'])] : []),
    ...(authz.folder && authz.remove ? [button(h, { className: 'text-danger', onClick: Message.OpenDelete() }, ['Delete folder'])] : []),
    ...(model.error !== '' && model.panel._tag === 'None' ? [h.p([h.Role('alert'), h.Class('w-full text-danger')], [model.error])] : []),
  ]);
};

/**
 * The listing of a folder that has neither index.md nor README.md, with the actions the viewer may take on it. Loading,
 * the load error with its retry, the 404 of a space or folder and the 403 are all drawn here.
 */
export const view = defineView<Model, Message, ViewInputs>((model, { t }, h: HtmlBuilder<Message>) => {
  const listing = model.listing;
  const home = Message.Open({ url: '/' });

  switch (listing._tag) {
    case 'Loading': return h.div([h.Class('p-8 text-sm text-muted')], [t('ui.loading')]);
    case 'Failed': return h.div([h.Class('p-8 text-sm text-danger dark:text-danger')], [
      t('routes.folder.loadFailed'), ' ',
      h.button([h.Type('button'), h.OnClick(Message.RetryTree()), h.Class('underline underline-offset-2')], [t('auth.retry')]),
    ]);
    case 'NoSpace': return notFoundView(h, t, t('routes.spaceHome.notFound', { space: model.space }), home);
    case 'NoFolder': return notFoundView(h, t, t('routes.folder.notFound'), home);
    case 'NoAccess': return h.submodel({
      slotId: 'folder-no-access', view: noAccessView, model: model.noAccess, viewInputs: { t },
      toParentMessage: message => Message.NoAccess({ message }),
    });
    case 'Ready': return h.div([h.Class('mx-auto max-w-2xl p-8')], [
      h.div([h.Class('mb-6 flex items-center gap-2.5')], [
        icon(h, 'folder', 'size-[22px] shrink-0 text-muted'),
        h.div([], [h.h1([h.Class('text-xl font-bold text-foreground dark:text-foreground')], [listing.folder.title])]),
      ]),
      actionsView(model, h),
      listing.rows.length === 0
        ? emptyState(h, t('routes.folder.empty'), 'empty-state')
        : h.ul([h.Class('flex flex-col gap-1')], listing.rows.map(row => rowView(h, row))),
      dialogView(model, t, h),
    ]);
  }
});

/**
 * The actions of a folder and its dialogs, without the listing: the space home draws them in its panel when a root page
 * stands above. Draw it only once the viewer's rights are known: before that it has nothing to show.
 */
export const folderActions = defineView<Model, Message, ViewInputs>((model, { t }, h: HtmlBuilder<Message>) =>
  h.div([], [actionsView(model, h), dialogView(model, t, h)]));
