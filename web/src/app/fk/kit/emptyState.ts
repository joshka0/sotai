import { type Html, type HtmlBuilder } from 'foldkit/html';

/** Quiet, centered text for a list, panel or page with nothing in it. */
export const emptyState = <Message>(h: HtmlBuilder<Message>, title: string, testId?: string): Html =>
  h.div([...(testId === undefined ? [] : [h.DataAttribute('testid', testId)]), h.Class('kit-empty-state')], [h.p([], [title])]);
