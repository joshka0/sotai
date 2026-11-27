import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { ApiError } from '../../api';
import { attempt } from '../../fk/attempt';
import { failureOf } from '../../fk/failure';
import { NavigationEffect } from '../../fk/uiEffects';
import { notificationsApi } from '../../notifications/api';
import { Message } from './message';

/** A 409 is not a failure: the viewer already has access, and the only useful step is to reload. */
export const RequestAccess = Command.define('RequestSpaceAccess', {
  args: { space: Schema.String },
  messages: [Message.Requested, Message.AlreadyHasAccess, Message.FailedRequest],
  execute: ({ space }) => attempt(() => notificationsApi.createAccessRequest(space)).pipe(
    Effect.as(Message.Requested()),
    Effect.catch(error => Effect.succeed(error instanceof ApiError && error.status === 409
      ? Message.AlreadyHasAccess() : Message.FailedRequest({ failure: failureOf(error) }))),
  ),
});

export const Navigate = Command.define('NavigateNoAccess', {
  args: { url: Schema.String },
  messages: [Message.NavigationSent],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, service => service.navigate(url)).pipe(Effect.as(Message.NavigationSent())),
});
