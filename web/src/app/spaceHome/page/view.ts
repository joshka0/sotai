import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { failureText } from '../../fk/failure';
import { Message as FolderMessage } from '../../folder/page/message';
import { view as folderView } from '../../folder/page/view';
import { view as noAccessView } from '../../noAccess/page/view';
import { view as notFoundView } from '../../notFound/page/view';
import { Message } from './message';
import { type Model } from './model';
import { guestNotice } from './guestView';
import { panelView } from './panelView';
import { screenOf } from './rules';
import { type ViewInputs } from './viewTypes';

/** The report of an imported space: a link to its import job. A space without one gets no link. */
const reportLink = (h: HtmlBuilder<Message>, { t }: ViewInputs, jobId: string): Html => {
  const url = `/import/${jobId}`;

  return h.a([h.Href(url), h.OnClick(Message.Folder({ message: FolderMessage.Open({ url }) })), h.Class('m-4 inline-block text-accent underline')], [t('onboarding.report.title')]);
};

/**
 * `/s/:space`, the space's front door. Its root page is drawn by the island above this view, so with a page this view holds
 * the report link and the panel. Without one it draws the space's listing, the folder screen's, and the panel under it.
 * Loading, a failed lookup, the 404 of a space and the 403 are drawn here.
 */
export const view = defineView<Model, Message, ViewInputs>((model, inputs, h: HtmlBuilder<Message>) => {
  const { t } = inputs;
  const screen = screenOf(model);
  const report = model.info?.importJobId ? reportLink(h, inputs, model.info.importJobId) : null;

  switch (screen._tag) {
    case 'Loading': return h.div([h.Class('p-8 text-sm text-muted')], [t('routes.spaceHome.loading')]);
    case 'Failed': return h.div([h.Class('p-8 text-sm text-danger dark:text-danger')], [
      `${t('routes.spaceHome.openFailed')}: ${failureText(t, screen.failure, 'errors.status.unknown')}.`]);
    case 'NoSpace': return notFoundView(h, t, t('routes.spaceHome.notFound', { space: model.space }), Message.Folder({ message: FolderMessage.Open({ url: '/' }) }));
    case 'NoAccess': return h.submodel({
      slotId: 'space-home-no-access', view: noAccessView, model: model.folder.noAccess, viewInputs: { t },
      toParentMessage: message => Message.Folder({ message: FolderMessage.NoAccess({ message }) }),
    });
    case 'Page': return h.div([], [guestNotice(h, inputs, model), report, panelView(h, inputs, model, screen.id)]);
    case 'Listing': return h.div([], [
      guestNotice(h, inputs, model),
      report,
      h.submodel({
        slotId: 'space-home-folder', view: folderView, model: model.folder, viewInputs: { t },
        toParentMessage: message => Message.Folder({ message }),
      }),
      panelView(h, inputs, model, null),
    ]);
  }
});
