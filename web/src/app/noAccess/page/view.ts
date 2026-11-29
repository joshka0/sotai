import { type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { failureText } from '../../fk/failure';
import { icon } from '../../sidebar/page/icons';
import { Message } from './message';
import { canRequest, type Model } from './model';
import { type ViewInputs } from './viewTypes';

const requestControl = (model: Model, { t }: ViewInputs, h: HtmlBuilder<Message>) => {
  const request = model.request;
  const note = (key: string) => h.p([h.Class('max-w-sm text-sm text-muted dark:text-muted')], [t(key)]);

  if (request._tag === 'AlreadyHasAccess') return note('notifications.requestAccess.already');

  if (request._tag === 'Sent') return note('notifications.requestAccess.sent');
  const pending = request._tag === 'Pending';

  return h.div([h.Class('flex flex-col items-center gap-2')], [
    h.button([
      h.Type('button'), h.Disabled(pending), h.OnClick(Message.RequestAccess()),
      h.Class('rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:bg-accent disabled:opacity-50'),
    ], [t(pending ? 'notifications.requestAccess.sending' : 'notifications.requestAccess.action')]),
    request._tag === 'Failed'
      ? h.p([h.Class('max-w-sm text-sm text-danger dark:text-danger')], [failureText(t, request.failure, 'notifications.requestAccess.failed')])
      : null,
  ]);
};

/**
 * The server answered 403: the thing exists, the viewer may not see it. A viewer with no role in the space can ask for
 * access. A viewer with a role who met a 403 on a page sees that the page is restricted, because a space-level request
 * would only be answered with "you already have access".
 */
export const view = defineView<Model, Message, ViewInputs>((model, inputs, h: HtmlBuilder<Message>) => {
  const { t } = inputs;

  const message = canRequest(model) ? t('routes.noAccess.space', { space: model.space })
    : model.space !== null && model.membership === 'Member' && model.page ? t('routes.noAccess.restrictedPage')
      : t('routes.noAccess.generic');

  return h.div([h.Class('flex h-full min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center')], [
    icon(h, 'lock', 'size-11 text-muted dark:text-muted'),
    h.h1([h.Class('text-xl font-semibold text-foreground dark:text-muted')], [t('routes.noAccess.title')]),
    h.p([h.Class('max-w-sm text-sm text-muted dark:text-muted')], [message]),
    canRequest(model) ? requestControl(model, inputs, h) : null,
    h.a([
      h.Href('/'), h.OnClick(Message.Navigate({ url: '/' })),
      h.Class('text-sm text-accent underline underline-offset-2 dark:text-accent'),
    ], [t('admin.backHome')]),
  ]);
});
