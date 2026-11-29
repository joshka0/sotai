import { type Html, type HtmlBuilder } from 'foldkit/html';

export type Translate = (key: string, values?: Record<string, unknown>) => string;

/**
 * The 404 screen: a bad page id, an unresolved space or a garbage address. It says nothing about rights and offers
 * no request for access, because a thing that does not exist cannot be asked for. A 403 is the no access screen's job.
 */
export const view = <Message>(h: HtmlBuilder<Message>, t: Translate, message: string | null, goHome: Message): Html =>
  h.div([h.Class('flex h-full min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center')], [
    h.div([h.Class('text-5xl font-bold text-muted dark:text-muted')], ['404']),
    h.p([h.Class('max-w-sm text-sm text-muted dark:text-muted')], [message ?? t('routes.notFound.pageNotFound')]),
    h.a([
      h.Href('/'), h.OnClick(goHome),
      h.Class('text-sm text-accent underline underline-offset-2 dark:text-accent'),
    ], [t('admin.backHome')]),
  ]);
