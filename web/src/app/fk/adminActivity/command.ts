import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { request } from '../../api-request';
import { ActivityAnswer, PeopleAnswer, activityUrl, responseOf } from '../../admin/activity/wire';
import { attempt } from '../attempt';
import { NavigationEffect } from '../uiEffects';
import { Filters, Message } from './model';

export const LoadActivity = Command.define('LoadAdminActivity', {
  args: { sequence: Schema.Number, filters: Filters, cursor: Schema.NullOr(Schema.String) },
  messages: [Message.Loaded, Message.Failed],
  execute: ({ sequence, filters, cursor }) => attempt(() => request<unknown>(activityUrl(filters, cursor), undefined, { retry: false })).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(ActivityAnswer)),
    Effect.map(answer => Message.Loaded({ sequence, answer: responseOf(answer) })),
    Effect.catch(() => Effect.succeed(Message.Failed({ sequence }))),
  ),
});

export const LoadPeople = Command.define('LoadActivityPeople', {
  args: { sequence: Schema.Number }, messages: [Message.People, Message.FailedPeople],
  execute: ({ sequence }) => attempt(() => request<unknown>('/api/users', undefined, { retry: false })).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(PeopleAnswer)),
    Effect.map(answer => Message.People({ sequence, people: answer.users })),
    Effect.catch(() => Effect.succeed(Message.FailedPeople({ sequence }))),
  ),
});

export const OpenActivityLink = Command.define('OpenAdminActivityLink', {
  args: { url: Schema.String }, messages: [Message.EffectFinished],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, service => service.navigate(url)).pipe(Effect.as(Message.EffectFinished())),
});
