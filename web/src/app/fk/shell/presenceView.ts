import type { Attribute, Html, HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { FACE_CLASS, MORE_CLASS, presenceFaces, TRIGGER_CLASS } from '../../header/presenceFaces';
import { BridgeEvent } from '../root/bridge';
import { Message as RootMessage } from '../root/message';
import type { Model as RootModel } from '../root/model';
import { Message } from './model';

export const presenceTriggerId = (generation: number, lifetime: number): string => `sotai-presence-${generation}-${lifetime}`;

export function presenceTrigger(model: RootModel, generation: number, h: HtmlBuilder<RootMessage>): Html | null {
  const people = model.shell.presence;

  if (people.length < 2) return null;
  const t = i18next.getFixedT(model.locale, 'app');
  const action = (message: Message) => RootMessage.Bridge({ event: BridgeEvent.Shell({ generation, routeLifetime: model.routeLifetime, message }) });

  const names = people.map(person => {
    const name = person.username ? `${person.name} (@${person.username})` : person.name;

    return person.isSelf ? `${name} — ${t('header.presence.you')}` : name;
  }).join(', ');

  const label = String(t('header.presence.summary', { count: people.length, names }));
  const { faces, more } = presenceFaces(people);

  return h.div([h.Class('relative shrink-0'), h.OnMouseEnter(action(Message.PresenceEnter())), h.OnMouseLeave(action(Message.PresenceLeave()))], [
    h.button([h.Id(presenceTriggerId(generation, model.routeLifetime)), h.Type('button'), h.AriaLabel(label), h.Title(label),
      h.Attribute('aria-haspopup', 'true'), h.AriaExpanded(model.shell.presenceOpen),
      h.OnFocus(action(Message.PresenceEnter())), h.OnBlur(action(Message.PresenceLeave())), h.OnClick(action(Message.PresenceToggle())),
      h.Class(TRIGGER_CLASS)], [
      ...faces.map(face => h.span([h.Key(face.key), h.Class(FACE_CLASS), h.Style({ 'background-color': face.color }), h.AriaHidden(true)], [face.initials])),
      more > 0 ? h.span([h.Class(MORE_CLASS), h.AriaHidden(true)], [`+${more}`]) : null,
    ]),
  ]);
}

export function presencePanel(model: RootModel, generation: number, h: HtmlBuilder<RootMessage>, mount: Attribute<RootMessage>): Html | null {
  if (!model.shell.presenceOpen || model.shell.presence.length < 2) return null;
  const t = i18next.getFixedT(model.locale, 'app');
  const action = (message: Message) => RootMessage.Bridge({ event: BridgeEvent.Shell({ generation, routeLifetime: model.routeLifetime, message }) });

  return h.div([h.Key(`presence-${model.routeLifetime}`), mount, h.Class('z-[80]'),
    h.Style({ position: 'fixed', top: '0px', left: '0px', 'padding-top': '4px', visibility: 'hidden' }),
    h.OnMouseEnter(action(Message.PresenceEnter())), h.OnMouseLeave(action(Message.PresenceLeave()))], [
    h.div([h.Class('min-w-[190px] rounded-lg border border-border bg-surface p-1 shadow-lg dark:border-border dark:bg-surface')], [
      h.ul([h.Class('flex max-h-[min(60vh,20rem)] flex-col gap-0.5 overflow-y-auto')], model.shell.presence.map(person =>
        h.li([h.Key(person.key), h.Class('flex items-center gap-2 rounded-md px-2 py-1 text-sm text-foreground dark:text-foreground')], [
          h.span([h.Class('h-2 w-2 shrink-0 rounded-full'), h.Style({ 'background-color': person.color }), h.AriaHidden(true)], []),
          h.span([h.Class('truncate')], [person.name, person.isSelf ? h.span([h.Class('text-muted')], [` · ${t('header.presence.you')}`]) : null]),
          person.username ? h.span([h.Class('ml-auto shrink-0 truncate pl-2 text-xs text-muted')], [`@${person.username}`]) : null,
        ]))),
    ]),
  ]);
}
