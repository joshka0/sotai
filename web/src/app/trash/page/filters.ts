import { type Html, type HtmlBuilder } from 'foldkit/html';
import { select } from '../../fk/kit/select';
import { Message } from './message';
import { type Model } from './model';
import { type Translate } from './viewTypes';

const kinds = ['doc', 'board', 'table', 'pdf', 'office', 'form', 'base', 'artifact', 'folder', 'space'] as const;

export const filters = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html => {
  const spaces = model.list._tag === 'Ready' ? model.list.data.spaces : [];

  return h.div([h.Class('mb-4 flex flex-wrap items-end gap-3')], [
    select(h, {
      id: `${model.dialog.id}-space`, label: t('trash.filters.space'), className: 'min-w-32', value: model.filters.space,
      onChange: value => Message.ChangedFilter({ filter: 'space', value }),
      options: [{ value: '', label: t('trash.filters.allSpaces') }, ...spaces.map(space => ({ value: space, label: space }))],
    }),
    select(h, {
      id: `${model.dialog.id}-kind`, label: t('trash.filters.kind'), className: 'min-w-32', value: model.filters.kind,
      onChange: value => Message.ChangedFilter({ filter: 'kind', value }),
      options: [{ value: '', label: t('trash.filters.allKinds') }, ...kinds.map(kind => ({ value: kind, label: t(`trash.kinds.${kind}`) }))],
    }),
    ...(['from', 'to'] as const).map(filter => h.label([h.Key(filter), h.Class('kit-field')], [
      t(`trash.filters.${filter}`),
      h.input([
        h.Type('date'), h.Value(model.filters[filter]), h.Class('input kit-well'),
        h.OnChange(value => Message.ChangedFilter({ filter, value })),
      ]),
    ])),
  ]);
};
