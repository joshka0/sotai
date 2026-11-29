import { Predicate } from 'effect';
import type { HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { activityUrl, type FilterField } from '../../admin/activity/wire';
import { formatDateTime } from '../../formatDate';
import { buttonClass } from '../kit/button';
import { Message, type Model } from './model';

type Inputs = { t: (key: string) => string };

const FIELD = 'kit-well w-full min-w-0 rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-accent';

const FOCUS = ' focus:outline-2 focus:outline-accent';

export const view = defineView<Model, Message, Inputs>((model, { t }, h: HtmlBuilder<Message>) => {
  if (Predicate.isTagged(model.list, 'Forbidden')) return h.p([h.Role('alert'), h.Class('p-6')], [t('admin.noAccess')]);

  const field = (key: FilterField, label: string, type = 'text') => h.label([h.Class('flex min-w-0 flex-col gap-1 text-sm')], [
    t(`activity.${label}`), h.input([h.Type(type), h.Value(model.draft[key]), h.OnInput(value => Message.Edited({ field: key, value })), h.Class(FIELD)]),
  ]);

  const button = (key: string, message: Message, disabled = false) => h.button([
    h.Type('button'), h.OnClick(message), h.Disabled(disabled), h.Class(buttonClass('secondary', 'md') + FOCUS),
  ], [t(`activity.${key}`)]);

  const list = model.list;
  const failed = Predicate.isTagged(list, 'Failed') || Predicate.isTagged(model.people, 'Failed');
  const ready = Predicate.isTagged(list, 'Ready') && Predicate.isTagged(model.people, 'Ready');

  return h.div([h.Class('h-full overflow-y-auto bg-surface text-foreground')], [
    h.main([h.Class('mx-auto flex max-w-6xl flex-col gap-5 p-4 md:p-6')], [
      h.header([h.Class('flex items-center gap-3')], [
        h.a([h.Href('/'), h.OnClick(Message.Navigate({ url: '/' })), h.AriaLabel(t('ui.back')), h.Class(buttonClass('ghost', 'md') + FOCUS)], [t('ui.back')]),
        h.h1([h.Class('flex-1 text-xl font-semibold')], [t('activity.title')]),
      ]),
      h.form([h.OnSubmit(Message.Apply()), h.Class('grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3')], [
        h.div([h.Class('flex min-w-0 flex-col gap-1 text-sm')], [
          h.label([h.For('activity-person')], [t('activity.person')]),
          h.select([h.Id('activity-person'), h.Value(model.draft.actorId), h.OnChange(value => Message.Edited({ field: 'actorId', value })), h.Class(FIELD)], [
            h.option([h.Value('')], [t('activity.allPeople')]),
            ...(Predicate.isTagged(model.people, 'Ready') && !failed ? model.people.users : []).map(person => h.option([h.Value(person.id)], [`${person.name} (${person.email})`])),
          ]),
        ]),
        field('action', 'action'), field('space', 'space'), field('pageId', 'page'), field('from', 'from', 'date'), field('to', 'to', 'date'),
        h.div([h.Class('flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3')], [
          h.button([h.Type('submit'), h.Class(buttonClass('primary', 'md') + FOCUS)], [t('activity.apply')]),
          button('reset', Message.Reset()),
          h.a([h.Href(activityUrl(model.filters, null, true)), h.Attribute('download', 'activity.csv'), h.Class(buttonClass('secondary', 'md') + FOCUS)], [t('activity.csv')]),
        ]),
      ]),
      !failed && !ready ? h.p([h.Role('status')], [t('ui.loading')]) : null,
      failed ? h.div([h.Role('alert'), h.Class('flex flex-wrap items-center gap-3 text-danger')], [t('activity.failed'), button('retry', Message.Retry())]) : null,
      ready && Predicate.isTagged(list, 'Ready') && list.answer.items.length === 0 ? h.p([h.Role('status')], [t('activity.empty')]) : null,
      ready && Predicate.isTagged(list, 'Ready') ? h.ul([h.Class('m-0 list-none divide-y divide-border rounded-lg border border-border p-0')], list.answer.items.map(item => h.li([
        h.Key(item.id), h.Class('flex min-w-0 flex-col gap-1 p-3 text-sm'),
      ], [
        h.div([h.Class('flex flex-wrap gap-x-4 gap-y-1 text-muted')], [
          h.time([h.Attribute('datetime', item.at)], [formatDateTime(item.at, model.locale)]),
          h.span([], [item.actor ? `${item.actor.name} (${item.actor.email})` : t('activity.unknownPerson')]),
        ]),
        h.p([h.Class('m-0 break-all font-medium')], [item.action]),
        h.p([h.Class('m-0 break-all')], [item.target ?? t('activity.noTarget')]),
        item.meta ? h.pre([h.Class('m-0 whitespace-pre-wrap break-all text-xs text-muted')], [JSON.stringify(item.meta)]) : null,
      ]))) : null,
      h.div([h.Class('flex justify-end')], [button('next', Message.Next(), !ready || !Predicate.isTagged(list, 'Ready') || list.answer.nextCursor === null)]),
    ]),
  ]);
});
