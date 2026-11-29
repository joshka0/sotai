import { type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { Message } from './message';
import { type Model } from './model';

export type Translate = (key: string, values?: Record<string, unknown>) => string;

export interface ViewInputs { t: Translate }

/** Loading and the connection error. The other states draw nothing here: the redirect leaves, and the empty list is React's. */
export const view = defineView<Model, Message, ViewInputs>((model, { t }, h: HtmlBuilder<Message>) => {
  if (model.list._tag === 'Loading') {
    return h.div([h.Class('flex h-full items-center justify-center text-sm text-muted')], [t('ui.loading')]);
  }

  if (model.list._tag === 'Failed') {
    return h.div([h.Class('flex h-full items-center justify-center p-8 text-center text-sm text-danger dark:text-danger')], [t('routes.root.connectionError')]);
  }

  return h.div([], []);
});
